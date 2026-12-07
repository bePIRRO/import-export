# Prompt per Claude Code

Cartella di lavoro: mettere nella stessa cartella `tracker.py`, `watchlist.json`, `design_tracker_v3.md` e `piano_tracker_v3.md`, poi avviare Claude Code lì dentro e incollare il testo qui sotto.

---

Sono un italiano che vive in Giappone e rivende cerchi usati (Work, BBS, Rays/Volk, Enkei, SSR, Advan, Weds e simili) dal Giappone verso l'Europa. In questa cartella c'è `tracker.py`, uno script personale che cerca annunci di cerchi usati su Yahoo Auctions, PayPayフリマ e Rakuma e produce `report.html` (una sezione a tendina per gruppo, tabelle ordinabili con filtri, colonna "Cerchio") e `risultati.csv`. `watchlist.json` contiene 62 gruppi di ricerca, ognuno con regole `must`/`any` che il titolo deve soddisfare. `design_tracker_v3.md` è il design approvato e `piano_tracker_v3.md` è il piano di realizzazione: leggili prima di toccare il codice.

## Stato attuale e perché serve il tuo aiuto

La v3 è stata scritta in un ambiente che non raggiunge Yahoo, quindi **non è mai stata provata su siti reali**: l'ho verificata solo con pagine HTML simulate (76 test, che purtroppo sono andati persi con quell'ambiente). La v1 restituiva 0 risultati per tutte le ricerche, quindi il rischio principale è che i parser non leggano l'HTML vero. Tu puoi raggiungere i siti dal mio computer: il tuo compito è portare lo script a funzionare sul serio.

## Cosa fare, in quest'ordine

1. **Prima esecuzione dal vivo.** Lancia `python tracker.py --platforms yahoo --debug` (installa `requests` e `beautifulsoup4` se mancano). Se qualche sito risulta a 0 risultati, apri gli HTML salvati in `debug/`, capisci come sono fatte davvero le pagine (JSON incorporato tipo `__NEXT_DATA__`, link alle aste, carte prodotto) e correggi `parse_items` e le funzioni collegate.
2. **Verifica i parametri che non ho potuto controllare:**
   - ordinamento: `s1=new`, `o1=d`, e `n=100` risultati per pagina;
   - paginazione: parametro `b` con offset `1 + 100*(pagina-1)`; controlla che la pagina 2 sia davvero diversa dalla 1 e quanti risultati ha ogni pagina (la regola "pagina piena = 100" è un'ipotesi mia);
   - categoria: `auccat=2084005140` (ホイール); controlla il probe `probe_category()` con la ricerca "りんご".
   Se un parametro è diverso, correggi le costanti e i test collegati.
3. **PayPayフリマ e Rakuma:** verifica URL di ricerca, ordinamento e riconoscimento degli ID. Se un sito non è leggibile con uno script semplice, dimmelo e proponi di toglierlo, senza forzare (niente aggiramento di blocchi o CAPTCHA). Mercari resta fuori: solo link manuali nel report.
4. **Controlla le regole dei gruppi sui titoli reali.** Guarda la sezione "Da verificare" e i falsi positivi: un'inserzione deve stare nel gruppo giusto solo se il titolo lo conferma. Caso noto: l'asta Yahoo `s1222537270` è un SSR STAR FORMULA da 14 pollici e non deve finire sotto BBS. Riporta i casi in cui le regole sbagliano e correggile in `watchlist.json` (e in `gen_watchlist.py` se lo ricrei).
5. **Ricrea la suite di test** (pytest, più jsdom per ordinamento/filtri JS) seguendo i test descritti nel piano, in TDD: prima il test che fallisce, poi la correzione. Aggiungi test con frammenti di HTML reale che hai visto al punto 1.
6. **Piccoli difetti già noti:** `n_requests` sottostima le richieste quando ci sono tentativi ripetuti; la dicitura di versione nell'intestazione; l'ipotesi delle 100 inserzioni per pagina (vedi punto 2).

## Vincoli

- Un solo file `tracker.py`, dipendenze a runtime solo `requests` e `beautifulsoup4`.
- Non cambiare le colonne del report: Nuovo | Sito | Cerchio | Titolo | Prezzo ¥ | ≈ € | Verif. (nel "Da verificare" in più "Trovato cercando").
- Solo usato: restano scartati i titoli con 新品 e 未使用, ma non 新品同様 e 未使用に近い.
- Uso personale a bassa frequenza e nel rispetto dei Termini di Servizio: non aumentare il numero di richieste (oggi ~650 per un giro completo, avviso oltre 800), non ridurre le pause e non fare scansioni ripetute durante i test (usa `--platforms yahoo` e poche ricerche).
- Lavora su un branch git, con commit piccoli. Non fare push e non toccare nulla fuori da questa cartella.
- Chiedimi prima di cambiare design, colonne o struttura dei gruppi.

## Come consegnarmi il risultato

Alla fine dimmi in italiano, in poche righe: cosa hai verificato dal vivo e cosa no, il riepilogo che lo script stampa per ogni sito (richieste ok / errori / oggetti letti), quante inserzioni sono finite in "Da verificare", e cosa resta da fare. Se un sito o un parametro non funziona e non sai come risolvere, dillo chiaramente invece di nasconderlo con un ripiego.
