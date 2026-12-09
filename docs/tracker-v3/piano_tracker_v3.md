# Piano di realizzazione tracker v3

Stato: BOZZA, dipende dall'approvazione di `design_tracker_v3.md`. Ordine di lavoro dal brief `prompt_claude_code.md`. Ogni passo: test che fallisce prima, poi correzione, poi commit piccolo.

## 0. Preparazione

- `git init`, branch `v3-live`, primo commit dello stato attuale (senza `debug/`, `seen.json`, `risultati.csv`, `report.html`: aggiungere `.gitignore`).
- Creare un venv e installare `requests`, `beautifulsoup4`, `pytest`.
- Fare una copia di sicurezza di `seen.json` (i test live non devono consumare le "novità").

## 1. Prima esecuzione dal vivo (Yahoo)

- `python tracker.py --platforms yahoo --debug` con poche ricerche (usare una watchlist ridotta in un file temporaneo, non toccare `watchlist.json`).
- Se 0 risultati: leggere gli HTML in `debug/`, individuare JSON incorporato / link / carte prodotto, correggere `parse_items` e collegati.
- Uscita: salvare 2-3 frammenti reali anonimi come fixture in `tests/fixtures/`.

## 2. Parametri Yahoo da verificare

- `s1=new`, `o1=d`, `n=100`: l'ordine è davvero per nuovi? Quanti risultati per pagina?
- Paginazione: `b = 1 + 100*(pagina-1)`; la pagina 2 è diversa dalla 1? "Pagina piena = 100" è vera?
- Categoria `auccat=2084005140`: sonda con la ricerca "りんご" (deve dare ~0 risultati se il filtro categoria funziona).
- Aggiornare costanti e test collegati; implementare la pagina 2 solo se la 1 è piena.

## 3. PayPayフリマ e Rakuma

- Verificare URL di ricerca, ordinamento, regex ID su pagine reali (le fixture di `debug/paypay_*.html` esistono già).
- Se un sito non è leggibile con uno script semplice: dirlo e proporre di toglierlo. Niente aggiramenti.

## 4. Regole dei gruppi sui titoli reali

- Rivedere "Da verificare" e i falsi positivi; confermare che `s1222537270` non vada sotto BBS.
- Proporre le correzioni a `watchlist.json` all'utente (le regole sono struttura dei gruppi: chiedere prima di cambiarle in massa).
- Se serve rigenerare la watchlist, creare `gen_watchlist.py` (oggi non esiste; la watchlist è il file autorevole).

## 5. Test

- pytest: `norm`, `to_int`, `same_title`, `group_matches`/`assign_group`, `DEFAULT_EXCLUDE` (新品 sì, 新品同様 no), `parse_items` su fixture reali, `row_html`.
- jsdom: ordinamento colonne e filtro testo sul report generato.
- Ogni correzione dei passi 1-4 ha il suo test scritto prima.

## 6. Colonna Cerchio e difetti noti

- Aggiungere la colonna Cerchio (nome gruppo) a HTML e CSV; "—" nel "Da verificare".
- JS di ordinamento per colonna, compatibile col filtro.
- `n_requests` conta anche i retry; versione "v3" nell'intestazione; avviso se le richieste previste superano 800.

## 7. Consegna

Riepilogo in italiano, poche righe: cosa verificato dal vivo e cosa no, tabella per sito (richieste ok / errori / oggetti letti), quante inserzioni in "Da verificare", cosa resta. Se un sito o un parametro non funziona, dirlo chiaramente.
