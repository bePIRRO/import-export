# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Personal tool for an Italian resident in Japan who resells used wheels (Work, BBS, Rays/Volk, Enkei, SSR, Advan, Weds...) from Japan to Europe. `src/tracker.py` is a single-file scraper that searches Japanese marketplaces for used-wheel listings and writes `report.html` plus `risultati.csv`. Docs and user-facing strings are in Italian; reply to the user in Italian when they write Italian.

Git repo (branch `v3-live`), no linter. Runtime deps are only `requests` and `beautifulsoup4`; `pytest` and `jsdom` are dev-only.

## Repository layout

Scripts live in `src/` (`pytest.ini` sets `pythonpath = src`; the "Validate watchlist" workflow step sets `PYTHONPATH: src`). `watchlist.json`, `seen.json`, `risultati.csv` and `report.html` stay in the repo root: the scripts resolve their base one level above `src/`, and `src/apply_watchlist_issue.py`, the workflow and the web app address `watchlist.json` by that path.

## Commands

```
pip install requests beautifulsoup4
python src/tracker.py                     # full run (yahoo,paypay,rakuma) -> report.html + risultati.csv
python src/tracker.py --platforms yahoo   # one site; use this while developing
python src/tracker.py --verify            # open each NEW Yahoo auction and re-check the real <h1> title
python src/tracker.py --debug             # dump raw HTML of every response into debug/
python src/tracker.py --workers 4         # parallel requests PER SITE (sites run in parallel)

python -m pytest                          # all Python tests (pip install -r requirements-dev.txt)
python -m pytest tests/test_pure.py::test_name -v   # single test
node tests/js/sort_filter.test.js         # report sort/filter JS test (dev-only: npm install for jsdom)
```

Tests never write the real `report.html`, `risultati.csv` or `seen.json`. For live checks, copy `src/tracker.py` to `<scratch>/src/` plus a tiny `watchlist.json` to `<scratch>/` (the script reads and writes its data files one level above its own folder) and run it there. Never run `python src/tracker.py` in this repo with the real `seen.json` unless the user means a real run.

Platform keys: `yahoo`, `paypay`, `rakuma`, `jmty`. `jmty` is supported but off by default. Mercari and Aucfan are manual links in the report only, never scraped.

### Web app and local API

```
python src/api.py                          # local API on http://127.0.0.1:8765 (standard library only)
python mock/serve_mock.py                  # same API on FAKE data (mock/): no tracker run, no site requests, real files untouched
cd web && npm install && npm start         # Angular dev server on http://localhost:4200
cd web && npx ng test --watch=false        # web tests (Vitest)
MSYS_NO_PATHCONV=1 npx ng build --base-href /import-export/   # production build, as CI does (Git Bash needs the env var)
```

`src/api.py` runs `src/tracker.py` as a subprocess (one run at a time, workers capped at 4), serves `risultati.csv` as JSON, and validates and saves `watchlist.json` (with a `.bak` copy). It binds to 127.0.0.1 only and accepts only the Pages origin `https://bepirro.github.io` and the dev origins; it also checks the Host header. `web/` is a zoneless standalone Angular 22 app; its UI rules are in `web/CLAUDE.md`. The GitHub Pages site is static: it cannot run Python, so it works only while `src/api.py` runs on the user's PC (Chrome, Edge, Firefox; Safari blocks https-to-localhost). `.github/workflows/pages.yml` tests, builds and deploys `web/` on pushes to `main`; Pages must be set to the "GitHub Actions" source and, on the free plan, the repo must be public.

### Hosted run on GitHub Actions

The web app has two modes (selector in the header; the github.io site defaults to GitHub, `ng serve` to the local API). In GitHub mode `.github/workflows/run-tracker.yml` runs `src/tracker.py` on GitHub's servers: twice a day (cron `0 22,10 * * *` = 07:00 and 19:00 Japan time) and on demand (inputs `platforms`, `workers` 1-4; one run at a time). `.github/workflows/probe-sites.yml` is a manual 3-request probe; on 2026-12-07 all three sites answered it with HTTP 200 from GitHub's runners. State lives in the orphan branch `data` (`risultati.csv`, `seen.json`, `results_cache.json`, plus `results.json` and `run.json` from `src/export_results.py`); the run workflow restores it, validates `watchlist.json` with `api.validate_watchlist`, runs the tracker, exports and pushes it back. The repo is public, so these listings are public.

In GitHub mode the app stores no GitHub token. It reads `results.json`/`run.json` from `raw.githubusercontent.com`, the run status and `watchlist.json` from the public GitHub API (unauthenticated, limit 60 calls an hour, so there is no polling: only on connect and on the "Aggiorna stato" button). "Esegui ora" is a plain link to GitHub's own Actions page, where the user is already logged in; there is no GitHub API write from the browser. No GitHub token and no password in the browser: a secret cannot be read by a static site, so do not reintroduce a token box. Watchlist edits in GitHub mode go through an issue: the form opens `https://github.com/<owner>/<repo>/issues/new` prefilled with a title starting `watchlist:` and a ```json block holding ONE operation (`upsert`, `delete` or `reorder`; only the touched group, because URLs are limited to about 8 KB). The user submits it while logged in; `.github/workflows/apply-watchlist.yml` (on `issues: opened`) runs `src/apply_watchlist_issue.py`, which rejects any issue not opened by the repo owner, applies the operation, validates the result with `api.validate_watchlist`, commits `watchlist.json` to `main` and closes the issue with a comment. Each operation carries a hash of the group as the form loaded it (`group_hash` in Python, `groupHash` in `web/src/app/features/watchlist/watchlist-util.ts`; both must stay identical, a test on each side pins the same values), so an edit on stale data is refused. The issue body is read from an env var, never interpolated into a shell command. Groups too big for a link fall back to GitHub's edit page for `watchlist.json`. The workflows use the built-in `GITHUB_TOKEN` through `permissions:`; a repository secret (Settings, Secrets and variables, Actions, New repository secret, read as `${{ secrets.NAME }}`) is only needed if a future workflow requires one. `probe` exists only in local mode.

## Architecture

Pipeline in `main()`:

1. Load `watchlist.json` (list of groups) and `seen.json` (set of `"platform:id"` already reported).
2. Build one task per (group, query, platform) and fetch them with one `ThreadPoolExecutor` per site, so sites run in parallel and each site gets at most `--workers` requests at once (PayPay's 3 s `PACE` then no longer stalls Yahoo and Rakuma; a full run is bounded by PayPay: about 172 queries x 3 s). `fetch_one` uses a per-thread `requests.Session`, random 0.2-0.7s pause, one retry with backoff on non-200.
3. `parse_items` merges two strategies per page: `parse_json_blobs` (embedded JSON such as Next.js data, walked for objects with id + title keys) and `parse_anchors` (links matched by the platform's `id_re`, price found by scanning nearby DOM text). JSON wins for title and price; anchors cover pages without JSON; `parse_raw_ids` is the last-resort fallback.
4. Results are deduped by `(platform, id)` and tagged with `found_by` (the groups whose queries returned them).
5. Group assignment is by **title, not by which search found the item** (`assign_group` picks the satisfied group with the most rules, `_spec`). Items matching no group go to the "Da verificare" bucket unless the default or group excludes or `max_price_jpy` reject them.
6. Writes `seen.json`, `risultati.csv` (UTF-8 with BOM, for Excel), and `report.html` (one `<details>` per group, groups with most new items first, inline JS filter; tables are sortable by clicking headers and the filter keeps working after sorting). Yahoo page 2 is fetched only when page 1 returned 100 items.

Per-platform config lives in the `PLATFORMS` dict (search URL builder, `id_re`/`id_ok` regexes, item URL template). Adding a site means adding an entry there and checking that both parsers can read its real HTML.

### `watchlist.json` group schema

`name`, `queries` (strings sent to the site search), `max_price_jpy`, `must` (all regexes must match the title), `any` (at least one must match), optional `exclude` (extra reject regexes, added to `DEFAULT_EXCLUDE`). All regexes are case-insensitive and run on the NFKC-normalized title (`norm`). A group with neither `must` nor `any` never matches by title.

`results_cache.json` (git-ignored) holds each site's last kept items. A site that is not scanned, or scanned with errors, gets its cached items merged back into the report, so a single-site or partly failed run does not erase the other sites. A clean scan of a site replaces its cache. Discarded items are not cached.

## Rules that are easy to break

- Never invoke the `trader-*` / `day-trader-skill` skills in this project. This is wheel resale, not trading.

- Used only: titles with 新品 or 未使用 are rejected, but 新品同様 and 未使用に近い must stay (the negative lookaheads in `DEFAULT_EXCLUDE`).
- Report columns are fixed: Nuovo | Sito | Cerchio | Titolo | Prezzo ¥ | ≈ € | Verif. ("Da verificare" adds "Trovato cercando"). Cerchio is HTML-only; the CSV keeps its own `gruppo` column. The report shows version v3. Ask before changing columns, design, or group structure.
- Request volume: a full run is about 628 requests in the worst case without retries and without `--verify` (157 queries x 3 platforms, plus 1 Yahoo page 2 per Yahoo query); HTTP errors are not retried (network errors once), a 429 skips that site for the rest of the run, and `--verify` adds up to 150; the script warns above 800. On 2026-12-07, after about 1,300 requests in a few hours, Yahoo search answered HTTP 500 and PayPay HTTP 429: space full scans out and prefer `--workers 2`. Do not raise it, do not shorten the pauses, and do not run repeated full scans while testing (use `--platforms yahoo` and a few queries). Do not work around blocks or CAPTCHAs; if a site is not readable with a simple script, say so and propose removing it.
- `JPY_EUR` is a hard-coded rate near the top of `src/tracker.py`; it is updated by hand.
- Known false positive to guard against: Yahoo auction `s1222537270` is a 14-inch SSR Star Formula and must not land under BBS.

## State of the code

- `src/tracker.py` is v3. Design: `docs/tracker-v3/design_tracker_v3.md`, `docs/tracker-v3/piano_tracker_v3.md`; implementation plan: [docs/superpowers/plans/2026-12-07-tracker-v3.md](docs/superpowers/plans/2026-12-07-tracker-v3.md). `docs/tracker-v3/prompt_claude_code.md` is the original brief (it describes the old flat layout).
- `docs/superpowers/watchlist-proposals.md` documents the watchlist rule changes C1-C9, which are applied in `watchlist.json` (checked by `tests/test_groups_applied.py`). C10 (drop "CR 2P" shop listings) is optional and NOT applied.
- When a site shows 0 items the script dumps one HTML sample to `debug/`; inspect that before changing parsers.
- `docs/calcolatore_landed_cost_cerchi_usati.xlsx` is a separate landed-cost spreadsheet; the script does not read or write it.

## Verified live

- Yahoo: listings come from `__NEXT_DATA__` JSON (`props.pageProps.initialState.search.items.listing.items[]`). `s1=new&o1=d` sorts newest first. `n=100` gives 100 items per page. `b=101` gives a different page 2 (0 overlap). Page 2 fires whenever page 1 returns 100 items (2 of 2 live test queries did).
- Yahoo category filter `auccat` is deliberately NOT sent: Yahoo drops the query on zero hits, which would flood "Da verificare". The `YAHOO_CATEGORY` constant documents this.
- PayPay: SSR Next.js, `__NEXT_DATA__` at `searchState.search.result.items`. Only `z`-prefixed ids are kept (`n`-prefixed shop items are new goods).
- Rakuma: item-box markup, titles from the visible anchor text.

## Making the repo private (prepared, NOT done yet)

The repo is public today. Nothing below is applied until the owner flips it. Code readiness lives in one constant: `REPO_VISIBILITY` in `web/src/app/core/github.config.ts`.

What breaks when the repo becomes private, and what is already handled:

- **GitHub mode of the web app** reads `raw.githubusercontent.com` and `api.github.com` without a token; both answer 404 for a private repo. Set `REPO_VISIBILITY = 'private'`: `ApiService` then ignores a stored `github` mode and refuses `setMode('github')`, so the app uses the local API only (`python src/api.py`). Do not add a token box (see the rule above). Tests: "ApiService with a private repository".
- **GitHub Pages** (free plan) needs a public repo. `pages.yml` skips build and deploy when `github.event.repository.private` is true. Also set `REPO_VISIBILITY = 'private'` so a stale site is not relied on; unpublish the Pages site in Settings, Pages.
- **GitHub Actions** keep working. Private repos on the free plan have a monthly minutes quota (check the current figure in GitHub's billing page): `run-tracker.yml` runs twice a day, so look at the run times after the switch. `apply-watchlist.yml` (watchlist edits through an issue) and the `GITHUB_TOKEN` permissions need no change.
- **Branch `data`** (results, `seen.json`) becomes private with the repo. Anything that read it unauthenticated stops working; the local tracker (`python src/tracker.py`) and `src/api.py` do not depend on it.
- **Client data never goes in this repo or its `data` branch while it is public.** Keep client requests, names and addresses in a private place (private sheet, private repo or an untracked local file). `.gitignore` already covers local result files; add any new client file there before creating it.

Switch checklist (do in order, only when the owner asks): 1) set `REPO_VISIBILITY = 'private'`, run `cd web && npx ng test --watch=false`, commit and push; 2) GitHub, Settings, General, Danger Zone, "Change visibility"; 3) Settings, Pages: unpublish; 4) confirm the next scheduled `run-tracker` run succeeds and note its minutes.
