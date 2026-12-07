import tracker


def test_page1_has_no_b():
    p = tracker.build_yahoo_params("x")
    assert "b" not in p
    assert p["p"] == "x" and p["s1"] == "new" and p["o1"] == "d" and p["n"] == 100


def test_page2_offset():
    assert tracker.build_yahoo_params("x", 2)["b"] == 101


def test_needs_next_page():
    assert tracker.needs_next_page([0] * 100, 1) is True
    assert tracker.needs_next_page([0] * 99, 1) is False
    assert tracker.needs_next_page([0] * 100, 2) is False


def test_platform_url_uses_params():
    url, params = tracker.PLATFORMS["yahoo"]["url"]("x", 2)
    assert params["b"] == 101
