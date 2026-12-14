# Web app rules

Structure: `src/app/core` (services, config, models, i18n), `src/app/features/{results,favorites,run,watchlist}`; the shell, `testing.ts` and cross-feature specs stay in `src/app`.

Zoneless standalone Angular 22 app styled with Bootstrap and translated with Transloco. All UI text lives in `web/public/i18n/it.json`, never in code: add a key there and use it (`'key' | transloco`); `i18n.spec.ts` fails on missing keys. Tabs: Esegui, Risultati, Preferiti, Watchlist. Favorites (star in the results table, tab Preferiti) are stored in the browser's localStorage only. The app's results table has no "Verif." column; `report.html` and the CSV are unchanged.

Watchlist tab: form to add, edit, duplicate, delete and reorder groups, search box, and a rules tester (a title is run against the draft's `must`/`any`/`exclude` in JavaScript; regexes with Python-only syntax are reported as not verifiable). In local mode the editor saves the whole list through `src/api.py`; in GitHub mode it opens a prefilled issue (see the root `CLAUDE.md`) and then shows a button to reload `watchlist.json`.
