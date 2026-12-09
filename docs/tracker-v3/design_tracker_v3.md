# Design tracker v3

Stato: BOZZA, da approvare. Scritto da Claude perché il file originale è andato perso; ricostruito da `prompt_claude_code.md` e dal codice di `tracker.py` (v2). Le scelte mie sono marcate "(scelta mia)".

## Scopo

Script personale per chi vive in Giappone e rivende cerchi usati verso l'Europa. Trova annunci nuovi di cerchi usati su Yahoo Auctions, PayPayフリマ e Rakuma, li assegna al gruppo giusto in base al TITOLO e produce `report.html` + `risultati.csv`. Successo = ogni giro mostra le novità reali, nel gruppo giusto, senza falsi positivi evidenti e senza stressare i siti.

## Obiettivi v3

1. Funzionare davvero sui siti reali: i parser leggono l'HTML vero (la v1 dava 0 risultati ovunque).
2. Yahoo: categoria ホイール (`auccat=2084005140`), ordinamento per nuovi (`s1=new`, `o1=d`), 100 risultati per pagina, seconda pagina solo se la prima è piena. Tutti questi parametri sono ipotesi da verificare dal vivo (scelta mia: verificarli prima di fissarli come costanti).
3. Colonna "Cerchio" nel report: il nome del gruppo assegnato dal titolo (scelta mia: serve per ordinare e filtrare quando si espande tutto). Nel "Da verificare" mostra "—".
4. Tabelle ordinabili (clic sull'intestazione) e filtro testo; l'ordinamento non rompe il filtro.
5. Suite di test pytest (+ jsdom per JS di ordinamento/filtro), con frammenti di HTML reale visti dal vivo.
6. Piccoli difetti: `n_requests` conta anche i tentativi ripetuti; versione corretta nell'intestazione del report; regola "pagina piena = 100" verificata.

## Non obiettivi

- Niente Mercari scraping (solo link manuali), niente aggiramento di blocchi o CAPTCHA, niente login.
- Nessun nuovo sito oltre a Yahoo, PayPay, Rakuma (jmty resta opzionale e spento).
- Nessun database, nessuna app web, nessuna notifica.
- Il calcolo del landed cost resta nel foglio Excel, fuori dallo script.

## Anti-obiettivi (sarebbe un fallimento anche se "funziona")

- Aumentare il numero di richieste (oggi ~650 per giro; avviso sopra 800) o ridurre le pause.
- Un annuncio finito nel gruppo sbagliato (es. asta `s1222537270`, SSR STAR FORMULA 14", sotto BBS).
- Nascondere un sito che non funziona con un ripiego invece di dirlo.

## Vincoli

- Un solo file `tracker.py`; a runtime solo `requests` e `beautifulsoup4` (pytest e jsdom solo per i test).
- Colonne report fisse: Nuovo | Sito | Cerchio | Titolo | Prezzo ¥ | ≈ € | Verif. ("Da verificare": in più "Trovato cercando").
- Solo usato: scartati 新品 e 未使用, restano 新品同様 e 未使用に近い.
- Uso personale, bassa frequenza, nel rispetto dei Termini di Servizio. Durante i test: solo `--platforms yahoo` e poche ricerche.
- Lavoro su branch git con commit piccoli; niente push; niente fuori da questa cartella.
- Chiedere prima di cambiare design, colonne o struttura dei gruppi.

## Approcci considerati

A. **Correggere v2 in-place, passo per passo (scelta mia).** Prima esecuzione live, poi parser, poi parametri, poi regole, poi test, poi paginazione e colonna Cerchio. Pro: ogni passo verificabile dal vivo; rischio basso; un solo file. Contro: richiede di toccare `main()` che è lunga.

B. **Riscrivere in moduli (fetch, parse, group, report).** Pro: testabile meglio. Contro: viola "un solo file", rischio alto, nessun vantaggio per l'utente.

C. **Passare a un browser headless (Playwright).** Pro: legge anche pagine renderizzate in JS. Contro: dipendenza pesante, più vicino all'aggiramento di blocchi, fuori vincolo.

Scelto: A (da confermare).

## Architettura (invariata nel concetto)

Fetch parallelo per (gruppo, query, piattaforma) -> `parse_items` (JSON incorporato + anchor + ID grezzi) -> dedup per (piattaforma, id) -> assegnazione al gruppo dal titolo -> `seen.json` -> CSV + HTML. Novità v3: pagina 2 di Yahoo condizionata, colonna Cerchio, JS di ordinamento, contatore richieste corretto.

## Lasciato al realizzatore

Forma esatta dei test, nomi delle funzioni di supporto, struttura interna del JS di ordinamento, correzioni alle regole `must`/`any` in `watchlist.json` dopo aver visto i titoli reali (da riportare all'utente).
