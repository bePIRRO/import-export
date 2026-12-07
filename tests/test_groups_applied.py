"""Le proposte C1-C9 di docs/superpowers/watchlist-proposals.md sono ora in watchlist.json.

Riesegue gli stessi casi di test_groups.py contro il file reale (nessuna copia modificata in memoria).
C10 (scartare "CR 2P") NON e' applicata.
"""
import tests.test_groups as tg


def _real(monkeypatch):
    monkeypatch.setattr(tg, "_with", lambda **edits: tg._groups())


def test_c1_accessories_in_real_watchlist(monkeypatch):
    _real(monkeypatch)
    tg.test_proposal_c1_accessories_but_not_wheels_with_caps_mentioned()


def test_c9_spam_in_real_watchlist(monkeypatch):
    _real(monkeypatch)
    tg.test_proposal_c9_spam_requires_literal_paren_after_ken()


def test_c3_kiwami_in_real_watchlist(monkeypatch):
    _real(monkeypatch)
    tg.test_proposal_c3_kiwami_variants()


def test_c4_to_c8_in_real_watchlist(monkeypatch):
    _real(monkeypatch)
    tg.test_proposal_c4_c5_c6_c7_c8()


def test_c10_not_applied():
    gs = tg._groups()
    cr = next(g for g in gs if g["name"] == "Work Emotion CR")
    assert not any("2P" in rx.pattern for rx in cr["_ex"])
