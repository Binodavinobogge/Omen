"""Finto sensing server di RuView, per provare Omen senza hardware.

Uso:  python tools/fake_ruview.py   (ascolta su http://127.0.0.1:3100)
Poi avvia Omen con RUVIEW_URL=http://127.0.0.1:3100 RUVIEW_TOKEN=test

Simula anche i dati grezzi (/api/v1/sensing/latest) con una "scena" che cambia
la forma del segnale: vuoto, divano, tavolo, gatto. Per cambiarla:
  curl -X POST 'http://127.0.0.1:3100/scene?name=divano'
"""
import json
import math
import random
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

SCENES = {
    # forma dell'ampiezza: (centro del "buco", profondità, movimento)
    "vuoto":  (None, 0.0, 0.2),
    "divano": (12, 6.0, 1.0),
    "tavolo": (40, 7.0, 1.5),
    "gatto":  (25, 2.5, 3.0),
}
state = {"scene": "divano", "auto": True, "changed": time.time()}


def amplitude(scene: str) -> list[float]:
    center, depth, motion = SCENES[scene]
    t = time.time()
    out = []
    for i in range(56):
        if 27 <= i <= 37:
            out.append(0.0)
            continue
        base = 18 + 4 * math.sin(i / 6)
        if center is not None:
            base -= depth * math.exp(-((i - center) ** 2) / 30) * (1 + 0.15 * math.sin(t * motion * 3))
        out.append(max(0.0, base + random.gauss(0, 0.6 + motion * 0.2)))
    return out


class H(BaseHTTPRequestHandler):
    def _json(self, body, code=200):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == "/scene":
            name = parse_qs(u.query).get("name", ["divano"])[0]
            state.update(scene=name, auto=False)
            return self._json({"scene": name})
        self._json({}, 404)

    def do_GET(self):
        if self.headers.get("Authorization") != "Bearer test":
            return self._json({"error": "unauthorized"}, 401)
        if state["auto"] and time.time() - state["changed"] > 15:
            state.update(scene=random.choice(list(SCENES)), changed=time.time())
        scene = state["scene"]
        present = scene != "vuoto"
        motion = {"vuoto": "absent", "divano": "present_still", "tavolo": "present_moving", "gatto": "present_moving"}[scene]
        if self.path == "/api/v1/nodes":
            return self._json({"nodes": [{"node_id": 1, "status": "active", "csi_status": "active", "motion_level": motion,
                                          "person_count": 1 if present else 0, "person_count_valid": True, "rssi_dbm": -30}],
                               "total": 1})
        if self.path == "/api/v1/sensing/latest":
            mv = SCENES[scene][2]
            feats = {"variance": 10 + mv * 20 + random.random() * 5, "motion_band_power": mv * 25 + random.random() * 5,
                     "breathing_band_power": 150 + random.random() * 30, "spectral_power": 300 + random.random() * 50,
                     "dominant_freq_hz": 1 + random.random() * 2, "change_points": random.randint(0, 4), "mean_rssi": -30.0}
            return self._json({"node_features": [{"node_id": 1, "features": feats}],
                               "nodes": [{"node_id": 1, "amplitude": amplitude(scene), "rssi_dbm": -30.0}]})
        self._json({}, 404)

    def log_message(self, *a):
        pass


HTTPServer(("127.0.0.1", 3100), H).serve_forever()
