#!/usr/bin/env python3
"""API locale con DATI FINTI, per vedere l'app senza lanciare il tracker vero.

    python mock/serve_mock.py            # http://127.0.0.1:8765
    cd web && npm start                  # poi apri http://localhost:4200 in modalita' "Locale"

Usa mock/risultati.csv e mock/watchlist.json (le modifiche dal modulo Watchlist vanno SOLO in mock/watchlist.json
e .bak). "Esegui" lancia mock/fake_tracker.py, che finge l'avanzamento senza toccare i file veri. "Prova" non fa
richieste ai siti. Non scrive mai in watchlist.json, risultati.csv o seen.json della radice del repo.
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "src"))

import api  # noqa: E402

api.WATCHLIST = HERE / "watchlist.json"
api.OUT_CSV = HERE / "risultati.csv"
api.TRACKER_CMD = [sys.executable, "-X", "utf8", str(HERE / "fake_tracker.py")]
api.PROBE_COOLDOWN = 0


def _fake_probe(self, body):
    p = body.get("platform") if isinstance(body, dict) else None
    if p not in api.tracker.PLATFORMS:
        return self._send(400, {"error": "Sito non valido."})
    self._send(200, {"platform": p, "status": 200, "items": 42})


api.Handler._probe = _fake_probe

if __name__ == "__main__":
    print("MODALITA' MOCK: dati da mock/, nessuna richiesta ai siti, file veri intatti.")
    api.main()
