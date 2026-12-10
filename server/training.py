"""Allenamento personalizzato di Omen.

Idea: RuView ci dà, per ogni sensore, ~40 campioni al secondo con 7 "feature"
calcolate (varianza, energia del movimento, respiro...) e l'ampiezza del segnale
su ogni sottoportante Wi-Fi. Il corpo di una persona (o di un gatto) cambia la
"forma" di quell'ampiezza in modo diverso a seconda di dove si trova.

1. Registrazione: mentre sei in una situazione (es. "divano") salviamo i
   campioni grezzi in data/training/node_<id>/<etichetta>/<sessione>.jsonl
2. Addestramento: tagliamo i campioni in finestre di WINDOW secondi, da ogni
   finestra ricaviamo un vettore di numeri e alleniamo un Random Forest.
3. Previsione: in tempo reale guardiamo gli ultimi WINDOW secondi e chiediamo
   al modello quale etichetta somiglia di più.
"""
from __future__ import annotations

import json
import re
import time
from collections import deque
from pathlib import Path
from typing import Any

import numpy as np

FEATURE_KEYS = ["variance", "motion_band_power", "breathing_band_power", "spectral_power",
                "dominant_freq_hz", "change_points", "mean_rssi"]
BINS = 32            # l'ampiezza viene ricampionata su 32 "fasce" di frequenza
WINDOW = 3.0         # secondi per finestra
STEP = 0.5           # passo tra una finestra e la successiva in addestramento
MIN_SAMPLES = 10     # campioni minimi in una finestra
LABEL_RE = re.compile(r"^[a-z0-9_]{1,24}$")


def clean_label(label: str) -> str:
    label = label.strip().lower().replace(" ", "_")
    label = (label.replace("à", "a").replace("è", "e").replace("é", "e")
             .replace("ì", "i").replace("ò", "o").replace("ù", "u"))
    if not LABEL_RE.match(label):
        raise ValueError("etichetta non valida: usa lettere, numeri e _ (max 24)")
    return label


def sample_from_latest(latest: dict) -> dict[int, dict]:
    """Estrae un campione per sensore dalla risposta di /api/v1/sensing/latest."""
    out: dict[int, dict] = {}
    feats = {nf.get("node_id"): nf for nf in latest.get("node_features") or []}
    for node in latest.get("nodes") or []:
        nid = node.get("node_id")
        amp = node.get("amplitude")
        if nid is None or not amp:
            continue
        f = (feats.get(nid) or {}).get("features") or latest.get("features") or {}
        out[int(nid)] = {
            "t": time.time(),
            "f": [float(f.get(k) or 0.0) for k in FEATURE_KEYS],
            "a": [round(float(x), 3) for x in amp],
            "r": float(node.get("rssi_dbm") or 0.0),
        }
    return out


def _resample(a: list[float]) -> np.ndarray:
    arr = np.asarray(a, dtype=float)
    if arr.size == BINS:
        return arr
    if arr.size == 0:
        return np.zeros(BINS)
    x = np.linspace(0, arr.size - 1, BINS)
    return np.interp(x, np.arange(arr.size), arr)


def window_vector(samples: list[dict]) -> np.ndarray:
    """Trasforma una finestra di campioni in un vettore di numeri per il modello."""
    f = np.array([s["f"] for s in samples], dtype=float)
    amps = np.array([_resample(s["a"]) for s in samples])
    # forma normalizzata (indipendente dal guadagno del ricevitore)
    norm = amps / (amps.mean(axis=1, keepdims=True) + 1e-6)
    r = np.array([s["r"] for s in samples], dtype=float)
    diff = np.abs(np.diff(amps, axis=0)).mean(axis=1) if len(amps) > 1 else np.zeros(1)
    return np.concatenate([
        f.mean(0), f.std(0),
        norm.mean(0), norm.std(0),
        [amps.mean(), amps.std(), r.mean(), r.std(), diff.mean(), diff.std()],
    ])


def windows(samples: list[dict], step: float = STEP) -> list[list[dict]]:
    if not samples:
        return []
    out, start = [], samples[0]["t"]
    end = samples[-1]["t"]
    i0 = 0
    while start + WINDOW <= end + 1e-6:
        while i0 < len(samples) and samples[i0]["t"] < start:
            i0 += 1
        w = [s for s in samples[i0:] if s["t"] < start + WINDOW]
        if len(w) >= MIN_SAMPLES:
            out.append(w)
        start += step
    return out


class Trainer:
    def __init__(self, data_dir: Path) -> None:
        self.root = data_dir / "training"
        self.models_dir = data_dir / "models"
        self.root.mkdir(parents=True, exist_ok=True)
        self.models_dir.mkdir(parents=True, exist_ok=True)
        self.recording: dict | None = None
        self.buffers: dict[int, deque] = {}
        self.models: dict[int, Any] = {}
        self.reports: dict[int, dict] = {}
        self.history: dict[int, deque] = {}
        self.prediction: dict[int, dict] = {}
        self._load_models()

    # ---------- registrazione ----------
    def start_recording(self, node_id: int, label: str, seconds: float) -> dict:
        if self.recording:
            raise ValueError("c'è già una registrazione in corso")
        label = clean_label(label)
        seconds = max(10.0, min(float(seconds), 600.0))
        session = time.strftime("%Y%m%d-%H%M%S")
        path = self.root / f"node_{node_id}" / label / f"{session}.jsonl"
        path.parent.mkdir(parents=True, exist_ok=True)
        self.recording = {"node_id": node_id, "label": label, "path": str(path), "started": time.time(),
                          "seconds": seconds, "samples": 0, "_fh": path.open("a")}
        return self.recording_status()

    def stop_recording(self) -> dict | None:
        rec = self.recording
        if not rec:
            return None
        rec["_fh"].close()
        self.recording = None
        if rec["samples"] < MIN_SAMPLES:
            Path(rec["path"]).unlink(missing_ok=True)
        return {k: v for k, v in rec.items() if not k.startswith("_")}

    def recording_status(self) -> dict | None:
        rec = self.recording
        if not rec:
            return None
        return {"node_id": rec["node_id"], "label": rec["label"], "samples": rec["samples"],
                "elapsed": time.time() - rec["started"], "seconds": rec["seconds"]}

    def add_samples(self, per_node: dict[int, dict]) -> None:
        now = time.time()
        for nid, s in per_node.items():
            buf = self.buffers.setdefault(nid, deque())
            buf.append(s)
            while buf and now - buf[0]["t"] > WINDOW:
                buf.popleft()
        rec = self.recording
        if rec:
            s = per_node.get(rec["node_id"])
            if s:
                rec["_fh"].write(json.dumps(s) + "\n")
                rec["samples"] += 1
            if now - rec["started"] >= rec["seconds"]:
                self.stop_recording()

    # ---------- dataset ----------
    def dataset(self, node_id: int | None = None) -> list[dict]:
        out = []
        for node_dir in sorted(self.root.glob("node_*")):
            nid = int(node_dir.name.split("_")[1])
            if node_id is not None and nid != node_id:
                continue
            for label_dir in sorted(p for p in node_dir.iterdir() if p.is_dir()):
                sessions = sorted(label_dir.glob("*.jsonl"))
                seconds = 0.0
                for s in sessions:
                    lines = s.read_text().splitlines()
                    if len(lines) >= 2:
                        seconds += json.loads(lines[-1])["t"] - json.loads(lines[0])["t"]
                out.append({"node_id": nid, "label": label_dir.name, "sessions": len(sessions), "seconds": round(seconds)})
        return out

    def delete_label(self, node_id: int, label: str) -> None:
        d = self.root / f"node_{node_id}" / clean_label(label)
        if d.is_dir():
            for f in d.glob("*.jsonl"):
                f.unlink()
            d.rmdir()

    def _sessions(self, node_id: int) -> dict[str, list[list[dict]]]:
        out: dict[str, list[list[dict]]] = {}
        base = self.root / f"node_{node_id}"
        for label_dir in sorted(p for p in base.iterdir() if p.is_dir()) if base.exists() else []:
            for f in sorted(label_dir.glob("*.jsonl")):
                samples = [json.loads(line) for line in f.read_text().splitlines() if line.strip()]
                if samples:
                    out.setdefault(label_dir.name, []).append(samples)
        return out

    # ---------- addestramento ----------
    def train(self, node_id: int) -> dict:
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.metrics import confusion_matrix
        import joblib

        sessions = self._sessions(node_id)
        if len(sessions) < 2:
            raise ValueError("servono almeno 2 etichette registrate per questo sensore")
        # Valutazione onesta: per ogni registrazione, i primi 70% per allenare e
        # gli ultimi 30% (con 1 finestra di distacco) per verificare. Così il test
        # non contiene finestre quasi identiche a quelle di allenamento.
        Xtr, ytr, Xte, yte, Xall, yall = [], [], [], [], [], []
        for label, sess_list in sessions.items():
            for samples in sess_list:
                ws = windows(samples)
                vecs = [window_vector(w) for w in ws]
                Xall += vecs
                yall += [label] * len(vecs)
                cut = int(len(vecs) * 0.7)
                gap = int(WINDOW / STEP)
                Xtr += vecs[:cut]
                ytr += [label] * cut
                Xte += vecs[cut + gap:]
                yte += [label] * len(vecs[cut + gap:])
        if len(set(ytr)) < 2 or not Xte:
            raise ValueError("registrazioni troppo corte: registra almeno 30 secondi per etichetta")
        labels = sorted(set(yall))
        clf = RandomForestClassifier(n_estimators=200, min_samples_leaf=2, class_weight="balanced", random_state=0, n_jobs=-1)
        clf.fit(np.array(Xtr), ytr)
        pred = clf.predict(np.array(Xte))
        acc = float(np.mean(pred == np.array(yte)))
        cm = confusion_matrix(yte, pred, labels=labels).tolist()
        per_label = {lab: (cm[i][i] / max(1, sum(cm[i]))) for i, lab in enumerate(labels)}
        # modello finale allenato su tutti i dati
        final = RandomForestClassifier(n_estimators=200, min_samples_leaf=2, class_weight="balanced", random_state=0, n_jobs=-1)
        final.fit(np.array(Xall), yall)
        report = {"node_id": node_id, "labels": labels, "accuracy": round(acc, 3),
                  "per_label": {k: round(v, 3) for k, v in per_label.items()}, "confusion": cm,
                  "windows": len(yall), "trained_at": time.time()}
        joblib.dump({"model": final, "report": report}, self.models_dir / f"node_{node_id}.joblib")
        self.models[node_id] = final
        self.reports[node_id] = report
        self.history.pop(node_id, None)
        return report

    def delete_model(self, node_id: int) -> None:
        (self.models_dir / f"node_{node_id}.joblib").unlink(missing_ok=True)
        self.models.pop(node_id, None)
        self.reports.pop(node_id, None)
        self.prediction.pop(node_id, None)

    def _load_models(self) -> None:
        try:
            import joblib
        except ImportError:
            return
        for f in self.models_dir.glob("node_*.joblib"):
            try:
                data = joblib.load(f)
                nid = int(f.stem.split("_")[1])
                self.models[nid] = data["model"]
                self.reports[nid] = data["report"]
            except Exception:
                pass

    # ---------- previsione ----------
    def predict(self) -> dict[int, dict]:
        now = time.time()
        for nid, model in self.models.items():
            buf = self.buffers.get(nid)
            if not buf or len(buf) < MIN_SAMPLES or now - buf[-1]["t"] > 2:
                self.prediction.pop(nid, None)
                continue
            probs = model.predict_proba(window_vector(list(buf)).reshape(1, -1))[0]
            hist = self.history.setdefault(nid, deque(maxlen=4))
            hist.append(probs)
            avg = np.mean(hist, axis=0)
            i = int(np.argmax(avg))
            self.prediction[nid] = {"label": str(model.classes_[i]), "confidence": round(float(avg[i]), 3),
                                    "probs": {str(c): round(float(p), 3) for c, p in zip(model.classes_, avg)}}
        return self.prediction
