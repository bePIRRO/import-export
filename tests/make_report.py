"""Genera report.html/risultati.csv/seen.json in una cartella temporanea (mai quelli veri), senza rete."""
import json
import sys
from pathlib import Path

import tracker

GROUP = {"name": "Work Emotion CR", "queries": ["WORK EMOTION CR"], "max_price_jpy": 250000,
         "must": ["WORKEMO"]}

DEFAULT_ITEMS = [
    {"id": "a1", "title": "WORKEMO alpha", "price_jpy": 30000, "url": "https://example.com/a1"},
    {"id": "a2", "title": "WORKEMO beta", "price_jpy": 9000, "url": "https://example.com/a2"},
    {"id": "a3", "title": "WORKEMO gamma senza prezzo", "price_jpy": None, "url": "https://example.com/a3"},
    {"id": "a4", "title": "WORKEMO delta", "price_jpy": 120000, "url": "https://example.com/a4"},
    {"id": "u1", "title": "", "price_jpy": None, "url": "https://example.com/u1"},
    {"id": "u2", "title": "Cerchi ' < & \" strani", "price_jpy": 5000, "url": "https://example.com/u2?a=1&b=2"},
]


def make_report(outdir, items=None, seen_text=None, monkeypatch=None, platforms="paypay", pages=None, attempts=None,
                status=200, workers=1):
    """Esegue tracker.main() con percorsi e rete finti. Ritorna (output_dir, calls).

    pages: {numero_pagina: lista_oggetti} per simulare piu' pagine (default: `items` su ogni pagina).
    attempts: {numero_pagina: tentativi} da riportare per quella pagina (default 1)."""
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    (outdir / "watchlist.json").write_text(json.dumps([GROUP]), encoding="utf-8")
    if seen_text is not None:
        (outdir / "seen.json").write_text(seen_text, encoding="utf-8")
    items = [dict(i) for i in (DEFAULT_ITEMS if items is None else items)]
    calls = []

    def fake_fetch(task, debug, page=1):
        calls.append((task, page))
        its = pages.get(page, []) if pages is not None else items
        st = status(task, page) if callable(status) else status
        if st != 200:
            return task, [], st, 0, (attempts or {}).get(page, 1)
        return task, [dict(i) for i in its], 200, 100, (attempts or {}).get(page, 1)

    saved = {k: getattr(tracker, k) for k in ("WATCHLIST", "SEEN", "OUT_CSV", "OUT_HTML", "CACHE", "DEBUG_DIR",
                                              "fetch_one")}
    saved_argv = sys.argv
    try:
        tracker.WATCHLIST = outdir / "watchlist.json"
        tracker.SEEN = outdir / "seen.json"
        tracker.OUT_CSV = outdir / "risultati.csv"
        tracker.OUT_HTML = outdir / "report.html"
        tracker.CACHE = outdir / "results_cache.json"
        tracker.DEBUG_DIR = outdir / "debug"
        tracker.fetch_one = fake_fetch
        sys.argv = ["tracker.py", "--platforms", platforms, "--workers", str(workers)]
        tracker.main()
    finally:
        sys.argv = saved_argv
        for k, v in saved.items():
            setattr(tracker, k, v)
    return outdir, calls


if __name__ == "__main__":
    out = make_report(sys.argv[1])[0]
    print(out / "report.html")
