"""norm() espone sia la forma katakana sia quella latina dei marchi/modelli noti (ビービーエス <-> BBS)."""
import tracker


def _group(**kw):
    g = {"name": "t", "queries": ["x"], **kw}
    tracker.compile_group(g)
    return g


def test_katakana_title_gets_latin_form():
    assert "BBS" in tracker.norm("ビービーエス RS-GT 17インチ")
    assert "WORK" in tracker.norm("ワーク エモーション CR")
    assert "RAYS" in tracker.norm("レイズ ホムラ 18インチ")
    assert "VOLK RACING" in tracker.norm("ボルクレーシング TE37")


def test_latin_title_gets_katakana_form():
    assert "ビービーエス" in tracker.norm("BBS RS-GT 17インチ")
    assert "ワーク" in tracker.norm("WORK EMOTION CR")
    assert "レイズ" in tracker.norm("RAYS HOMURA")


def test_original_text_is_kept():
    n = tracker.norm("ビービーエス ホイール 当時物")
    assert n.startswith("ビービーエス ホイール 当時物")


def test_latin_only_rule_matches_katakana_title():
    g = _group(must=[r"(?<![A-Za-z])BBS(?![A-Za-z])", r"RS-GT"])
    assert tracker.group_matches(g, "ビービーエス RS-GT 17インチ ホイール")


def test_katakana_only_rule_matches_latin_title():
    g = _group(must=["ビービーエス", "RS"])
    assert tracker.group_matches(g, "BBS RS 17インチ 鍛造")


def test_no_fold_inside_longer_words():
    assert "WORK" not in tracker.norm("ネットワーク ホイール")  # ワーク preceded by katakana
    assert "WORK" not in tracker.norm("ワークス チューン")  # ワーク followed by katakana
    assert "ワーク" not in tracker.norm("NETWORK wheel")  # WORK preceded by a letter
    assert "ワーク" not in tracker.norm("WORKS wheel")  # WORK followed by a letter


def test_longest_brand_wins():
    n = tracker.norm("ウェッズスポーツ SA-72R")
    assert "WEDSSPORT" in n


def test_existing_behaviour_unchanged():
    assert tracker.norm("ＡＢＣ  １２３") == "ABC 123"
    assert tracker.norm(None) == ""
    assert tracker.norm("17インチ 7J") == "17インチ 7J"
