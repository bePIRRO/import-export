"""API locale (api.py): esegue il tracker, serve i risultati e permette di modificare watchlist.json."""
import csv
import http.client
import json
import sys
import threading
import time

import pytest

import api

PAGES = "https://bepirro.github.io"

FAKE_TRACKER = """\
import sys, time
print("2 gruppi, 4 richieste su paypay (2 in parallelo)...", flush=True)
print("Stima richieste: 4 (fino a 4 se ogni ricerca Yahoo ha una pagina 2)", flush=True)
print("  ...2", flush=True)
time.sleep(float(sys.argv[sys.argv.index('--sleep') + 1]) if '--sleep' in sys.argv else 0)
print("Fatto in 1s. Coerenti: 1 | da verificare: 0 | scartati: 0", flush=True)
"""

CSV_HEAD = ["data", "nuovo", "regole_gruppo", "titolo_pagina", "piattaforma", "gruppo", "titolo", "titolo_reale",
            "prezzo_jpy", "prezzo_eur_circa", "url", "trovato_con"]


@pytest.fixture
def srv(tmp_path, monkeypatch):
    fake = tmp_path / "fake_tracker.py"
    fake.write_text(FAKE_TRACKER, encoding="utf-8")
    (tmp_path / "watchlist.json").write_text(
        json.dumps([{"name": "G1", "queries": ["q"], "max_price_jpy": 1000, "must": ["BBS"]}]), encoding="utf-8")
    with open(tmp_path / "risultati.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(CSV_HEAD)
        w.writerow(["2026-12-07 10:00", "SI", "OK", "non controllato", "PayPayフリマ", "G1", "BBS RS 17", "", "30000",
                    "180", "https://example.com/z1", "G1"])
        w.writerow(["2026-12-07 10:00", "", "DA VERIFICARE", "non controllato", "Rakuma", "", "Cerchio x", "", "",
                    "", "https://example.com/r1", "G1 | G2"])
    monkeypatch.setattr(api, "TRACKER_CMD", [sys.executable, str(fake)])
    monkeypatch.setattr(api, "WATCHLIST", tmp_path / "watchlist.json")
    monkeypatch.setattr(api, "OUT_CSV", tmp_path / "risultati.csv")
    api.RUNNER.reset()
    api.PROBE_LAST.clear()
    server = api.make_server("127.0.0.1", 0)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    yield server
    api.RUNNER.stop()
    server.shutdown()
    server.server_close()


def call(server, method, path, body=None, headers=None):
    host, port = server.server_address
    c = http.client.HTTPConnection(host, port, timeout=10)
    h = {"Origin": PAGES}
    h.update(headers or {})
    data = None
    if body is not None:
        data = json.dumps(body)
        h["Content-Type"] = "application/json"
    c.request(method, path, body=data, headers=h)
    r = c.getresponse()
    raw = r.read()
    try:
        payload = json.loads(raw) if raw else None
    except ValueError:
        payload = raw
    return r.status, dict(r.getheaders()), payload


def wait_state(server, wanted, timeout=15):
    end = time.time() + timeout
    while time.time() < end:
        _, _, st = call(server, "GET", "/api/status")
        if st["state"] in wanted:
            return st
        time.sleep(0.1)
    raise AssertionError(f"stato non raggiunto: {wanted}, ultimo: {st}")


def test_health(srv):
    status, _, body = call(srv, "GET", "/api/health")
    assert status == 200 and body["ok"] is True


def test_cors_allowed_origin_and_private_network_preflight(srv):
    status, h, _ = call(srv, "OPTIONS", "/api/run", headers={
        "Access-Control-Request-Method": "POST", "Access-Control-Request-Private-Network": "true"})
    assert status in (200, 204)
    assert h["Access-Control-Allow-Origin"] == PAGES
    assert h["Access-Control-Allow-Private-Network"] == "true"
    assert "POST" in h["Access-Control-Allow-Methods"]


def test_foreign_origin_is_rejected(srv):
    status, h, _ = call(srv, "POST", "/api/run", {"platforms": ["paypay"]}, headers={"Origin": "https://evil.example"})
    assert status == 403
    assert "Access-Control-Allow-Origin" not in h
    status, h, _ = call(srv, "GET", "/api/results", headers={"Origin": "https://evil.example"})
    assert status == 403


def test_foreign_host_header_is_rejected(srv):
    status, _, _ = call(srv, "GET", "/api/health", headers={"Host": "evil.example"})
    assert status == 403


def test_run_rejects_bad_input(srv):
    assert call(srv, "POST", "/api/run", {"platforms": ["nope"]})[0] == 400
    assert call(srv, "POST", "/api/run", {"platforms": []})[0] == 400
    assert call(srv, "POST", "/api/run", {"platforms": ["paypay"], "workers": "x"})[0] == 400


def test_run_lifecycle_and_progress(srv):
    status, _, body = call(srv, "POST", "/api/run", {"platforms": ["paypay"], "workers": 2})
    assert status == 202
    st = wait_state(srv, {"done"})
    assert st["exit_code"] == 0
    assert st["progress"] == {"done": 2, "total": 4}
    assert any("Fatto in" in line for line in st["log"])


def test_workers_are_capped(srv):
    call(srv, "POST", "/api/run", {"platforms": ["paypay"], "workers": 99})
    st = wait_state(srv, {"done"})
    assert st["workers"] == api.MAX_WORKERS


def test_second_run_while_running_is_409_and_stop_works(srv, monkeypatch):
    monkeypatch.setattr(api, "TRACKER_CMD", api.TRACKER_CMD + ["--sleep", "20"])
    assert call(srv, "POST", "/api/run", {"platforms": ["paypay"]})[0] == 202
    wait_state(srv, {"running"})
    assert call(srv, "POST", "/api/run", {"platforms": ["paypay"]})[0] == 409
    assert call(srv, "POST", "/api/stop")[0] == 200
    st = wait_state(srv, {"stopped"})
    assert st["state"] == "stopped"


def test_failed_exit_code_is_reported(srv, monkeypatch, tmp_path):
    bad = tmp_path / "bad.py"
    bad.write_text("import sys; print('ERRORE: nessun risultato'); sys.exit(1)", encoding="utf-8")
    monkeypatch.setattr(api, "TRACKER_CMD", [sys.executable, str(bad)])
    call(srv, "POST", "/api/run", {"platforms": ["paypay"]})
    st = wait_state(srv, {"failed"})
    assert st["exit_code"] == 1


def test_results_are_parsed_from_csv(srv):
    status, _, body = call(srv, "GET", "/api/results")
    assert status == 200
    rows = body["rows"]
    assert len(rows) == 2
    assert rows[0] == {"nuovo": True, "coerente": True, "sito": "PayPayフリマ", "gruppo": "G1", "titolo": "BBS RS 17",
                       "prezzo_jpy": 30000, "eur": 180, "url": "https://example.com/z1", "trovato_con": ["G1"],
                       "verifica": "non controllato"}
    assert rows[1]["coerente"] is False and rows[1]["prezzo_jpy"] is None and rows[1]["trovato_con"] == ["G1", "G2"]
    assert body["updated"]


def test_results_missing_csv_is_empty(srv, tmp_path):
    (tmp_path / "risultati.csv").unlink()
    status, _, body = call(srv, "GET", "/api/results")
    assert status == 200 and body["rows"] == []


def test_watchlist_get(srv):
    status, _, body = call(srv, "GET", "/api/watchlist")
    assert status == 200 and body[0]["name"] == "G1"


def test_watchlist_put_valid_writes_file_and_backup(srv, tmp_path):
    new = [{"name": "G2", "queries": ["a", "b"], "max_price_jpy": 5000, "must": ["RAYS"], "any": ["TE37|CE28"],
            "exclude": ["レプリカ"]}]
    status, _, _ = call(srv, "PUT", "/api/watchlist", new)
    assert status == 200
    assert json.loads((tmp_path / "watchlist.json").read_text(encoding="utf-8")) == new
    assert json.loads((tmp_path / "watchlist.json.bak").read_text(encoding="utf-8"))[0]["name"] == "G1"


@pytest.mark.parametrize("bad", [
    {"not": "a list"},
    [{"queries": ["q"], "must": ["x"]}],                                   # senza name
    [{"name": "G", "queries": [], "must": ["x"]}],                         # senza queries
    [{"name": "G", "queries": ["q"], "must": ["("]}],                      # regex rotta
    [{"name": "G", "queries": ["q"], "must": ["x"], "max_price_jpy": "a"}],
    [{"name": "G", "queries": ["q"]}],                                     # ne must ne any
    [{"name": "G", "queries": ["q"], "must": ["x"]}, {"name": "G", "queries": ["r"], "must": ["y"]}],  # nome doppio
])
def test_watchlist_put_invalid_is_400_and_file_unchanged(srv, tmp_path, bad):
    before = (tmp_path / "watchlist.json").read_text(encoding="utf-8")
    status, _, body = call(srv, "PUT", "/api/watchlist", bad)
    assert status == 400 and "error" in body
    assert (tmp_path / "watchlist.json").read_text(encoding="utf-8") == before


def test_probe_unknown_platform_400(srv):
    assert call(srv, "POST", "/api/probe", {"platform": "nope"})[0] == 400


def test_probe_returns_status_and_has_cooldown(srv, monkeypatch):
    class R:
        status_code = 200
        text = "<html></html>"

    monkeypatch.setattr(api.requests, "get", lambda *a, **k: R())
    monkeypatch.setattr(api.tracker, "parse_items", lambda html, plat: [{"id": "x"}] * 3)
    status, _, body = call(srv, "POST", "/api/probe", {"platform": "yahoo"})
    assert status == 200 and body == {"platform": "yahoo", "status": 200, "items": 3}
    # secondo probe subito dopo sullo stesso sito: bloccato dal cooldown
    status, _, body = call(srv, "POST", "/api/probe", {"platform": "yahoo"})
    assert status == 429 and "attendi" in body["error"].lower()
    # un altro sito non e' bloccato
    assert call(srv, "POST", "/api/probe", {"platform": "rakuma"})[0] == 200
