# Worker Cloudflare per salvare la watchlist

Questo Worker riceve `PUT /watchlist` dal sito su GitHub Pages, controlla la password e scrive `watchlist.json` sul ramo `main` del repository `bePIRRO/import-export`. Il token GitHub resta custodito dal Worker come segreto: il browser non lo vede mai e nessun segreto va scritto in un file del repository.

Passi da fare a mano, in quest'ordine:

1. Crea un account Cloudflare (il piano gratuito basta).
2. Nella cartella del progetto esegui `cd worker` e poi `npm install`.
3. Su GitHub crea un token "fine-grained" (Settings, Developer settings, Personal access tokens, Fine-grained tokens). Limitalo al solo repository `bePIRRO/import-export` e concedi un solo permesso: `Contents: Read and write`. Nessun altro permesso e nessun altro repository.
4. Esegui `npx wrangler secret put GITHUB_TOKEN` e incolla il token quando richiesto.
5. Esegui `npx wrangler secret put APP_PASSWORD` e inserisci una password lunga e casuale (almeno 20 caratteri, per esempio generata da un gestore di password). Servira' per salvare dal sito, quindi conservala.
6. Esegui `npx wrangler deploy`.
7. Copia l'indirizzo `https://....workers.dev` stampato da `wrangler deploy` nella costante `WORKER_URL` in `web/src/app/github.config.ts`.
8. Fai commit e push, cosi' GitHub Pages ricostruisce il sito con il nuovo indirizzo.

Se `APP_PASSWORD` o `GITHUB_TOKEN` mancano o sono vuoti, il Worker risponde 500 e non fa nulla. Per provare i test: `npx vitest run`.
