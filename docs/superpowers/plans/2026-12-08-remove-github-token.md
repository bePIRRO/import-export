# Remove the GitHub token from the web app Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hosted (GitHub) mode of the Angular app works with no token: it reads results and status, and links to GitHub's own pages to run the tracker and edit `watchlist.json`.

**Architecture:** `GithubService` loses every authenticated call (dispatch, cancel, commit) and the token signal. `ApiService` loses the token plumbing and offers run/stop/save only for the local API. Components hide the controls in hosted mode and show two links built from constants in `github.config.ts`. Local mode (`api.py`) is untouched.

**Tech Stack:** Angular 22 zoneless standalone app in `web/`, Vitest (`npx ng test --watch=false`), HttpTestingController.

**Spec:** [docs/superpowers/specs/2026-12-08-remove-github-token-design.md](../specs/2026-12-08-remove-github-token-design.md)

## Global Constraints

- UI strings are Italian.
- No `Authorization` header and no `localStorage` key `githubToken` anywhere in `web/src`.
- Local mode behavior, `api.py`, workflows, cron and `tracker.py` are unchanged.
- Run tests from `web/`: `npx ng test --watch=false`. Production build check: `MSYS_NO_PATHCONV=1 npx ng build --base-href /import-export/`.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Existing browser with a stale `githubToken` in localStorage: the app must ignore it and never send it (test in Task 1). Cleaning the key is optional; ignoring it is required.
- Unauthenticated GitHub API rate limit (HTTP 403): the error text must say to retry later, not ask for a token (Task 2).
- Hosted mode must make no polling calls to the GitHub API (60 per hour unauthenticated): only on connect and on the "Aggiorna stato" button (Task 3).
- Hosted mode must expose no way to save or delete a watchlist group, so no API write can be attempted (Task 3).
- Switching mode local to GitHub to local must bring the run and save controls back (Task 3).

---

### Task 1: GithubService is read-only

**Files:**
- Modify: `web/src/app/github.service.ts`, `web/src/app/github.config.ts`, `web/src/app/github-util.ts`
- Test: `web/src/app/github.service.spec.ts`, `web/src/app/github-util.spec.ts`

**Interfaces:**
- Produces: `GithubService` with only `health(): Promise<Health>`, `results(): Promise<Results>`, `status(): Promise<RunStatus>`, `watchlist(): Promise<Group[]>`. No `token`, `setToken`, `run`, `stop`, `putWatchlist`.
- Produces in `github.config.ts`: `RUN_WORKFLOW_URL: string` = `https://github.com/${OWNER}/${REPO}/actions/workflows/${WORKFLOW_FILE}` and `EDIT_WATCHLIST_URL: string` = `https://github.com/${OWNER}/${REPO}/edit/${MAIN_BRANCH}/${WATCHLIST_PATH}`.
- Produces in `github-util.ts`: `b64encode` removed; `b64decode` kept.

- [ ] **Step 1: Rewrite the spec first.** In `github.service.spec.ts` delete the tests: token storage, "sends the token on API calls", `run` dispatch, `run without a token`, `stop`, `saves the watchlist...`, `saving ... without a token`. Delete the b64 round-trip test in `github-util.spec.ts`; keep the line-break decode test but build its input with `Buffer.from('hello world').toString('base64')`. In remaining tests replace `b64encode(x)` with `Buffer.from(x).toString('base64')` and remove `gh.setToken` calls. Add:
  - `it('never sends an Authorization header, even with a stale token in localStorage')`: set `localStorage.setItem('githubToken','stale')`, call `gh.health()`, assert `req.request.headers.has('Authorization')` is `false`.
  - `it('exposes only read methods')`: assert `'run' in gh`, `'stop' in gh`, `'putWatchlist' in gh`, `'setToken' in gh` are all `false`.
  - `it('builds the GitHub links')`: `RUN_WORKFLOW_URL` ends with `/actions/workflows/run-tracker.yml`; `EDIT_WATCHLIST_URL` ends with `/edit/main/watchlist.json`.
- [ ] **Step 2: Run** `cd web && npx ng test --watch=false` — Expected: FAIL (new tests fail, removed members still exist).
- [ ] **Step 3: Implement.** In `github.service.ts` delete `TOKEN_KEY`, `needToken`, `token`, `storedToken`, `setToken`, `run`, `stop`, `putWatchlist`, and the Authorization branch of `headers()` (keep the Accept and API-version headers). Drop unused imports. Add the two URL constants to `github.config.ts`. Delete `b64encode` from `github-util.ts`.
- [ ] **Step 4: Run** the same command — Expected: the GithubService and github-util specs PASS (other specs may still fail until Tasks 2-3).
- [ ] **Step 5: Commit** `refactor(web): GithubService is read-only, no token`.

### Task 2: ApiService without token plumbing

**Files:**
- Modify: `web/src/app/api.service.ts`
- Test: `web/src/app/api.service.spec.ts`

**Interfaces:**
- Consumes: Task 1 `GithubService` read methods.
- Produces: `ApiService.readOnly: Signal<boolean>` (computed, true when `mode() === 'github'`). Removed: `githubToken`, `setGithubToken`. `run`, `stop`, `putWatchlist` call only the local API (no `github` branch).
- `errorMessage(e)` in github mode: `err.error.error` still wins; status 403, 404 or 429 return `'GitHub non risponde alla richiesta (troppe chiamate in poco tempo?). Riprova fra qualche minuto.'`; no status or 0 returns `'GitHub non raggiungibile.'`; the message case and generic `Errore N.` stay. No 401 token text.

- [ ] **Step 1: Write failing tests** in `api.service.spec.ts`:
  - `errorMessage in github mode never mentions a token`: `api.setMode('github')`, for statuses 401, 403, 404, 429 assert the text does not match `/token/i`; for 403 assert it matches `/riprova/i`.
  - `readOnly follows the mode`: false after `setMode('local')`, true after `setMode('github')`.
  - `has no token API`: `'setGithubToken' in api` and `'githubToken' in api` are false.
- [ ] **Step 2: Run** `npx ng test --watch=false` — Expected: FAIL on those three.
- [ ] **Step 3: Implement** the changes in the Interfaces block in `api.service.ts`.
- [ ] **Step 4: Run** — Expected: `api.service.spec` PASS.
- [ ] **Step 5: Commit** `refactor(web): drop token plumbing from ApiService`.

### Task 3: UI is read-only in hosted mode

**Files:**
- Modify: `web/src/app/app.ts`, `web/src/app/run-panel.ts`, `web/src/app/watchlist-editor.ts`
- Test: `web/src/app/hosted.spec.ts`, `web/src/app/screens.spec.ts`

**Interfaces:**
- Consumes: `ApiService.readOnly()`, `RUN_WORKFLOW_URL`, `EDIT_WATCHLIST_URL`.

- [ ] **Step 1: Update the specs.** In `hosted.spec.ts` remove `setupHosted`'s token parameter, the "shows the token field", "saves the token", "asks for the token" and "dispatches the workflow" tests, and the token-related lines. Add:
  - `no token field in hosted mode`: no `input.token`, no "Salva token" button, no text matching `/token/i` in the header.
  - `hosted run panel has no Avvia/Ferma/site checkboxes/workers select; has an "Esegui ora" link whose href is RUN_WORKFLOW_URL with target _blank and rel containing noopener`, and an "Aggiorna stato" button.
  - `hosted mode does not poll`: advance fake timers 60 s after connecting; `http.expectNone` for further `GH_API/actions/...` calls beyond the first status call.
  - `hosted watchlist shows groups read-only`: no "Salva", no "Elimina gruppo", no "+ Nuovo gruppo"; link "Modifica watchlist.json" with href `EDIT_WATCHLIST_URL`; form inputs are disabled.
  - `switching back to local brings Avvia and Salva back`.
  In `screens.spec.ts` leave local-mode tests unchanged; fix any that referenced the token.
- [ ] **Step 2: Run** `npx ng test --watch=false` — Expected: FAIL on the new tests.
- [ ] **Step 3: Implement `app.ts`:** remove the token `<input>`, "Salva token" button, `tokenDraft`, `saveToken`, and the token hint paragraph. In the hosted branch of the header show one hint: results come from the last tracker run on GitHub; "Esegui ora" and "Modifica watchlist.json" open GitHub in a new tab. Rewrite the "GitHub non raggiungibile" card text to drop "o che il token abbia accesso".
- [ ] **Step 4: Implement `run-panel.ts`:** wrap the sites block, workers select, "Avvia" and "Ferma" in `@if (!api.readOnly())`. In hosted mode show `<a [href]="runUrl" target="_blank" rel="noopener noreferrer">Esegui ora (apre GitHub)</a>` and keep "Aggiorna stato". Remove the hosted `start` info message and the `soon` timers. `tick()` in github mode does nothing (delete the `githubToken` branch and `lastFetch`). Expose `protected readonly runUrl = RUN_WORKFLOW_URL`.
- [ ] **Step 5: Implement `watchlist-editor.ts`:** in hosted mode hide "+ Nuovo gruppo", "Salva", "Annulla modifiche", "Elimina gruppo"; disable the form controls (`[disabled]="api.readOnly()"` on inputs and textareas); replace the hosted hint with a sentence plus link "Modifica watchlist.json" (`target="_blank" rel="noopener noreferrer"`). `save()` and `remove()` return immediately when `api.readOnly()`.
- [ ] **Step 6: Run** `npx ng test --watch=false` — Expected: all PASS. Then run `MSYS_NO_PATHCONV=1 npx ng build --base-href /import-export/` — Expected: build succeeds.
- [ ] **Step 7: Commit** `feat(web): hosted mode is read-only with links to run and edit on GitHub`.

### Task 4: Docs and final check

**Files:**
- Modify: `CLAUDE.md` (section "Hosted run on GitHub Actions")

- [ ] **Step 1:** Replace the paragraph that says the app uses a fine-grained token (run status, dispatch, cancel, editing the watchlist, localStorage) with: the app is read-only in GitHub mode; it reads `results.json` and `run.json` from `raw.githubusercontent.com` and the run status from the public GitHub API (no polling; the unauthenticated limit is 60 calls an hour); "Esegui ora" and "Modifica watchlist.json" link to GitHub's own pages; no token is stored anywhere; workflows use the built-in `GITHUB_TOKEN`, and a repository secret (Settings, Secrets and variables, Actions) is only needed if a future workflow requires one.
- [ ] **Step 2:** `grep -ri "githubToken\|Authorization" web/src` — Expected: no matches except the negative assertions in specs.
- [ ] **Step 3:** Run `npx ng test --watch=false` — Expected: all PASS.
- [ ] **Step 4: Commit** `docs: hosted mode is read-only, no token`.
