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


def test_parse_yahoo_fixture_excludes_category_nodes():
    # i nodi categoria ({"id":2084231177,"name":...}) non sono inserzioni
    plat = tracker.PLATFORMS["yahoo"]
    items = tracker.parse_items(FIXTURE.read_text(encoding="utf-8"), plat)
    assert len(items) == 4
    assert all(isinstance(i["price_jpy"], int) for i in items)
    assert not any(i["id"].startswith("2084") for i in items)
