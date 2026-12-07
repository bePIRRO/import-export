"""Se TUTTE le richieste falliscono (es. HTTP 500 su ogni ricerca) i file precedenti non vanno sovrascritti."""
import pytest

from tests.make_report import make_report

OLD_HTML = "<html>vecchio report</html>"
OLD_CSV = "vecchio,csv\n"
OLD_SEEN = '["paypay:z1"]'


def _seed(outdir):
    outdir.mkdir(parents=True, exist_ok=True)
    (outdir / "report.html").write_text(OLD_HTML, encoding="utf-8")
    (outdir / "risultati.csv").write_text(OLD_CSV, encoding="utf-8")


def test_total_failure_keeps_previous_outputs(tmp_path, capsys):
    _seed(tmp_path)
    with pytest.raises(SystemExit) as exc:
        make_report(tmp_path, seen_text=OLD_SEEN, status=500)
    assert exc.value.code == 1
    assert (tmp_path / "report.html").read_text(encoding="utf-8") == OLD_HTML
    assert (tmp_path / "risultati.csv").read_text(encoding="utf-8") == OLD_CSV
    assert (tmp_path / "seen.json").read_text(encoding="utf-8") == OLD_SEEN
    out = capsys.readouterr().out
    assert "500" in out
    assert "non sovrascritti" in out.lower()
    assert "Ricerche fallite" in out
    assert "WORK EMOTION CR" in out


def test_partial_failure_lists_failed_queries(tmp_path, capsys):
    # PayPay risponde 404, Rakuma 200: il report viene scritto, ma la ricerca fallita e' elencata
    make_report(tmp_path, platforms="paypay,rakuma", status=lambda task, page: 404 if task[0] == "paypay" else 200)
    out = capsys.readouterr().out
    assert "Ricerche fallite" in out
    failed = out.split("Ricerche fallite", 1)[1]
    assert "404" in failed and "WORK EMOTION CR" in failed
    assert (tmp_path / "report.html").exists()


def test_success_still_writes_outputs(tmp_path):
    _seed(tmp_path)
    make_report(tmp_path, seen_text=OLD_SEEN)
    assert (tmp_path / "report.html").read_text(encoding="utf-8") != OLD_HTML
    assert (tmp_path / "risultati.csv").read_text(encoding="utf-8-sig") != OLD_CSV
