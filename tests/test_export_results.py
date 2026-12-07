"""export_results: dopo un giro su GitHub trasforma risultati.csv e il log in results.json e run.json."""
import csv
import json

import api
import export_results

HEAD = ["data", "nuovo", "regole_gruppo", "titolo_pagina", "piattaforma", "gruppo", "titolo", "titolo_reale",
        "prezzo_jpy", "prezzo_eur_circa", "url", "trovato_con"]


def _csv(path):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(HEAD)
        w.writerow(["2026-12-07 10:00", "SI", "OK", "non controllato", "Rakuma", "G1", "BBS RS", "", "30000", "180",
                    "https://example.com/r1", "G1"])


def test_writes_results_and_run_json(tmp_path, monkeypatch):
    csv_path = tmp_path / "risultati.csv"
    _csv(csv_path)
    monkeypatch.setattr(api, "OUT_CSV", csv_path)
    log = tmp_path / "run.log"
    log.write_text("\n".join(f"riga {i}" for i in range(300)), encoding="utf-8")
    out = tmp_path / "out"
    export_results.export(out, log, exit_code=0, run_id="123")
    res = json.loads((out / "results.json").read_text(encoding="utf-8"))
    assert res["rows"][0]["titolo"] == "BBS RS" and res["rows"][0]["nuovo"] is True
    run = json.loads((out / "run.json").read_text(encoding="utf-8"))
    assert run["run_id"] == "123" and run["exit_code"] == 0
    assert len(run["log"]) == 120 and run["log"][-1] == "riga 299"
    assert run["finished"]


def test_missing_csv_gives_empty_results(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "OUT_CSV", tmp_path / "nope.csv")
    log = tmp_path / "run.log"
    log.write_text("ERRORE", encoding="utf-8")
    export_results.export(tmp_path / "out", log, exit_code=1, run_id="9")
    assert json.loads((tmp_path / "out" / "results.json").read_text(encoding="utf-8"))["rows"] == []
    assert json.loads((tmp_path / "out" / "run.json").read_text(encoding="utf-8"))["exit_code"] == 1


def test_missing_log_is_ok(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "OUT_CSV", tmp_path / "nope.csv")
    export_results.export(tmp_path / "out", tmp_path / "no.log", exit_code=0, run_id=None)
    assert json.loads((tmp_path / "out" / "run.json").read_text(encoding="utf-8"))["log"] == []
