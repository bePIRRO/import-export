"""Applicazione delle operazioni sulla watchlist che arrivano da una issue GitHub."""
import json

import pytest

import apply_watchlist_issue as aw

A = {"name": "A", "queries": ["a"], "any": ["a"]}
B = {"name": "B", "queries": ["b"], "must": ["b"], "max_price_jpy": 5000}


def groups():
    return [dict(A), dict(B)]


def issue_body(op):
    return "Testo libero\n\n```json\n" + json.dumps(op, ensure_ascii=False) + "\n```\n"


def test_group_hash_is_stable_and_order_independent():
    assert aw.group_hash({"b": 1, "a": 2}) == aw.group_hash({"a": 2, "b": 1})
    assert aw.group_hash(A) != aw.group_hash(B)
    assert len(aw.group_hash(A)) == 8


def test_group_hash_known_values():
    # Gli stessi valori sono nel test dell'app (watchlist-util.spec.ts): se i due calcoli divergono, il controllo conflitti si rompe.
    assert aw.group_hash({"name": "A", "queries": ["a"]}) == "5cf137f6"
    assert aw.group_hash({"name": "ボルク", "queries": ["x"]}) == "e66e4679"


def test_parse_issue_body_reads_the_json_block():
    op = {"op": "delete", "name": "A", "base": "00000000"}
    assert aw.parse_issue_body(issue_body(op)) == op


@pytest.mark.parametrize("body", ["", "niente json", "```json\n{rotto\n```", "```json\n[1]\n```"])
def test_parse_issue_body_rejects_bad_input(body):
    with pytest.raises(aw.OpError):
        aw.parse_issue_body(body)


def test_upsert_adds_new_group_at_the_end():
    new = {"name": "C", "queries": ["c"], "any": ["c"]}
    out = aw.apply_op(groups(), {"op": "upsert", "name": None, "base": None, "group": new})
    assert [g["name"] for g in out] == ["A", "B", "C"]


def test_upsert_add_rejects_existing_name():
    with pytest.raises(aw.OpError, match="esiste"):
        aw.apply_op(groups(), {"op": "upsert", "name": None, "base": None, "group": dict(A)})


def test_upsert_updates_in_place_and_keeps_position():
    new = {"name": "A2", "queries": ["a2"], "any": ["a2"]}
    op = {"op": "upsert", "name": "A", "base": aw.group_hash(A), "group": new}
    out = aw.apply_op(groups(), op)
    assert [g["name"] for g in out] == ["A2", "B"]


def test_upsert_conflict_when_group_changed():
    op = {"op": "upsert", "name": "A", "base": "deadbeef", "group": dict(A)}
    with pytest.raises(aw.OpError, match="modificato"):
        aw.apply_op(groups(), op)


def test_upsert_unknown_group():
    op = {"op": "upsert", "name": "Z", "base": "00000000", "group": dict(A)}
    with pytest.raises(aw.OpError, match="non esiste"):
        aw.apply_op(groups(), op)


def test_upsert_rename_onto_other_group_is_rejected():
    clash = {"name": "B", "queries": ["a"], "any": ["a"]}
    op = {"op": "upsert", "name": "A", "base": aw.group_hash(A), "group": clash}
    with pytest.raises(aw.OpError, match="esiste"):
        aw.apply_op(groups(), op)


def test_delete_removes_group():
    out = aw.apply_op(groups(), {"op": "delete", "name": "A", "base": aw.group_hash(A)})
    assert [g["name"] for g in out] == ["B"]


def test_delete_conflict():
    with pytest.raises(aw.OpError, match="modificato"):
        aw.apply_op(groups(), {"op": "delete", "name": "A", "base": "deadbeef"})


def test_delete_last_group_is_rejected_by_validation():
    one = [dict(A)]
    out = aw.apply_op(one, {"op": "delete", "name": "A", "base": aw.group_hash(A)})
    assert aw.check(out) is not None


def test_reorder():
    out = aw.apply_op(groups(), {"op": "reorder", "names": ["B", "A"]})
    assert [g["name"] for g in out] == ["B", "A"]


@pytest.mark.parametrize("names", [["A"], ["A", "A"], ["A", "B", "C"], ["A", "Z"], [1, 2], None])
def test_reorder_needs_exactly_the_current_names(names):
    with pytest.raises(aw.OpError):
        aw.apply_op(groups(), {"op": "reorder", "names": names})


def test_unknown_op():
    with pytest.raises(aw.OpError, match="operazione"):
        aw.apply_op(groups(), {"op": "boom"})


def test_check_catches_invalid_regex():
    bad = [{"name": "X", "queries": ["x"], "any": ["("]}]
    assert aw.check(bad)


def run_main(tmp_path, monkeypatch, op, author="bePIRRO", owner="bePIRRO"):
    wl = tmp_path / "watchlist.json"
    wl.write_text(json.dumps(groups()), encoding="utf-8")
    summary = tmp_path / "summary.md"
    monkeypatch.setenv("ISSUE_BODY", issue_body(op))
    monkeypatch.setenv("ISSUE_AUTHOR", author)
    monkeypatch.setenv("REPO_OWNER", owner)
    code = aw.main(["--watchlist", str(wl), "--summary", str(summary)])
    return code, wl, summary


def test_main_applies_and_writes_file(tmp_path, monkeypatch):
    new = {"name": "C", "queries": ["c"], "any": ["c"]}
    code, wl, summary = run_main(tmp_path, monkeypatch, {"op": "upsert", "name": None, "base": None, "group": new})
    assert code == 0
    assert [g["name"] for g in json.loads(wl.read_text(encoding="utf-8"))] == ["A", "B", "C"]
    assert "C" in summary.read_text(encoding="utf-8")


def test_main_rejects_other_author_and_leaves_file(tmp_path, monkeypatch):
    code, wl, summary = run_main(tmp_path, monkeypatch, {"op": "reorder", "names": ["B", "A"]}, author="intruso")
    assert code == 1
    assert [g["name"] for g in json.loads(wl.read_text(encoding="utf-8"))] == ["A", "B"]
    assert summary.read_text(encoding="utf-8")


def test_main_rejects_invalid_result_and_leaves_file(tmp_path, monkeypatch):
    bad = {"name": "C", "queries": ["c"], "any": ["("]}
    code, wl, summary = run_main(tmp_path, monkeypatch, {"op": "upsert", "name": None, "base": None, "group": bad})
    assert code == 1
    assert len(json.loads(wl.read_text(encoding="utf-8"))) == 2
    assert "regex" in summary.read_text(encoding="utf-8")


def test_main_malformed_fields_are_rejected_not_crashed(tmp_path, monkeypatch):
    code, wl, summary = run_main(tmp_path, monkeypatch, {"op": "upsert", "name": None, "base": None, "group": {"name": ["x"]}})
    assert code == 1
    assert summary.read_text(encoding="utf-8").startswith("Rifiutata")
    assert len(json.loads(wl.read_text(encoding="utf-8"))) == 2
