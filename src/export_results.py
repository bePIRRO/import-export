#!/usr/bin/env python3
"""Dopo un giro del tracker su GitHub Actions: risultati.csv -> results.json e log -> run.json.

Uso (dal workflow):  python src/export_results.py OUT_DIR LOG_FILE EXIT_CODE [RUN_ID]
La web app legge results.json e run.json dal branch `data`.
"""
import json
import sys
from datetime import datetime
from pathlib import Path

import api


def export(out_dir, log_path, exit_code, run_id=None):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / "results.json").write_text(json.dumps(api.read_results(), ensure_ascii=False), encoding="utf-8")
    try:
        lines = Path(log_path).read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        lines = []
    run = {"run_id": run_id, "exit_code": int(exit_code), "finished": datetime.now().isoformat(timespec="seconds"),
           "log": lines[-120:]}
    (out / "run.json").write_text(json.dumps(run, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    export(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
