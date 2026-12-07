from pathlib import Path

import tracker

FIX = Path(__file__).parent / "fixtures"


def _items(name, key):
    plat = tracker.PLATFORMS[key]
    return plat, tracker.parse_items((FIX / name).read_text(encoding="utf-8"), plat)


def test_parse_paypay_fixture():
    plat, items = _items("paypay_search.html", "paypay")
    assert len(items) >= 3
    for it in items:
        assert it["title"]
        assert plat["id_ok"].search(it["id"])  # z\d+
        assert isinstance(it["price_jpy"], int)
        assert it["url"] == plat["item_url"].format(id=it["id"])


def test_parse_paypay_skips_new_shop_items():
    # gli id con altra lettera (es. o1255306137) sono articoli nuovi di negozi: solo usato -> esclusi
    _, items = _items("paypay_search.html", "paypay")
    assert items and all(i["id"].startswith("z") for i in items)


def test_parse_rakuma_fixture():
    plat, items = _items("rakuma_search.html", "rakuma")
    assert len(items) >= 3
    for it in items:
        assert it["title"]
        assert plat["id_ok"].search(it["id"])  # hex 16+
        assert isinstance(it["price_jpy"], int)
        assert it["url"] == plat["item_url"].format(id=it["id"])


def test_parse_rakuma_titles_are_clean():
    # il title dell'anchor finisce con "...の商品詳細ページへのリンク": non deve finire nel titolo
    _, items = _items("rakuma_search.html", "rakuma")
    assert all("商品詳細ページへのリンク" not in i["title"] for i in items)
