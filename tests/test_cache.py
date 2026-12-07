"""Un sito non scansionato (o con errori) non cancella i suoi risultati precedenti dal report."""
import csv

import tracker
from tests.make_report import make_report

ITEMS_P = [{"id": "z1", "title": "WORKEMO paypay uno", "price_jpy": 30000, "url": "https://example.com/z1"},
           {"id": "z2", "title": "WORKEMO paypay due", "price_jpy": 40000, "url": "https://example.com/z2"}]
ITEMS_R = [{"id": "r1", "title": "WORKEMO rakuma uno", "price_jpy": 50000, "url": "https://example.com/r1"}]


def _rows(outdir):
    with open(outdir / "risultati.csv", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def _count(outdir, label):
    return sum(1 for r in _rows(outdir) if r["piattaforma"] == label)


def test_unscanned_site_keeps_previous_results(tmp_path):
    make_report(tmp_path, items=ITEMS_P, platforms="paypay")
    make_report(tmp_path, items=ITEMS_R, platforms="rakuma")
    assert _count(tmp_path, "PayPayフリマ") == 2
    assert _count(tmp_path, "Rakuma") == 1


def test_site_that_fails_keeps_previous_results(tmp_path, capsys):
    make_report(tmp_path, items=ITEMS_P, platforms="paypay")
    # secondo giro: PayPay risponde 429 su tutto, Rakuma e' ok
    make_report(tmp_path, items=ITEMS_R, platforms="paypay,rakuma",
                status=lambda task, page: 429 if task[0] == "paypay" else 200)
    assert _count(tmp_path, "PayPayフリマ") == 2
    assert _count(tmp_path, "Rakuma") == 1
    assert "precedenti" in capsys.readouterr().out.lower()


def test_clean_scan_replaces_old_results(tmp_path):
    make_report(tmp_path, items=ITEMS_P, platforms="paypay")
    make_report(tmp_path, items=ITEMS_P[:1], platforms="paypay")
    assert _count(tmp_path, "PayPayフリマ") == 1


def test_cached_items_are_not_new(tmp_path):
    make_report(tmp_path, items=ITEMS_P, platforms="paypay")
    make_report(tmp_path, items=ITEMS_R, platforms="rakuma")
    old = [r for r in _rows(tmp_path) if r["piattaforma"] == "PayPayフリマ"]
    assert old and all(r["nuovo"] != "SI" for r in old)


def test_merge_previous_unit():
    cache = {"paypay": [{"id": "z1", "platform": "paypay", "title": "a"},
                        {"id": "z2", "platform": "paypay", "title": "b"}],
             "rakuma": [{"id": "r1", "platform": "rakuma", "title": "c"}]}
    results = {("paypay", "z1"): {"id": "z1", "platform": "paypay", "title": "fresh"}}
    stats = {"paypay": {"items": 1, "err": 1}, "rakuma": {"items": 5, "err": 0}}
    reused = tracker.merge_previous(results, cache, stats)
    # paypay ha errori: i vecchi non riletti tornano, quello riletto resta quello nuovo
    assert results[("paypay", "z1")]["title"] == "fresh"
    assert ("paypay", "z2") in results
    # rakuma pulito: la cache vecchia non viene riusata
    assert ("rakuma", "r1") not in results
    assert reused == {"paypay": 1}
