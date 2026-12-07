import csv
import re
import shutil
import subprocess
from pathlib import Path

import pytest

import tracker
from tests.make_report import make_report

ROOT = Path(__file__).resolve().parent.parent


def item(**kw):
    d = {"id": "x1", "title": "WORKEMO", "price_jpy": 10000, "eur": 60, "url": "https://e.com/x1",
         "platform": "paypay", "found_by": ["g"], "new": True}
    d.update(kw)
    return d


def cells(html_row):
    return re.findall(r"<td[^>]*>(.*?)</td>", html_row, re.S)


def test_cerchio_is_third_cell():
    c = cells(tracker.row_html(item(group="Work Emotion CR")))
    assert c[2] == "Work Emotion CR"
    assert "<a " in c[3]


def test_cerchio_missing_is_dash():
    assert cells(tracker.row_html(item()))[2] == "—"


def test_show_found_is_last_cell():
    c = cells(tracker.row_html(item(found_by=["abc"]), show_found=True))
    assert c[-1] == "abc" and len(c) == 8


def test_escaping_title_and_group():
    row = tracker.row_html(item(title="a'<&b", group="g'<&"))
    assert "data-t='a&#x27;&lt;&amp;b'" in row
    assert ">a&#x27;&lt;&amp;b</a>" in row
    assert "g&#x27;&lt;&amp;" in row
    assert "<&" not in row


def test_price_none_blank_cells():
    c = cells(tracker.row_html(item(price_jpy=None, eur="")))
    assert c[4] == "" and c[5] == ""


def test_empty_title_shows_id():
    row = tracker.row_html(item(title="", id="zz9"))
    assert ">zz9</a>" in row


def test_version():
    assert tracker.VERSION == "v3"
    assert tracker.__doc__.splitlines()[1].startswith("Tracker usato giapponese v3")


def test_report_generation(tmp_path):
    out, _ = make_report(tmp_path)
    html = (out / "report.html").read_text(encoding="utf-8")
    assert "<title>Report v3" in html and "<h2>Report v3" in html
    heads = re.findall(r"<th[^>]*>(.*?)</th>", html)
    assert heads[:7] == ["Nuovo", "Sito", "Cerchio", "Titolo", "Prezzo ¥", "≈ €", "Verif."]
    assert "Trovato cercando" in heads
    assert "Cerchi &#x27; &lt; &amp;" in html
    assert ">u1</a>" in html  # titolo vuoto -> id
    assert "<script>" in html and "sort" in html.lower()
    rows = list(csv.reader((out / "risultati.csv").open(encoding="utf-8-sig")))
    assert rows[0] == ["data", "nuovo", "regole_gruppo", "titolo_pagina", "piattaforma", "gruppo", "titolo",
                       "titolo_reale", "prezzo_jpy", "prezzo_eur_circa", "url", "trovato_con"]


def test_request_total_counts_attempts(tmp_path, capsys):
    make_report(tmp_path)
    assert "Richieste effettuate: 1" in capsys.readouterr().out


def test_corrupt_seen_json_is_first_run(tmp_path, capsys):
    for bad in ("", "{not json", '{"a": 1}'):
        d = tmp_path / ("c%d" % len(bad))
        out, _ = make_report(d, seen_text=bad)
        html = (out / "report.html").read_text(encoding="utf-8")
        assert "prima esecuzione" in html


def test_load_seen(tmp_path):
    p = tmp_path / "s.json"
    assert tracker.load_seen(p) == (set(), True)
    p.write_text('["a:1"]', encoding="utf-8")
    assert tracker.load_seen(p) == ({"a:1"}, False)


@pytest.mark.skipif(shutil.which("node") is None or not (ROOT / "node_modules" / "jsdom").exists(),
                    reason="node/jsdom non disponibili")
def test_js_sort_filter():
    r = subprocess.run(["node", str(ROOT / "tests" / "js" / "sort_filter.test.js")],
                       capture_output=True, text=True, cwd=ROOT, timeout=120)
    assert r.returncode == 0, r.stdout + r.stderr
