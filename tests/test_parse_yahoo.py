from pathlib import Path

import tracker

FIXTURE = Path(__file__).parent / "fixtures" / "yahoo_search.html"


def test_parse_yahoo_fixture():
    plat = tracker.PLATFORMS["yahoo"]
    items = tracker.parse_items(FIXTURE.read_text(encoding="utf-8"), plat)
    assert len(items) >= 3
    for it in items:
        assert it["title"]
        assert plat["id_ok"].search(it["id"])
        assert isinstance(it["price_jpy"], int)
        assert it["url"].startswith("https://auctions.yahoo.co.jp/jp/auction/")
