"""Finto sensing server di RuView, per provare Omen senza hardware.

Uso:  python tools/fake_ruview.py   (ascolta su http://127.0.0.1:3100)
Poi avvia Omen con RUVIEW_URL=http://127.0.0.1:3100 RUVIEW_TOKEN=test
"""
import json
import random
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

STATES = ["absent", "present_still", "present_moving"]
nodes = {1: {"motion": "present_still", "count": 1}, 2: {"motion": "absent", "count": 0}}
last = 0.0


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        global last
        if self.headers.get("Authorization") != "Bearer test":
            self.send_response(401); self.end_headers(); return
        if self.path != "/api/v1/nodes":
            self.send_response(404); self.end_headers(); return
        if time.time() - last > 8:
            last = time.time()
            for n in nodes.values():
                n["motion"] = random.choice(STATES)
                n["count"] = 0 if n["motion"] == "absent" else random.choice([1, 1, 2])
        body = {"nodes": [{"node_id": i, "status": "active", "csi_status": "active", "motion_level": n["motion"],
                           "person_count": n["count"], "person_count_valid": True, "rssi_dbm": -35 - i}
                          for i, n in nodes.items()], "total": len(nodes)}
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a):
        pass


HTTPServer(("127.0.0.1", 3100), H).serve_forever()
