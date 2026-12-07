import json
from pathlib import Path

import tracker

WATCHLIST = Path(__file__).resolve().parent.parent / "watchlist.json"


def _groups():
    groups = json.loads(WATCHLIST.read_text(encoding="utf-8"))
    for g in groups:
        tracker.compile_group(g)
    return groups


def test_ssr_star_formula_14_not_bbs():
    # Titolo reale di Yahoo s1222537270 (visto dal vivo il 2026-12-07)
    title = "深リム 当時物 旧車 SSR STAR FORMULA\u300014インチ\u30007J+8(実測)\u30004H-114.3\u3000中古2本 メッシュ"
    g = tracker.assign_group(_groups(), title)
    assert g is None or not g["name"].startswith("BBS")
