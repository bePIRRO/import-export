#!/usr/bin/env python3
"""Rigenera web/src/app/core/mock-data.ts (dati finti dell'app in `ng serve`) da mock/risultati.csv e mock/watchlist.json.

    python mock/export_web_mock.py
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "src"))

import api  # noqa: E402

api.OUT_CSV = HERE / "risultati.csv"
res = api.read_results()
res["updated"] = "2026-12-14T19:05:00"  # fisso: cosi' il file generato non cambia a ogni esecuzione
groups = json.loads((HERE / "watchlist.json").read_text(encoding="utf-8"))
out = f'''/**
 * Dati finti per `ng serve` quando l'API locale non e' avviata. GENERATO da mock/export_web_mock.py
 * a partire da mock/risultati.csv e mock/watchlist.json: non modificare a mano.
 */
import {{ Group, Results }} from './models';

export const MOCK_RESULTS: Results = {json.dumps(res, ensure_ascii=False, indent=2)};

export const MOCK_GROUPS: Group[] = {json.dumps(groups, ensure_ascii=False, indent=2)};
'''
target = HERE.parent / "web" / "src" / "app" / "core" / "mock-data.ts"
target.write_text(out, encoding="utf-8")
print(f"scritto {target} ({len(res['rows'])} righe, {len(groups)} gruppi)")
