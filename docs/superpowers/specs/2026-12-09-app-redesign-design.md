# Web app redesign: Bootstrap look, favorites, translations, hosted watchlist editing

Date: 2026-12-09. Status: draft, waiting for approval.

This partly supersedes [2026-12-08-remove-github-token-design.md](2026-12-08-remove-github-token-design.md): that design made hosted mode read-only. This one lets the hosted site save the watchlist through a small backend, without any token in the browser.

## Intent

The owner resells used wheels from Japan and uses the Angular app in `web/` to run the tracker, read results and manage the watchlist. They want the app to look modern, like current consumer apps, to be able to save listings they like, to have no text hard-coded in the code, and to edit the watchlist from the hosted GitHub Pages site as well as locally.

## Goals

1. Restyle the whole app with Bootstrap 5 (already installed), replacing most of `styles.css`. Clean cards, a top navbar, responsive layout, readable tables, light and dark theme following the system.
2. Favorites: a star button on every result row. Favorites are only a saved list. A new "Preferiti" tab shows them.
3. Remove the "Verif." column from the app's results table.
4. Every user-visible string comes from Transloco (`@jsverse/transloco`), with one file `public/i18n/it.json`. No Italian text in templates or code. Adding a language later means adding a file.
5. The watchlist can be saved from the app in both modes: local (`api.py`) and hosted (GitHub).

## Non-goals and anti-goals

- No change to `tracker.py`, `report.html`, `risultati.csv` columns, or the group structure. `CLAUDE.md` fixes the report columns, and "Verif." there stays. Only the web app drops it.
- No GitHub token stored in the browser. The old token box must not come back.
- No sync of favorites across devices, no accounts.
- No second language now. The setup must allow one.
- Reading stays backend-free: results and status still come from `raw.githubusercontent.com` and the public GitHub API.

## Approaches considered (hosted watchlist save)

1. No backend: the editor produces JSON to copy, plus a link to GitHub's edit page. Free and simple, but the save is not in the app. Rejected: the owner asked for in-app editing.
2. Personal token kept in the browser. Works with no backend, but a long-lived credential sits in browser storage. Rejected: it was removed on purpose.
3. A small serverless backend holding the token as its own secret. Chosen. A GitHub repository secret cannot be used, because a static page cannot read it. GitHub's device login flow also cannot be called from a browser (CORS), so it would need a backend as well.

The owner asked whether a GitHub secret could work, or whether a backend is better, and said to proceed if the backend is the best option. This is the assistant's call, stated here so it can be rejected.

## Design

### Watchlist save backend (Cloudflare Worker, in `worker/` in this repo)

- One endpoint, `PUT /watchlist`, body is the full list of groups as JSON.
- Auth: header `Authorization: Bearer <password>`, compared in constant time with a Worker secret `APP_PASSWORD`. Wrong or missing password gives 401.
- CORS: allow only `https://bepirro.github.io` and `http://localhost:4200`.
- The Worker checks the JSON shape (list of groups, `name` and `queries` required, field types, size limit). It does not compile regexes: the real regex check stays in the run workflow, which already runs `api.validate_watchlist` and stops on bad rules.
- It then commits `watchlist.json` to `main` through the GitHub Contents API, using a fine-grained token stored as Worker secret `GITHUB_TOKEN`, limited to this repository with Contents read/write. Git history is the backup.
- Reading the watchlist stays as it is today (GitHub API, no backend).
- Setup the owner must do by hand: create the Cloudflare account and deploy the Worker (`wrangler deploy`), create the fine-grained token, set both Worker secrets, put the Worker URL in `web/src/app/github.config.ts`. The assistant writes the Worker, its tests and exact steps, but cannot do these.
- To check during build: a commit to `main` may trigger `pages.yml` (tests, build, deploy). If so, add a paths filter so a watchlist save does not redeploy the site.

### App behavior for the watchlist

- Local mode: unchanged (`api.py` saves).
- Hosted mode: the editor becomes editable. On first save the app asks for the password and keeps it in localStorage, with a "forget password" action. A wrong password shows a clear error. If no Worker URL is configured, the editor stays read-only with the old edit link.
- Both modes share one editor component. Its save step goes through the existing API service, with a hosted implementation that calls the Worker.

### Favorites

- Stored in browser localStorage, key `favorites`, a map from `platform:id` to a full snapshot of the row (site, group, title, prices, url, date saved). A snapshot is needed because listings disappear from the results when they sell or drop out of the latest run.
- Star toggle on each results row. The "Preferiti" tab lists them with the same table style, sorted by date saved, with remove and open-link actions, plus a text filter. If a favorite is no longer in the latest results, show a small marker (a translated string).
- Limits, shown on the tab: per browser, lost if browser data is cleared.

### Translations

- `provideTransloco` with `it` as default and only language; JSON loaded from `public/i18n/it.json`, nested keys by area (`nav`, `run`, `results`, `watchlist`, `favorites`, `errors`, `common`).
- Templates use the `transloco` pipe or directive. Code that builds messages (errors from services, `window.confirm`) uses `TranslocoService` with params, for example `watchlist.saved` with `{name}`.
- Group names, site names and listing titles are data, not UI text, and stay as they are.

### Look

- Bootstrap CSS added in `angular.json` styles; Bootstrap JS not needed (Angular handles tabs and toggles). Navbar with the app title and the mode selector, a connection status badge, tabs as nav pills (Esegui, Risultati, Preferiti, Watchlist), cards with soft shadows and rounded corners, a sticky filter bar on results, hoverable tables, "NUOVO" as a badge, `data-bs-theme` following `prefers-color-scheme`. Small custom CSS only for what Bootstrap lacks.

## Left to the builder

Icon choice (Bootstrap Icons or inline SVG), spacing and colors within the above, the Worker's size limit, error-message key names, how the password prompt looks.

## Testing

Existing Vitest tests are updated for the new markup and keys. New tests: favorites util (add, remove, snapshot, persistence), hosted watchlist save (success, 401, network error), a check that every translation key used exists in `it.json`, and the Worker handler (auth, CORS, validation, GitHub call mocked).
