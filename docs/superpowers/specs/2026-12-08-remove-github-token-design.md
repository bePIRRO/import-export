# Remove the GitHub token from the web app (read-only hosted mode)

Date: 2026-12-08. Status: approved by the user in conversation.

## Intent and why

The user does not want to paste a GitHub token into the Angular app. A GitHub secret cannot replace it: secrets are readable only by GitHub Actions workflows, never by a static page running in the browser. So the hosted mode becomes read-only.

## Goals

- No token field, no token in localStorage, no code that sends a token to the GitHub API.
- Hosted mode still shows results and last-run info, read without a token from raw.githubusercontent.com.
- Hosted mode shows plain links: "Run now" (GitHub Actions page of the run workflow) and "Edit watchlist.json" (GitHub edit page of the file on main).
- The watchlist tab in hosted mode is a read-only view.

## Non-goals

- Local mode (api.py) is unchanged: it can still run, cancel, probe and save.
- Workflows, cron and tracker.py are unchanged.
- No proxy service and no new secret.

## Constraints

- Workflows already use the built-in GITHUB_TOKEN through `permissions:` blocks. No `secrets.*` is used, so no secret has to be saved.
- If a secret is needed later: repository Settings, Secrets and variables, Actions, New repository secret; read in a workflow as `${{ secrets.NAME }}`.

## Approaches

1. Read-only app (chosen by the user): remove token features, add links to GitHub's own pages.
2. Read-only app plus Actions-side PAT helper: adds a secret that nothing needs today.
3. Tiny serverless proxy holding the token: keeps run and edit in the app but adds a hosted service that must be locked down.

## Left to the builder

File-level changes in web/src/app (github.service.ts, app.ts, run-panel.ts, watchlist-editor.ts, github.config.ts and their specs), and the CLAUDE.md update that describes the token flow.
