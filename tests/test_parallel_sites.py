"""Siti diversi si scansionano in parallelo; su ogni sito, al massimo `--workers` richieste insieme."""
import json
import threading
import time

from tests.make_report import GROUP, make_report


def _run(tmp_path, workers, n_queries):
    group = dict(GROUP, queries=[f"WORK EMOTION CR {i}" for i in range(n_queries)])
    lock = threading.Lock()
    active = {}
    peak_site = {}
    peak_all = [0]

    def slow(task, page):
        site = task[0]
        with lock:
            active[site] = active.get(site, 0) + 1
            peak_site[site] = max(peak_site.get(site, 0), active[site])
            peak_all[0] = max(peak_all[0], sum(active.values()))
        time.sleep(0.05)
        with lock:
            active[site] -= 1
        return 200

    # make_report scrive la sua watchlist a un solo gruppo: la sostituiamo con n_queries ricerche
    import tests.make_report as mr
    saved = mr.GROUP
    mr.GROUP = group
    try:
        make_report(tmp_path, platforms="yahoo,paypay,rakuma", status=slow, workers=workers)
    finally:
        mr.GROUP = saved
    return peak_site, peak_all[0]


def test_sites_run_in_parallel_and_each_site_respects_workers(tmp_path):
    peak_site, peak_all = _run(tmp_path, workers=1, n_queries=4)
    assert peak_all >= 2, "i siti dovrebbero partire insieme, non uno dopo l'altro"
    assert all(v <= 1 for v in peak_site.values()), peak_site


def test_two_workers_apply_per_site(tmp_path):
    peak_site, peak_all = _run(tmp_path, workers=2, n_queries=6)
    assert all(v <= 2 for v in peak_site.values()), peak_site
    assert max(peak_site.values()) == 2
