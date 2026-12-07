import pytest

import tracker


class FakeResp:
    def __init__(self, status, text="<html></html>"):
        self.status_code = status
        self.text = text


class FakeSession:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def get(self, url, params=None, timeout=None):
        self.calls.append(url)
        r = self.responses.pop(0)
        if isinstance(r, Exception):
            raise r
        return r


@pytest.fixture(autouse=True)
def _fast(monkeypatch):
    monkeypatch.setattr(tracker.time, "sleep", lambda s: None)
    tracker._BLOCKED.clear()
    tracker._LAST_REQ.clear()
    yield
    tracker._BLOCKED.clear()
    tracker._LAST_REQ.clear()


def _use(monkeypatch, responses):
    s = FakeSession(responses)
    monkeypatch.setattr(tracker, "session", lambda: s)
    monkeypatch.setattr(tracker, "parse_items", lambda html, plat: [{"id": "x"}])
    return s


def test_ok_returns_items_in_one_attempt(monkeypatch):
    s = _use(monkeypatch, [FakeResp(200)])
    task, items, status, size, attempts = tracker.fetch_one(("paypay", "g", "q"), False)
    assert status == 200 and attempts == 1 and items == [{"id": "x"}]
    assert len(s.calls) == 1


@pytest.mark.parametrize("code", [404, 500, 503])
def test_http_error_is_not_retried(monkeypatch, code):
    s = _use(monkeypatch, [FakeResp(code), FakeResp(200)])
    task, items, status, size, attempts = tracker.fetch_one(("yahoo", "g", "q"), False)
    assert status == code and items == [] and attempts == 1
    assert len(s.calls) == 1


def test_network_error_is_retried_once(monkeypatch):
    s = _use(monkeypatch, [OSError("boom"), FakeResp(200)])
    task, items, status, size, attempts = tracker.fetch_one(("rakuma", "g", "q"), False)
    assert status == 200 and attempts == 2
    assert len(s.calls) == 2


def test_429_blocks_the_site_for_the_rest_of_the_run(monkeypatch):
    s = _use(monkeypatch, [FakeResp(429), FakeResp(200)])
    _, _, status1, _, att1 = tracker.fetch_one(("paypay", "g", "q1"), False)
    assert status1 == 429 and att1 == 1
    # il secondo task dello stesso sito non fa nessuna richiesta
    _, items2, status2, _, att2 = tracker.fetch_one(("paypay", "g", "q2"), False)
    assert items2 == [] and att2 == 0
    assert "429" in str(status2) and "saltata" in str(status2)
    assert len(s.calls) == 1


def _clocked(monkeypatch):
    clock = [100.0]
    times = []

    def fake_sleep(s):
        clock[0] += s

    class TimedSession(FakeSession):
        def get(self, url, params=None, timeout=None):
            times.append(clock[0])
            return FakeResp(200)

    monkeypatch.setattr(tracker.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(tracker.time, "sleep", fake_sleep)
    monkeypatch.setattr(tracker, "session", lambda: TimedSession([]))
    monkeypatch.setattr(tracker, "parse_items", lambda html, plat: [{"id": "x"}])
    return times


def test_paypay_requests_are_spaced(monkeypatch):
    times = _clocked(monkeypatch)
    for i in range(4):
        tracker.fetch_one(("paypay", "g", f"q{i}"), False)
    gaps = [b - a for a, b in zip(times, times[1:])]
    assert len(times) == 4
    assert all(g >= tracker.PACE["paypay"] - 1e-9 for g in gaps), gaps


def test_other_sites_are_not_paced(monkeypatch):
    assert "yahoo" not in tracker.PACE and "rakuma" not in tracker.PACE


def test_429_on_one_site_does_not_block_another(monkeypatch):
    s = _use(monkeypatch, [FakeResp(429), FakeResp(200)])
    tracker.fetch_one(("paypay", "g", "q1"), False)
    _, items, status, _, att = tracker.fetch_one(("rakuma", "g", "q1"), False)
    assert status == 200 and att == 1 and items == [{"id": "x"}]
    assert len(s.calls) == 2
