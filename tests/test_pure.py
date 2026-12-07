import re

import tracker


def mk(name, must=(), any_=()):
    g = {"name": name, "queries": [name], "must": list(must), "any": list(any_)}
    tracker.compile_group(g)
    return g


def excluded(title):
    t = tracker.norm(title)
    return any(re.search(x, t, re.I) for x in tracker.DEFAULT_EXCLUDE)


def test_norm():
    assert tracker.norm("ＡＢＣ  １２３") == "ABC 123"
    assert tracker.norm(None) == ""


def test_to_int():
    assert tracker.to_int("1,200円") == 1200
    assert tracker.to_int(None) is None
    assert tracker.to_int(True) is None
    assert tracker.to_int({"value": "900"}) == 900


def test_same_title():
    assert tracker.same_title("BBS RS 17インチ…", "BBS RS 17インチ") is True
    assert tracker.same_title("", "x") is False


def test_default_exclude():
    assert excluded("新品 BBS")
    assert excluded("未使用 BBS")
    assert not excluded("新品同様 BBS")
    assert not excluded("未使用に近い BBS")


def test_assign_group_most_specific():
    a = mk("a", must=["BBS"])
    b = mk("b", must=["BBS", "RS"])
    assert tracker.assign_group([a, b], "BBS RS 17インチ") is b
    assert tracker.assign_group([b, a], "BBS RS 17インチ") is b


def test_group_without_rules_never_matches():
    g = mk("empty")
    assert tracker.group_matches(g, "BBS RS") is False


def test_empty_title_none():
    assert tracker.assign_group([mk("a", must=["BBS"])], "") is None
