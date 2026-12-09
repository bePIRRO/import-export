# Web App Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the Angular app with Bootstrap, add favorites, drop the "Verif." column, move every UI string into Transloco, and let the hosted site save `watchlist.json` through a small Cloudflare Worker.

**Architecture:** The app keeps its signals-and-standalone-components structure. Text comes from `public/i18n/it.json` through Transloco. Favorites are a pure util plus a signal service backed by localStorage. Hosted watchlist saving goes browser -> Worker (password) -> GitHub Contents API (token held only by the Worker).

**Tech Stack:** Angular 22 (zoneless, standalone), Bootstrap 5.3 CSS only, `@jsverse/transloco` 8, Vitest via `ng test`; Cloudflare Worker (TypeScript, Vitest, wrangler).

**Spec:** [docs/superpowers/specs/2026-12-09-app-redesign-design.md](../specs/2026-12-09-app-redesign-design.md)

## Global Constraints

- `tracker.py`, `report.html`, `risultati.csv` columns and the group structure do not change. Only the web app drops "Verif.".
- No GitHub token in the browser, no token field. The browser stores only the Worker password (localStorage key `trackerWatchlistPassword`).
- Bootstrap 5 CSS only (no Bootstrap JS). Theme follows `prefers-color-scheme` through `data-bs-theme`.
- Tabs, in order: Esegui, Risultati, Preferiti, Watchlist. Tab keys: `run`, `results`, `favorites`, `watchlist`.
- Favorites: localStorage key `favorites`, a map from `"<sito>:<url>"` to a snapshot (see Task 5). Per browser, no sync.
- Translations: one language `it`, file `web/public/i18n/it.json`, nested keys by area (`nav`, `run`, `results`, `favorites`, `watchlist`, `errors`, `common`). No Italian UI text left in `web/src/app/**/*.ts` outside `*.spec.ts`. Group names, site names, listing titles are data and are not translated.
- Worker: `PUT /watchlist`, `Authorization: Bearer <password>`, CORS only `https://bepirro.github.io` and `http://localhost:4200`, secrets `APP_PASSWORD` and `GITHUB_TOKEN`, commits `watchlist.json` to `main`.
- `.github/workflows/pages.yml` already filters on `web/**`, so a `watchlist.json` commit does not redeploy the site. Leave that filter as is, and do not put the Worker under `web/`.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Never run `python tracker.py`. Web checks are `cd web && npx ng test --watch=false` and `npx ng build`.

## Review Focus

1. Wrong Worker password: the Worker answers 401, the app shows the bad-password message, clears the stored password, and keeps the draft (Tasks 6, 7, 8).
2. Corrupt or unavailable localStorage for favorites (invalid JSON, quota, disabled storage): the app still works with an empty favorites list (Task 5).
3. A favorite whose listing is no longer in the latest results still shows, with a "gone" marker (Task 5).
4. Rows with `prezzo_jpy` or `eur` null display empty cells and sort last, also in the Preferiti table (Tasks 4, 5).
5. Worker body that is not JSON, is too large, has duplicate group names, or whose GitHub write hits a stale `sha` (409): clear status code and no commit (Task 8).
6. A translation key used in code or a template but missing from `it.json` fails a test instead of showing a raw key in the UI (Task 1).

---

### Task 1: Transloco setup, test helper, key-coverage test

**Files:**
- Create: `web/public/i18n/it.json`, `web/src/app/i18n.ts`, `web/src/app/i18n.spec.ts`, `web/src/app/testing.ts`
- Modify: `web/src/app/app.config.ts`, `web/tsconfig.json` (add `"resolveJsonModule": true`)

**Interfaces:**
- Produces: `provideI18n(): EnvironmentProviders` in `i18n.ts` (runtime, HTTP loader from `i18n/{lang}.json`, relative so the Pages base href works); `provideTestI18n(): EnvironmentProviders` in `testing.ts` (loads `public/i18n/it.json` through a static import, no HTTP); `appConfig` includes `provideI18n()`. Every later task adds its keys to `it.json` and uses `provideTestI18n()` in its specs.

- [ ] **Step 1: Write the failing test** in `i18n.spec.ts`. Test `every translation key used in source exists in it.json`: read all non-spec `web/src/app/**/*.ts` with `fs`, collect keys matching `'([a-z][A-Za-z]*(\.[A-Za-z0-9_]+)+)'\s*\|\s*transloco`, `\bt\('…'`, `translate\('…'`, `instant\('…'` and `\.get\('…'`, then assert each resolves in the parsed `it.json`. Second test `it.json has no empty values`.
- [ ] **Step 2: Run** `cd web && npx ng test --watch=false`. Expected: FAIL (no `it.json`).
- [ ] **Step 3:** Create `it.json` with the single key `common.appTitle` = "Tracker cerchi usati". Implement `provideI18n` with `provideTransloco({ config: { availableLangs: ['it'], defaultLang: 'it', reRenderOnLangChange: true, prodMode: !isDevMode() }, loader })` and an `@Injectable` loader that `HttpClient`-gets `` `i18n/${lang}.json` ``. Implement `provideTestI18n` with `provideTransloco` and a loader returning the imported JSON. Verify the real v8 API names against the installed package before coding.
- [ ] **Step 4: Run** the test command. Expected: PASS, existing tests still pass.
- [ ] **Step 5: Commit** `feat(web): transloco setup with test helper and key coverage test`.

### Task 2: Bootstrap wiring and app shell

**Files:**
- Modify: `web/angular.json` (styles: add `node_modules/bootstrap/dist/css/bootstrap.min.css` before `src/styles.css`), `web/src/styles.css` (cut to small custom rules), `web/src/app/app.ts`, `web/public/i18n/it.json`, `web/src/app/screens.spec.ts`, `web/src/app/hosted.spec.ts` (shell assertions)

**Interfaces:**
- Consumes: `provideTestI18n` (Task 1).
- Produces: `type Tab = 'run' | 'results' | 'favorites' | 'watchlist'`. This task renders three tabs; Task 5 adds the `favorites` tab and its `<app-favorites />` case. Keys `nav.run`, `nav.results`, `nav.favorites`, `nav.watchlist`, `shell.*` (mode names, connect, connection status texts, hosted hint, unreachable-API help, retry).

- [ ] **Step 1: Write the failing test** in `screens.spec.ts`: `shell shows translated tab labels` (nav text "Esegui", "Risultati", "Watchlist"). Switch the existing shell tests to `provideTestI18n()`.
- [ ] **Step 2: Run** tests. Expected: FAIL.
- [ ] **Step 3:** Rewrite the `app.ts` template with Bootstrap: `navbar` with title, `form-select` for mode, `form-control` for API url, status `badge` (`text-bg-success|danger|secondary`), `nav nav-pills` tabs, unreachable-API help in a `card`. All text through the `transloco` pipe; `statusText()` becomes keys. Set `document.documentElement.dataset['bsTheme']` from `matchMedia('(prefers-color-scheme: dark)')` in the `App` constructor, listening for changes. Behavior of `setMode`, `connect`, `retry` unchanged.
- [ ] **Step 4: Run** tests and `npx ng build`. Expected: PASS and a clean build.
- [ ] **Step 5: Commit** `feat(web): bootstrap shell with translated navigation`.

### Task 3: Run panel translated and restyled

**Files:**
- Modify: `web/src/app/run-panel.ts`, `web/public/i18n/it.json`, `web/src/app/hosted.spec.ts`, `web/src/app/screens.spec.ts`

**Interfaces:**
- Consumes: Task 1 helper. Produces keys `run.*` including `run.state.idle|running|done|failed|stopped`, `run.probe.running`, `run.probe.ok` (`{items}`), `run.probe.problem` (`{status}`).

- [ ] **Step 1: Write the failing tests:** `run panel shows the translated state label` (state `done` renders "finito"); `run panel probe result is translated` (asserts "OK (HTTP 200, 5 oggetti)").
- [ ] **Step 2: Run** tests. Expected: FAIL.
- [ ] **Step 3:** Replace every literal in the template and in `label()` and `probe()` with keys; inject `TranslocoService` for strings built in code (`translate` with params). Restyle with `card`, `btn btn-primary`, `form-check`, `progress`, and the log `<pre>` in a `bg-body-tertiary` block.
- [ ] **Step 4: Run** tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): translate and restyle run panel`.

### Task 4: Results table translated, restyled, "Verif." removed

**Files:**
- Modify: `web/src/app/results-table.ts`, `web/src/app/models.ts` (`verifica?: string`), `web/public/i18n/it.json`, `web/src/app/screens.spec.ts`

**Interfaces:**
- Produces: columns Nuovo | Sito | Cerchio | Titolo | Prezzo ¥ | ≈ € (plus "Trovato cercando" in the `verificare` view) and a narrow last column reserved for the star button (wired in Task 5). Keys `results.*`, `results.view.coerenti|verificare|tutti`, `results.count` (`{count}`, `{newCount}`), `results.updated` (`{when}`), `results.pageOf` (`{page}`, `{pages}`), `results.newBadge`.

- [ ] **Step 1: Write the failing tests:** `results table has no Verif. column` (header texts are exactly the six names, no "Verif."); `empty row text is translated`; `null price renders an empty cell` (row with `prezzo_jpy: null`).
- [ ] **Step 2: Run** tests. Expected: FAIL.
- [ ] **Step 3:** Delete the `Verif.` `<th>`, the `tick()` method and its cell; fix the empty-row `colspan`. Translate all strings; NUOVO becomes `<span class="badge text-bg-success">` with `results.newBadge`. Use `table table-hover align-middle` inside `table-responsive`, a sticky filter card, `form-select`/`form-control`, `pagination`. Sort and filter logic untouched.
- [ ] **Step 4: Run** tests. Expected: PASS (fix older assertions that referenced `Verif.`).
- [ ] **Step 5: Commit** `feat(web): translate and restyle results, remove Verif. column`.

### Task 5: Favorites (util, service, star, Preferiti tab)

**Files:**
- Create: `web/src/app/favorites-util.ts`, `web/src/app/favorites-util.spec.ts`, `web/src/app/favorites.service.ts`, `web/src/app/favorites.ts`
- Modify: `web/src/app/results-table.ts`, `web/src/app/app.ts` (fourth tab), `web/public/i18n/it.json`, `web/src/app/screens.spec.ts`

**Interfaces:**
- Produces in `favorites-util.ts`:
  - `interface Favorite { key: string; saved: string; sito: string; gruppo: string; titolo: string; prezzo_jpy: number | null; eur: number | null; url: string }` (`saved` is an ISO date).
  - `favKey(r: Pick<Row, 'sito' | 'url'>): string` returns `` `${r.sito}:${r.url}` ``.
  - `toFavorite(r: Row, now: Date): Favorite`.
  - `parseFavorites(raw: string | null): Record<string, Favorite>` returns `{}` for null, invalid JSON, a non-object, and drops entries missing `key` or `url`.
- Produces `FavoritesService` (`providedIn: 'root'`): `readonly items: Signal<Favorite[]>` (newest saved first), `has(key: string): boolean` (reads a signal), `toggle(r: Row): void`, `remove(key: string): void`. Persists to localStorage `favorites` on every change; storage errors are swallowed and the list stays in memory.
- Produces `Favorites` component (`app-favorites`): table Sito | Cerchio | Titolo | Prezzo ¥ | ≈ € | Salvato | actions (open link, remove), a text filter, the note that favorites are per browser, and a "no longer in results" badge when the key is not among the rows of the latest `api.results()` (loaded when connected). Keys `favorites.*`, `results.favorite.add|remove`.

- [ ] **Step 1: Write the failing tests.** `favorites-util.spec.ts`: `favKey joins site and url`; `toFavorite copies fields and stamps the date`; `parseFavorites returns {} for null`; `parseFavorites returns {} for invalid JSON`; `parseFavorites drops entries without url`; `parseFavorites keeps a null price`. `screens.spec.ts`: `star click adds a favorite and the Preferiti tab lists it`; `clicking the star again removes it`; `favorite missing from latest results shows the gone badge`; `service works when localStorage throws`.
- [ ] **Step 2: Run** tests. Expected: FAIL.
- [ ] **Step 3:** Implement util, service (a signal holding the record; `items` computed and sorted by `saved` descending), component, the star column (`button.btn.btn-link`, filled or empty star as inline SVG, `aria-pressed`, `aria-label` from keys), and the fourth tab. Price sorting in the Preferiti table reuses `sortRows` (nulls last).
- [ ] **Step 4: Run** tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): favorites with local storage and Preferiti tab`.

### Task 6: Hosted watchlist save (app side)

**Files:**
- Modify: `web/src/app/github.config.ts` (add `export const WORKER_URL = '';` with a comment that the owner fills it after deploying the Worker), `web/src/app/github.service.ts`, `web/src/app/api.service.ts`, `web/src/app/github-util.ts`, `web/src/app/api.service.spec.ts`, `web/src/app/github.service.spec.ts`, `web/public/i18n/it.json`

**Interfaces:**
- Produces: `WORKER_URL_TOKEN: InjectionToken<string>` (default `WORKER_URL`) so specs can override it. `GithubService.saveWatchlist(groups: Group[], password: string): Promise<void>` (`PUT ${url}/watchlist`, header `Authorization: Bearer <password>`, JSON body; on failure throws `WorkerError { status: number; message?: string }`, status 0 for network errors). `ApiService.watchlistEditable: Signal<boolean>` (local mode true; github mode true only when the worker URL is non-empty). `ApiService.watchlistPassword: WritableSignal<string>` persisted in localStorage `trackerWatchlistPassword`; `ApiService.forgetPassword(): void`. `ApiService.putWatchlist(groups)` in github mode calls `saveWatchlist` with the stored password and, on a 401, clears the password before rethrowing. `readOnly` still governs the run panel only.
- `ApiService` injects `TranslocoService`; `errorMessage` and `setBaseUrl` return translated text. Keys `errors.apiUnreachable`, `errors.githubRateLimit`, `errors.github` (`{message}`), `errors.githubUnreachable`, `errors.http` (`{status}`), `errors.badPassword`, `errors.passwordRequired`, `errors.workerUnreachable`, `errors.conflict`, `errors.localUrl`. `errorMessage` maps a `WorkerError` 401 to `errors.badPassword`, 409 to `errors.conflict`, status 0 to `errors.workerUnreachable`, other statuses to the server's `error` text or `errors.http`.

- [ ] **Step 1: Write the failing tests:** `saveWatchlist sends bearer password and JSON body` (method, URL, header, body); `putWatchlist in github mode calls the worker with the stored password`; `putWatchlist without a stored password rejects with errors.passwordRequired and makes no request`; `watchlistEditable is false in github mode without a worker url`; `401 from the worker clears the stored password and errorMessage is the bad-password text`; `network error from the worker maps to errors.workerUnreachable`; `409 from the worker maps to errors.conflict`.
- [ ] **Step 2: Run** tests. Expected: FAIL.
- [ ] **Step 3:** Implement as specified. Move all Italian strings in `api.service.ts` and `github-util.ts` into keys; where `github-util.ts` builds user-visible text, return data or keys and translate in the component.
- [ ] **Step 4: Run** tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): hosted watchlist save through the worker, translated errors`.

### Task 7: Watchlist editor translated, restyled, editable when allowed

**Files:**
- Modify: `web/src/app/watchlist-editor.ts`, `web/src/app/watchlist-util.ts`, `web/src/app/watchlist-util.spec.ts`, `web/public/i18n/it.json`, `web/src/app/screens.spec.ts`, `web/src/app/hosted.spec.ts`

**Interfaces:**
- Consumes: `ApiService.watchlistEditable`, `watchlistPassword`, `forgetPassword` (Task 6).
- Produces: `validateDraft(d: Draft, otherNames: string[]): string | null` now returns a key (`watchlist.error.nameRequired|nameDuplicate|queryRequired|priceInvalid|ruleRequired`), translated by the component. Keys `watchlist.*` including `watchlist.saved` (`{name}`), `watchlist.deleted` (`{name}`), `watchlist.confirmDelete` (`{name}`), `watchlist.password.label|placeholder|forget`, `watchlist.hostedHint`, `watchlist.localHint`, `watchlist.readOnlyHint`.

- [ ] **Step 1: Write the failing tests:** update `watchlist-util.spec.ts` to expect keys; `editor in github mode with a worker is editable and shows the password field`; `save without a password shows the password-required error and sends nothing`; `save with a 401 shows the bad-password text, clears the password and keeps the draft`; `editor in github mode without a worker stays read-only with the GitHub edit link`.
- [ ] **Step 2: Run** tests. Expected: FAIL.
- [ ] **Step 3:** Replace `api.readOnly()` with `!api.watchlistEditable()` in the editor. In hosted mode show a password `form-control` (type password) bound to `api.watchlistPassword`, plus a "forget password" button. Translate every string, including the `window.confirm` text. Bootstrap markup: `list-group` for groups, `form-label`/`form-control` for fields, `btn-primary`, `btn-outline-danger`.
- [ ] **Step 4: Run** tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): editable hosted watchlist, translated and restyled editor`.

### Task 8: Cloudflare Worker

**Files:**
- Create: `worker/package.json`, `worker/tsconfig.json`, `worker/wrangler.toml`, `worker/.gitignore`, `worker/src/index.ts`, `worker/src/handler.ts`, `worker/src/validate.ts`, `worker/src/handler.test.ts`, `worker/src/validate.test.ts`, `worker/README.md`

**Interfaces:**
- Produces in `validate.ts`: `validateWatchlist(data: unknown): string | null` (English error text or null), mirroring `api.validate_watchlist` in `api.py:130-163` (non-empty list of objects; `name` non-empty string, unique; `queries` non-empty list of non-empty strings; `max_price_jpy` positive integer and not boolean if present; `must`/`any`/`exclude` lists of non-empty strings; at least one of `must`/`any` non-empty) except that regexes are not compiled.
- Produces in `handler.ts`: `handle(req: Request, env: Env, fetchFn: typeof fetch): Promise<Response>` with `Env = { APP_PASSWORD: string; GITHUB_TOKEN: string }`. `index.ts` is `export default { fetch: (req: Request, env: Env) => handle(req, env, fetch) }`.
- Behavior of `handle`, in this order: origin not in the allow list returns 403; `OPTIONS` returns 204 with CORS headers; any request other than `PUT /watchlist` returns 404 or 405; missing or wrong bearer (constant-time compare) returns 401; body over 64 KiB returns 413; non-JSON returns 400; failed `validateWatchlist` returns 422 `{ error }`; otherwise GET `https://api.github.com/repos/bePIRRO/import-export/contents/watchlist.json?ref=main` for the `sha`, then PUT the same URL with base64 UTF-8 content (`JSON.stringify(data, null, 1)` plus newline), `message: "chore: update watchlist from web app"`, `branch: "main"`, `sha`. GitHub 409 or 422 on the write returns 409 `{ error }`; any other GitHub failure returns 502 `{ error }`; success returns 200 `{ ok: true }`. Every response to an allowed origin carries its CORS headers (`Access-Control-Allow-Origin`, `Access-Control-Allow-Headers: Authorization, Content-Type`, `Access-Control-Allow-Methods: PUT, OPTIONS`).

- [ ] **Step 1: Write the failing tests.** `validate.test.ts`: one test per rule above, including duplicate names, `max_price_jpy: true` rejected, empty `must` and `any`. `handler.test.ts` with a fake `fetchFn`: `rejects a disallowed origin with 403`; `rejects a wrong password with 401 and makes no GitHub call`; `rejects a missing authorization header with 401`; `rejects a body over 64 KiB with 413`; `rejects non-JSON with 400`; `rejects an invalid watchlist with 422 and no GitHub call`; `commits with the fetched sha and returns 200`; `maps a GitHub 409 on write to 409`; `maps a GitHub 500 to 502`; `answers the OPTIONS preflight for the Pages origin`.
- [ ] **Step 2: Run** `cd worker && npm install && npx vitest run`. Expected: FAIL.
- [ ] **Step 3:** Implement `validate.ts` and `handler.ts` with Web-standard APIs only (`Request`, `Response`, `crypto.subtle`, `btoa` after UTF-8 encoding). `wrangler.toml`: name `import-export-watchlist`, `main = "src/index.ts"`, a current `compatibility_date`. `README.md` lists, in order, what the owner must do by hand: create a Cloudflare account; `cd worker && npm install`; create a fine-grained GitHub token for repository `bePIRRO/import-export` with only `Contents: Read and write`; `npx wrangler secret put GITHUB_TOKEN`; `npx wrangler secret put APP_PASSWORD` (a long password); `npx wrangler deploy`; copy the printed `https://….workers.dev` URL into `WORKER_URL` in `web/src/app/github.config.ts`; commit and push so Pages rebuilds.
- [ ] **Step 4: Run** `cd worker && npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(worker): cloudflare worker that saves watchlist.json to main`. `worker/.gitignore` excludes `node_modules` and `.wrangler`.

### Task 9: Sweep, docs, final verification

**Files:**
- Modify: `CLAUDE.md` (web app section: Bootstrap, Transloco rule, favorites, Worker, password instead of token; replace "do not reintroduce a token box" with "no GitHub token in the browser; saves go through the Worker with a password"), `web/README.md` if it describes the old UI, `docs/superpowers/specs/2026-12-09-app-redesign-design.md` (status implemented; record that `pages.yml` already filters on `web/**`)

- [ ] **Step 1:** Use `Grep` over `web/src/app` (non-spec `.ts`) for Italian leftovers: accented letters `[àèéìòù]` and common words (`Errore`, ` non `, ` per `). Move any UI text hit into `it.json`. Expected: none left (comments and data-only strings excluded).
- [ ] **Step 2:** Run `cd web && npx ng test --watch=false`. Expected: all tests pass, zero failures. Run `MSYS_NO_PATHCONV=1 npx ng build --base-href /import-export/`. Expected: build succeeds, no budget error.
- [ ] **Step 3:** Run `cd worker && npx vitest run`. Expected: all pass.
- [ ] **Step 4:** Start `npx ng serve` and check `http://localhost:4200`: shell in light and dark, results without the Verif. column, star and Preferiti (a reload keeps favorites), watchlist editor. Report what was and was not checked; hosted save cannot be checked until the owner deploys the Worker.
- [ ] **Step 5: Commit** `docs: describe redesigned web app and watchlist worker`.
