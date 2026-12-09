#!/usr/bin/env python3
"""API locale per l'app web: avvia il tracker, serve i risultati, modifica watchlist.json.

Solo libreria standard (piu' requests, gia' usata dal tracker). Ascolta SOLO su 127.0.0.1.
Il tracker gira come processo separato (tracker.py): le sue regole di prudenza restano quelle della riga di comando.

    python src/api.py            # http://127.0.0.1:8765
"""
import argparse
import csv
import json
import os
import re
import subprocess
import sys
import threading
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import requests

import tracker

BASE = Path(__file__).resolve().parent.parent  # radice del repo: qui stanno watchlist.json e risultati.csv
WATCHLIST = BASE / "watchlist.json"
OUT_CSV = BASE / "risultati.csv"
TRACKER_CMD = [sys.executable, "-X", "utf8", str(Path(__file__).resolve().parent / "tracker.py")]

ALLOWED_ORIGINS = {"https://bepirro.github.io", "http://localhost:4200", "http://127.0.0.1:4200"}
ALLOWED_HOSTS = {"127.0.0.1", "localhost"}
MAX_WORKERS = 4          # il tracker da riga di comando permette di piu', ma i siti vanno trattati piano
DEFAULT_WORKERS = 2
MAX_BODY = 1_000_000
PROBE_COOLDOWN = 10.0    # secondi tra due richieste di prova allo stesso sito
PROBE_LAST = {}


class Runner:
    """Un solo giro alla volta: lancia tracker.py, tiene le ultime righe di output e il progresso."""

    def __init__(self):
        self.lock = threading.Lock()
        self.reset()

    def reset(self):
        self.state = "idle"  # idle | running | done | failed | stopped
        self.proc = None
        self.log = []
        self.progress = {"done": 0, "total": 0}
        self.exit_code = None
        self.started = None
        self.finished = None
        self.platforms = []
        self.workers = 0
        self._stop_requested = False

    def start(self, platforms, workers):
        with self.lock:
            if self.state == "running":
                return False
            self.reset()
            self.state = "running"
            self.platforms, self.workers = platforms, workers
            self.started = datetime.now().isoformat(timespec="seconds")
            cmd = TRACKER_CMD + ["--platforms", ",".join(platforms), "--workers", str(workers)]
            self.proc = subprocess.Popen(cmd, cwd=str(BASE), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                         env={**os.environ, "PYTHONIOENCODING": "utf-8"})
            threading.Thread(target=self._pump, args=(self.proc,), daemon=True).start()
            return True

    def _pump(self, proc):
        for raw in proc.stdout:
            line = raw.decode("utf-8", errors="replace").rstrip()
            with self.lock:
                self.log.append(line)
                del self.log[:-300]
                m = re.search(r"Stima richieste: \d+ \(fino a (\d+)", line)
                if m:
                    self.progress["total"] = int(m.group(1))
                m = re.match(r"\s*\.\.\.(\d+)\s*$", line)
                if m:
                    self.progress["done"] = int(m.group(1))
        code = proc.wait()
        with self.lock:
            self.exit_code = code
            self.finished = datetime.now().isoformat(timespec="seconds")
            self.state = "stopped" if self._stop_requested else ("done" if code == 0 else "failed")

    def stop(self):
        with self.lock:
            if self.state != "running" or not self.proc:
                return False
            self._stop_requested = True
            self.proc.terminate()
            return True

    def snapshot(self):
        with self.lock:
            return {"state": self.state, "platforms": self.platforms, "workers": self.workers,
                    "started": self.started, "finished": self.finished, "exit_code": self.exit_code,
                    "progress": dict(self.progress), "log": list(self.log[-120:])}


RUNNER = Runner()


def _int_or_none(s):
    try:
        return int(s)
    except (TypeError, ValueError):
        return None


def read_results():
    if not OUT_CSV.exists():
        return {"rows": [], "updated": None}
    rows = []
    with OUT_CSV.open(encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            rows.append({
                "nuovo": r["nuovo"] == "SI", "coerente": r["regole_gruppo"] == "OK", "sito": r["piattaforma"],
                "gruppo": r["gruppo"], "titolo": r["titolo"], "prezzo_jpy": _int_or_none(r["prezzo_jpy"]),
                "eur": _int_or_none(r["prezzo_eur_circa"]), "url": r["url"],
                "trovato_con": [x for x in r["trovato_con"].split(" | ") if x], "verifica": r["titolo_pagina"]})
    return {"rows": rows, "updated": datetime.fromtimestamp(OUT_CSV.stat().st_mtime).isoformat(timespec="seconds")}


def validate_watchlist(data):
    """Ritorna un messaggio d'errore (str) oppure None se la watchlist e' valida."""
    if not isinstance(data, list) or not data:
        return "La watchlist deve essere una lista non vuota di gruppi."
    names = set()
    for i, g in enumerate(data, 1):
        where = f"Gruppo {i}"
        if not isinstance(g, dict):
            return f"{where}: deve essere un oggetto."
        name = g.get("name")
        if not isinstance(name, str) or not name.strip():
            return f"{where}: 'name' obbligatorio."
        where = f"Gruppo '{name}'"
        if name in names:
            return f"{where}: nome duplicato."
        names.add(name)
        qs = g.get("queries")
        if not isinstance(qs, list) or not qs or not all(isinstance(q, str) and q.strip() for q in qs):
            return f"{where}: 'queries' deve essere una lista non vuota di testi."
        mp = g.get("max_price_jpy")
        if mp is not None and (isinstance(mp, bool) or not isinstance(mp, int) or mp <= 0):
            return f"{where}: 'max_price_jpy' deve essere un intero positivo."
        for field in ("must", "any", "exclude"):
            v = g.get(field, [])
            if not isinstance(v, list) or not all(isinstance(x, str) and x for x in v):
                return f"{where}: '{field}' deve essere una lista di testi."
            for x in v:
                try:
                    re.compile(x, re.I)
                except re.error as e:
                    return f"{where}: regex non valida in '{field}': {x!r} ({e})."
        if not g.get("must") and not g.get("any"):
            return f"{where}: serve almeno una regola in 'must' o 'any'."
    return None


def write_watchlist(data):
    if WATCHLIST.exists():
        WATCHLIST.with_name(WATCHLIST.name + ".bak").write_text(WATCHLIST.read_text(encoding="utf-8"), encoding="utf-8")
    WATCHLIST.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")


class Handler(BaseHTTPRequestHandler):
    server_version = "TrackerApi/1"

    def log_message(self, *a):  # niente rumore in console
        pass

    # --- utilita' -------------------------------------------------------------------------------------------
    def _origin(self):
        return self.headers.get("Origin")

    def _send(self, status, payload=None, extra=None):
        body = b"" if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        origin = self._origin()
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _guard(self):
        """Blocca Host non locali (DNS rebinding) e Origin non ammessi. Ritorna True se la richiesta puo' proseguire."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]")
        if host not in ALLOWED_HOSTS:
            self._send(403, {"error": "Host non ammesso."})
            return False
        origin = self._origin()
        if origin is not None and origin not in ALLOWED_ORIGINS:
            self._send(403, {"error": "Origine non ammessa."})
            return False
        return True

    def _json_body(self):
        n = _int_or_none(self.headers.get("Content-Length")) or 0
        if n > MAX_BODY:
            raise ValueError("Corpo troppo grande.")
        raw = self.rfile.read(n) if n else b""
        try:
            return json.loads(raw.decode("utf-8")) if raw else None
        except ValueError:
            raise ValueError("JSON non valido.")

    # --- metodi ---------------------------------------------------------------------------------------------
    def do_OPTIONS(self):
        if not self._guard():
            return
        self._send(204, None, {
            "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Private-Network": "true",
            "Access-Control-Max-Age": "600"})

    def do_GET(self):
        if not self._guard():
            return
        path = self.path.split("?", 1)[0]
        if path == "/api/health":
            self._send(200, {"ok": True, "platforms": {k: v["label"] for k, v in tracker.PLATFORMS.items()}})
        elif path == "/api/status":
            self._send(200, RUNNER.snapshot())
        elif path == "/api/results":
            self._send(200, read_results())
        elif path == "/api/watchlist":
            try:
                self._send(200, json.loads(WATCHLIST.read_text(encoding="utf-8")))
            except (OSError, ValueError) as e:
                self._send(500, {"error": f"watchlist.json non leggibile: {e}"})
        else:
            self._send(404, {"error": "Non trovato."})

    def do_POST(self):
        if not self._guard():
            return
        path = self.path.split("?", 1)[0]
        try:
            body = self._json_body()
        except ValueError as e:
            return self._send(400, {"error": str(e)})
        if path == "/api/run":
            return self._run(body)
        if path == "/api/stop":
            return self._send(200, {"stopped": RUNNER.stop()})
        if path == "/api/probe":
            return self._probe(body)
        self._send(404, {"error": "Non trovato."})

    def do_PUT(self):
        if not self._guard():
            return
        if self.path.split("?", 1)[0] != "/api/watchlist":
            return self._send(404, {"error": "Non trovato."})
        if RUNNER.snapshot()["state"] == "running":
            return self._send(409, {"error": "Un giro e' in corso: modifica la watchlist dopo."})
        try:
            data = self._json_body()
        except ValueError as e:
            return self._send(400, {"error": str(e)})
        err = validate_watchlist(data)
        if err:
            return self._send(400, {"error": err})
        write_watchlist(data)
        self._send(200, {"ok": True, "groups": len(data)})

    # --- azioni ---------------------------------------------------------------------------------------------
    def _run(self, body):
        body = body if isinstance(body, dict) else {}
        plats = body.get("platforms")
        if (not isinstance(plats, list) or not plats
                or not all(isinstance(p, str) and p in tracker.PLATFORMS for p in plats)):
            return self._send(400, {"error": "Scegli almeno un sito valido: " + ", ".join(tracker.PLATFORMS)})
        workers = body.get("workers", DEFAULT_WORKERS)
        if isinstance(workers, bool) or not isinstance(workers, int) or workers < 1:
            return self._send(400, {"error": "'workers' deve essere un intero >= 1."})
        workers = min(workers, MAX_WORKERS)
        if not RUNNER.start(list(dict.fromkeys(plats)), workers):
            return self._send(409, {"error": "Un giro e' gia' in corso."})
        self._send(202, {"started": True, "workers": workers})

    def _probe(self, body):
        p = body.get("platform") if isinstance(body, dict) else None
        if p not in tracker.PLATFORMS:
            return self._send(400, {"error": "Sito non valido."})
        if RUNNER.snapshot()["state"] == "running":
            return self._send(409, {"error": "Un giro e' in corso."})
        wait = PROBE_LAST.get(p, 0) + PROBE_COOLDOWN - time.monotonic()
        if PROBE_LAST.get(p) is not None and wait > 0:
            return self._send(429, {"error": f"Attendi {wait:.0f} secondi prima di un'altra prova su questo sito."})
        PROBE_LAST[p] = time.monotonic()
        plat = tracker.PLATFORMS[p]
        url, params = plat["url"]("WORK EMOTION CR")
        try:
            r = requests.get(url, params=params, headers=tracker.HEADERS, timeout=25)
        except requests.RequestException as e:
            return self._send(200, {"platform": p, "status": f"errore di rete: {str(e)[:80]}", "items": 0})
        n = len(tracker.parse_items(r.text, plat)) if r.status_code == 200 else 0
        self._send(200, {"platform": p, "status": r.status_code, "items": n})


def make_server(host="127.0.0.1", port=8765):
    if host not in ALLOWED_HOSTS:
        raise ValueError("L'API ascolta solo su localhost.")
    srv = ThreadingHTTPServer((host, port), Handler)
    srv.daemon_threads = True
    return srv


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()
    srv = make_server("127.0.0.1", args.port)
    print(f"API locale su http://127.0.0.1:{args.port}  (Ctrl+C per fermare)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        RUNNER.stop()
        print("\nFermata.")


if __name__ == "__main__":
    main()
