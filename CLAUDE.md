# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Personal tool for an Italian resident in Japan who resells used wheels (Work, BBS, Rays/Volk, Enkei, SSR, Advan, Weds...) from Japan to Europe. `tracker.py` is a single-file scraper that searches Japanese marketplaces for used-wheel listings and writes `report.html` plus `risultati.csv`. Docs and user-facing strings are in Italian; reply to the user in Italian when they write Italian.

Not a git repo, no tests, no linter configured. Runtime deps are only `requests` and `beautifulsoup4`.

## Commands

```
pip install requests beautifulsoup4
python tracker.py                         # full run (yahoo,paypay,rakuma) -> report.html + risultati.csv
python tracker.py --platforms yahoo       # one site; use this while developing
python tracker.py --verify                # open each NEW Yahoo auction and re-check the real <h1> title
python tracker.py --debug                 # dump raw HTML of every response into debug/
python tracker.py --workers 4             # fewer parallel requests
```

Platform keys: `yahoo`, `paypay`, `rakuma`, `jmty`. `jmty` is supported but off by default. Mercari and Aucfan are manual links in the report only, never scraped.

## Architecture

Pipeline in `main()`:

1. Load `watchlist.json` (list of groups) and `seen.json` (set of `"platform:id"` already reported).
2. Build one task per (group, query, platform) and fetch them in a `ThreadPoolExecutor`. `fetch_one` uses a per-thread `requests.Session`, random 0.2-0.7s pause, one retry with backoff on non-200.
3. `parse_items` merges two strategies per page: `parse_json_blobs` (embedded JSON such as Next.js data, walked for objects with id + title keys) and `parse_anchors` (links matched by the platform's `id_re`, price found by scanning nearby DOM text). JSON wins for title and price; anchors cover pages without JSON; `parse_raw_ids` is the last-resort fallback.
4. Results are deduped by `(platform, id)` and tagged with `found_by` (the groups whose queries returned them).
5. Group assignment is by **title, not by which search found the item** (`assign_group` picks the satisfied group with the most rules, `_spec`). Items matching no group go to the "Da verificare" bucket unless the default or group excludes or `max_price_jpy` reject them.
6. Writes `seen.json`, `risultati.csv` (UTF-8 with BOM, for Excel), and `report.html` (one `<details>` per group, groups with most new items first, inline JS filter).

Per-platform config lives in the `PLATFORMS` dict (search URL builder, `id_re`/`id_ok` regexes, item URL template). Adding a site means adding an entry there and checking that both parsers can read its real HTML.

### `watchlist.json` group schema

`name`, `queries` (strings sent to the site search), `max_price_jpy`, `must` (all regexes must match the title), `any` (at least one must match), optional `exclude` (extra reject regexes, added to `DEFAULT_EXCLUDE`). All regexes are case-insensitive and run on the NFKC-normalized title (`norm`). A group with neither `must` nor `any` never matches by title.

## Rules that are easy to break

- Never invoke the `trader-*` / `day-trader-skill` skills in this project. This is wheel resale, not trading.

- Used only: titles with 新品 or 未使用 are rejected, but 新品同様 and 未使用に近い must stay (the negative lookaheads in `DEFAULT_EXCLUDE`).
- Report columns are fixed: Nuovo | Sito | Titolo | Prezzo ¥ | ≈ € | Verif. ("Da verificare" adds "Trovato cercando"). Ask before changing columns, design, or group structure.
- Request volume: a full run is already about 650 requests. Do not raise it, do not shorten the pauses, and do not run repeated full scans while testing (use `--platforms yahoo` and a few queries). Do not work around blocks or CAPTCHAs; if a site is not readable with a simple script, say so and propose removing it.
- `JPY_EUR` is a hard-coded rate near the top of `tracker.py`; it is updated by hand.
- Known false positive to guard against: Yahoo auction `s1222537270` is a 14-inch SSR Star Formula and must not land under BBS.

## State of the code

- `tracker.py` identifies itself as v2. `prompt_claude_code.md` is a task brief for a v3 that was written offline and never run against live sites; it refers to `design_tracker_v3.md`, `piano_tracker_v3.md`, `probe_category()`, pagination and a "Cerchio" column, none of which exist in this folder or in the current script. Treat that file as a backlog, not as a description of the code.
- Earlier versions returned 0 results on every search, so parser correctness against real HTML is the main risk. When a site shows 0 items the script dumps one HTML sample to `debug/`; inspect that before changing parsers.
- `calcolatore_landed_cost_cerchi_usati.xlsx` is a separate landed-cost spreadsheet; the script does not read or write it.
- `files.zip` may hold older copies of these files; check before assuming it is stale.
