"""Omen - backend.

Legge lo stato dei sensori dal sensing server di RuView (con il token, che
resta qui sul server e non arriva mai al browser), lo traduce in "stanze"
e lo manda al browser in tempo reale con Server-Sent Events.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .training import Trainer, sample_from_latest

log = logging.getLogger("omen")
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = Path(os.getenv("WEB_DIR", ROOT / "web"))
DATA_DIR = Path(os.getenv("DATA_DIR", ROOT / "data"))
RUVIEW_URL = os.getenv("RUVIEW_URL", "http://127.0.0.1:3100").rstrip("/")
POLL_INTERVAL = float(os.getenv("POLL_INTERVAL", "1.0"))
# Secondi in cui uno stato deve restare uguale prima di diventare "ufficiale":
# evita che una stanza lampeggi acceso/spento per un rilevamento instabile.
HOLD_SECONDS = float(os.getenv("HOLD_SECONDS", "3"))
MAX_EVENTS = int(os.getenv("MAX_EVENTS", "500"))
STALE_SECONDS = float(os.getenv("STALE_SECONDS", "10"))

MAPPING_FILE = DATA_DIR / "mapping.json"
EVENTS_FILE = DATA_DIR / "events.jsonl"
DEFAULT_MAPPING = {"1": "soggiorno"}
LAYOUT_FILE = DATA_DIR / "layout.json"
DEFAULT_ROOMS = {"soggiorno", "cucina", "camera", "bagno", "ingresso"}


def known_rooms() -> set[str]:
    """Stanze della pianta salvata (o della casa di esempio)."""
    try:
        return {r["id"] for r in json.loads(LAYOUT_FILE.read_text())["rooms"]}
    except Exception:
        return set(DEFAULT_ROOMS)
SAMPLE_HZ = float(os.getenv("SAMPLE_HZ", "10"))
# etichette con un significato speciale per l'app
EMPTY_LABELS = {"vuoto", "vuota", "nessuno", "empty"}
PET_LABELS = {"gatto", "cane", "cat", "dog"}
MIN_CONFIDENCE = float(os.getenv("MIN_CONFIDENCE", "0.55"))


def read_token() -> str:
    token = os.getenv("RUVIEW_TOKEN", "").strip()
    if token:
        return token
    token_file = os.getenv("RUVIEW_TOKEN_FILE", "")
    if token_file and Path(token_file).is_file():
        return Path(token_file).read_text().strip()
    return ""


def normalize_motion(level: Any) -> str:
    """Riduce motion_level di RuView a: absent / still / moving."""
    if isinstance(level, (int, float)):
        if level >= 0.5:
            return "moving"
        return "still" if level > 0.05 else "absent"
    text = str(level or "").lower()
    if any(k in text for k in ("moving", "active", "walking")):
        return "moving"
    if any(k in text for k in ("still", "present", "sitting")):
        return "still"
    return "absent"


class Hub:
    """Tiene lo stato corrente, la cronologia e i client collegati."""

    def __init__(self) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.mapping: dict[str, str] = self._load_mapping()
        self.events: list[dict] = self._load_events()
        self.rooms: dict[str, dict] = {}
        self.nodes: list[dict] = []
        self.connected = False
        self.error: str | None = None
        self.last_ok = 0.0
        self._pending: dict[str, tuple[tuple, float]] = {}
        self._subscribers: set[asyncio.Queue] = set()
        self.trainer = Trainer(DATA_DIR)

    # ---------- persistenza ----------
    def _load_mapping(self) -> dict[str, str]:
        try:
            return {str(k): str(v) for k, v in json.loads(MAPPING_FILE.read_text()).items()}
        except Exception:
            return dict(DEFAULT_MAPPING)

    def save_mapping(self, mapping: dict[str, str]) -> None:
        self.mapping = mapping
        MAPPING_FILE.write_text(json.dumps(mapping, indent=2, ensure_ascii=False))

    def _load_events(self) -> list[dict]:
        if not EVENTS_FILE.exists():
            return []
        lines = EVENTS_FILE.read_text().splitlines()[-MAX_EVENTS:]
        out = []
        for line in lines:
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                pass
        # riscrive il file tenendo solo gli ultimi eventi
        EVENTS_FILE.write_text("".join(json.dumps(e) + "\n" for e in out))
        return out

    def add_event(self, event: dict) -> None:
        self.events.append(event)
        self.events = self.events[-MAX_EVENTS:]
        with EVENTS_FILE.open("a") as f:
            f.write(json.dumps(event) + "\n")
        self.broadcast({"type": "event", "event": event})

    # ---------- stream verso il browser ----------
    def snapshot(self) -> dict:
        return {
            "type": "state",
            "connected": self.connected,
            "error": self.error,
            "ts": time.time(),
            "rooms": self.rooms,
            "nodes": [
                {k: n.get(k) for k in ("node_id", "status", "csi_status", "motion_level",
                                         "person_count", "rssi_dbm")}
                for n in self.nodes
            ],
            "mapping": self.mapping,
            "training": {
                "recording": self.trainer.recording_status(),
                "prediction": {str(k): v for k, v in self.trainer.prediction.items()},
                "models": sorted(self.trainer.models),
            },
        }

    def broadcast(self, msg: dict) -> None:
        for q in list(self._subscribers):
            if q.qsize() < 50:
                q.put_nowait(msg)

    def subscribe(self) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue()
        self._subscribers.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._subscribers.discard(q)

    # ---------- logica stanze ----------
    def apply_nodes(self, nodes: list[dict]) -> bool:
        self.nodes = nodes
        now = time.time()
        changed = False
        by_node = {str(n.get("node_id")): n for n in nodes}
        for node_id, room in self.mapping.items():
            node = by_node.get(node_id)
            online = bool(node) and node.get("status") == "active" and node.get("csi_status", "active") == "active"
            motion = normalize_motion(node.get("motion_level")) if online else "absent"
            people = 0
            if online:
                count = node.get("person_count") or 0
                valid = node.get("person_count_valid", True)
                people = int(count) if valid else 0
                if motion != "absent" and people == 0:
                    people = 1
                if people > 0 and motion == "absent":
                    motion = "still"
            activity, pet = None, None
            pred = self.trainer.prediction.get(int(node_id)) if online and node_id.isdigit() else None
            if pred and pred["confidence"] >= MIN_CONFIDENCE:
                label = pred["label"]
                if label in EMPTY_LABELS:
                    people, motion = 0, "absent"
                elif label in PET_LABELS:
                    pet, people = label, 0
                else:
                    # etichette con il numero di persone: "divano_2p", "movimento_3p"
                    m = re.match(r"^(.+)_(\d)p$", label)
                    base, count = (m.group(1), int(m.group(2))) if m else (label, None)
                    activity = None if base == "movimento" else base
                    people = count if count else max(1, people)
                    if base == "movimento":
                        motion = "moving"
                    elif motion == "absent":
                        motion = "still"
            new = (online, motion, people, activity, pet)

            current = self.rooms.get(room)
            cur_tuple = (current["online"], current["motion"], current["people"],
                         current.get("activity"), current.get("pet")) if current else None
            if cur_tuple == new:
                self._pending.pop(room, None)
                continue
            if current is not None:
                # aspetta che il nuovo stato sia stabile per HOLD_SECONDS
                pend = self._pending.get(room)
                if not pend or pend[0] != new:
                    self._pending[room] = (new, now)
                    continue
                if now - pend[1] < HOLD_SECONDS:
                    continue
                self._pending.pop(room, None)

            prev_people = current["people"] if current else 0
            self.rooms[room] = {"room": room, "node_id": int(node_id) if node_id.isdigit() else node_id,
                                "online": online, "motion": motion, "people": people,
                                "activity": activity, "pet": pet, "since": now}
            changed = True
            if current is not None:
                self._emit_room_event(room, current, self.rooms[room], prev_people)
        # stanze non più mappate
        for room in list(self.rooms):
            if room not in self.mapping.values():
                del self.rooms[room]
                changed = True
        return changed

    def _emit_room_event(self, room: str, old: dict, new: dict, prev_people: int) -> None:
        base = {"ts": time.time(), "room": room, "people": new["people"]}
        if old["online"] != new["online"]:
            self.add_event({**base, "kind": "sensor_online" if new["online"] else "sensor_offline"})
            return
        if new.get("pet") and not old.get("pet"):
            self.add_event({**base, "kind": "pet", "label": new["pet"]})
        if new.get("activity") and new.get("activity") != old.get("activity"):
            self.add_event({**base, "kind": "activity", "label": new["activity"]})
            return
        if prev_people == 0 and new["people"] > 0:
            self.add_event({**base, "kind": "enter"})
        elif prev_people > 0 and new["people"] == 0:
            self.add_event({**base, "kind": "leave"})
        elif new["people"] != prev_people:
            self.add_event({**base, "kind": "count"})
        elif new["motion"] == "moving" and old["motion"] == "still":
            self.add_event({**base, "kind": "moving"})


hub = Hub()


async def poll_loop() -> None:
    headers = {}
    async with httpx.AsyncClient(timeout=5.0) as client:
        while True:
            token = read_token()
            headers = {"Authorization": f"Bearer {token}"} if token else {}
            try:
                r = await client.get(f"{RUVIEW_URL}/api/v1/nodes", headers=headers)
                r.raise_for_status()
                nodes = r.json().get("nodes", [])
                was = hub.connected
                hub.connected, hub.error, hub.last_ok = True, None, time.time()
                if hub.apply_nodes(nodes) or not was:
                    hub.broadcast(hub.snapshot())
            except Exception as exc:  # rete giù, token sbagliato, ecc.
                msg = f"{type(exc).__name__}: {exc}"
                if hub.error != msg:
                    log.warning("RuView non raggiungibile: %s", msg)
                if hub.connected and time.time() - hub.last_ok > STALE_SECONDS:
                    hub.connected = False
                    hub.apply_nodes([])
                    hub.broadcast(hub.snapshot())
                hub.error = msg
            await asyncio.sleep(POLL_INTERVAL)


async def sample_loop() -> None:
    """Legge i dati grezzi del sensore (~10 al secondo) solo quando servono:
    durante una registrazione o se c'è almeno un modello addestrato."""
    tr = hub.trainer
    last_predict = last_status = 0.0
    async with httpx.AsyncClient(timeout=3.0) as client:
        while True:
            if not tr.recording and not tr.models:
                await asyncio.sleep(1.0)
                continue
            token = read_token()
            headers = {"Authorization": f"Bearer {token}"} if token else {}
            try:
                r = await client.get(f"{RUVIEW_URL}/api/v1/sensing/latest", headers=headers)
                r.raise_for_status()
                was_recording = tr.recording is not None
                tr.add_samples(sample_from_latest(r.json()))
                now = time.time()
                if was_recording and tr.recording is None:
                    hub.broadcast(hub.snapshot())  # registrazione finita
                if tr.models and now - last_predict >= 1.0:
                    last_predict = now
                    await asyncio.to_thread(tr.predict)
                    hub.apply_nodes(hub.nodes)
                    hub.broadcast(hub.snapshot())
                elif tr.recording and now - last_status >= 1.0:
                    last_status = now
                    hub.broadcast(hub.snapshot())
            except Exception as exc:
                log.debug("sample_loop: %s", exc)
                await asyncio.sleep(1.0)
            await asyncio.sleep(1.0 / SAMPLE_HZ)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if not read_token():
        log.warning("Nessun token RuView: imposta RUVIEW_TOKEN o RUVIEW_TOKEN_FILE")
    tasks = [asyncio.create_task(poll_loop()), asyncio.create_task(sample_loop())]
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="Omen", lifespan=lifespan, docs_url=None, redoc_url=None)


@app.middleware("http")
async def no_stale_files(request: Request, call_next):
    # il browser deve sempre ricontrollare i file dell'app (ETag), così dopo un
    # aggiornamento non mescola versioni vecchie e nuove dei moduli JavaScript
    response = await call_next(request)
    if not request.url.path.startswith("/api/stream"):
        response.headers.setdefault("Cache-Control", "no-cache")
    return response


@app.get("/api/health")
async def health():
    return {"ok": True, "ruview": hub.connected, "error": hub.error}


@app.get("/api/state")
async def state():
    return hub.snapshot()


@app.get("/api/events")
async def events(limit: int = 100):
    return {"events": hub.events[-max(1, min(limit, MAX_EVENTS)):]}


@app.get("/api/mapping")
async def get_mapping():
    return {"mapping": hub.mapping, "rooms": sorted(known_rooms())}


@app.put("/api/mapping")
async def put_mapping(request: Request):
    body = await request.json()
    mapping = body.get("mapping")
    if not isinstance(mapping, dict):
        raise HTTPException(400, "mapping deve essere un oggetto {node_id: stanza}")
    clean: dict[str, str] = {}
    for k, v in mapping.items():
        if not str(k).isdigit() or v not in known_rooms():
            raise HTTPException(400, f"valore non valido: {k} -> {v}")
        clean[str(k)] = v
    hub.save_mapping(clean)
    hub.rooms.clear()
    hub.apply_nodes(hub.nodes)
    hub.broadcast(hub.snapshot())
    return {"mapping": clean}


# ---------- pianta della casa ----------
ID_RE = re.compile(r"^[a-z0-9_]{1,24}$")


def _num(v, lo=-100.0, hi=100.0) -> float:
    f = float(v)
    if not (lo <= f <= hi):
        raise ValueError("numero fuori scala")
    return round(f, 3)


def validate_layout(body: dict) -> dict:
    rooms = body.get("rooms")
    if not isinstance(rooms, list) or not (1 <= len(rooms) <= 40):
        raise ValueError("servono da 1 a 40 stanze")
    out_rooms, ids = [], set()
    for r in rooms:
        rid = str(r.get("id", ""))
        if not ID_RE.match(rid) or rid in ids:
            raise ValueError(f"id stanza non valido o ripetuto: {rid}")
        ids.add(rid)
        out_rooms.append({"id": rid, "name": str(r.get("name", rid))[:30], "x": _num(r["x"]), "z": _num(r["z"]),
                          "w": _num(r["w"], 0.5, 60), "d": _num(r["d"], 0.5, 60),
                          "floor": str(r.get("floor", "wood"))[:12], "accent": str(r.get("accent", "#ffc46b"))[:9]})
    def openings(key):
        lst = body.get(key) or []
        if len(lst) > 200:
            raise ValueError(f"troppi elementi in {key}")
        return [{"axis": "x" if o.get("axis") == "x" else "z", "at": _num(o["at"]), "from": _num(o["from"]), "to": _num(o["to"])} for o in lst]
    furniture = []
    for f in (body.get("furniture") or [])[:400]:
        item = {"t": str(f.get("t", ""))[:16], "x": _num(f["x"]), "z": _num(f["z"]), "r": int(f.get("r", 0)) % 4}
        for k in ("w", "d"):
            if k in f:
                item[k] = _num(f[k], 0.1, 20)
        if "color" in f:
            item["color"] = str(f["color"])[:9]
        if f.get("round"):
            item["round"] = True
        furniture.append(item)
    return {"version": 1, "rooms": out_rooms, "doors": openings("doors"), "windows": openings("windows"), "furniture": furniture}


@app.get("/api/layout")
async def get_layout():
    try:
        return {"layout": json.loads(LAYOUT_FILE.read_text())}
    except Exception:
        return {"layout": None}  # il browser usa la casa di esempio


@app.put("/api/layout")
async def put_layout(request: Request):
    try:
        layout = validate_layout(await request.json())
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(400, f"pianta non valida: {exc}")
    LAYOUT_FILE.write_text(json.dumps(layout, ensure_ascii=False, indent=1))
    # toglie i collegamenti a stanze che non esistono più
    ids = {r["id"] for r in layout["rooms"]}
    hub.save_mapping({k: v for k, v in hub.mapping.items() if v in ids})
    hub.rooms.clear()
    hub.apply_nodes(hub.nodes)
    hub.broadcast({"type": "layout"})
    hub.broadcast(hub.snapshot())
    return {"layout": layout, "mapping": hub.mapping}


@app.delete("/api/layout")
async def reset_layout():
    LAYOUT_FILE.unlink(missing_ok=True)
    hub.broadcast({"type": "layout"})
    return {"layout": None}


# ---------- allenamento ----------
def _train_info() -> dict:
    tr = hub.trainer
    return {"dataset": tr.dataset(), "reports": {str(k): v for k, v in tr.reports.items()},
            "recording": tr.recording_status(),
            "prediction": {str(k): v for k, v in tr.prediction.items()},
            "nodes": [n.get("node_id") for n in hub.nodes], "mapping": hub.mapping}


@app.get("/api/train")
async def train_info():
    return _train_info()


@app.post("/api/train/record")
async def train_record(request: Request):
    body = await request.json()
    try:
        hub.trainer.start_recording(int(body["node_id"]), str(body["label"]), float(body.get("seconds", 60)))
    except (KeyError, ValueError) as exc:
        raise HTTPException(400, str(exc))
    hub.broadcast(hub.snapshot())
    return _train_info()


@app.post("/api/train/stop")
async def train_stop():
    hub.trainer.stop_recording()
    hub.broadcast(hub.snapshot())
    return _train_info()


@app.post("/api/train/fit")
async def train_fit(request: Request):
    body = await request.json()
    try:
        report = await asyncio.to_thread(hub.trainer.train, int(body["node_id"]))
    except (KeyError, ValueError) as exc:
        raise HTTPException(400, str(exc))
    return {"report": report, **_train_info()}


@app.delete("/api/train/label")
async def train_delete_label(node_id: int, label: str):
    try:
        hub.trainer.delete_label(node_id, label)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    return _train_info()


@app.delete("/api/train/model")
async def train_delete_model(node_id: int):
    hub.trainer.delete_model(node_id)
    hub.apply_nodes(hub.nodes)
    hub.broadcast(hub.snapshot())
    return _train_info()


@app.get("/api/stream")
async def stream(request: Request):
    q = hub.subscribe()

    async def gen():
        try:
            yield f"data: {json.dumps(hub.snapshot())}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=15)
                    yield f"data: {json.dumps(msg)}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            hub.unsubscribe(q)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/sw.js")
async def service_worker():
    return FileResponse(WEB_DIR / "sw.js", media_type="application/javascript",
                        headers={"Cache-Control": "no-cache"})


app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
