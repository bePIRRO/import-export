# Proposte di modifica a watchlist.json (C1-C9 APPLICATE il 2026-12-07; C10 opzionale, NON applicata)

> Stato: C1-C9 sono ora in `watchlist.json` (verificate da `tests/test_groups_applied.py`). Il testo sotto
> descrive le proposte com'erano prima dell'applicazione; "nessuna applicata" nelle note e' superato.

Origine: raggruppamento offline (stessa logica di `tracker.assign_group` + esclusioni) su titoli reali:
8 ricerche Yahoo dal vivo del 2026-12-07 (100 annunci ciascuna circa), fixture e pagine salvate, CSV delle esecuzioni precedenti.
Campione: 916 titoli unici con prezzo > 0; 161 scartati da esclusioni/prezzo massimo; 755 restanti
(668 assegnati a un gruppo, 87 in "Da verificare"; i 18 nodi categoria a prezzo 0 sono stati tolti). Il campione e' sbilanciato verso i gruppi generici
(le ricerche usate erano quelle dei gruppi generici + TE37), quindi i gruppi specifici BBS/Advan/Enkei/Weds sono poco coperti.

Nota: `watchlist.json`, i nomi dei gruppi e `DEFAULT_EXCLUDE` NON sono stati toccati.
Il test richiesto (SSR STAR FORMULA 14 non va in un gruppo BBS) passa gia' con le regole attuali:
l'asta s1222537270 finisce in "SSR Type-C / GTV01 / Formula".

## A. Falsi positivi (titolo in un gruppo a cui non appartiene)

Causa ricorrente 1: titoli con elenco di marchi come spam di parole chiave ("... SSR BBS", "... RAYS WEDS TE37").
Il marchio compare solo in coda, e il gruppo generico lo accetta.
Causa ricorrente 2: accessori e carta (centrini, centerplate, cataloghi, poster "広告 A4 額付き") che soddisfano `must`/`any`.

| Gruppo | Titolo (abbreviato) | Prezzo JPY | Perche' sbagliato |
|---|---|---|---|
| BBS generico 鍛造 | ENKEI センターキャップ外し ... SSR BBS IMPUL RAYS VOLK | 1650 | attrezzo per cappucci, spam marchi |
| BBS generico 鍛造 | HR HEROES Racing 15インチ ... 当時物 旧車 SSR BBS | 39800 | ruota HR, BBS solo in coda |
| BBS RS / RG メッシュ 当時物 | L1249 RAYS EINS KAHN メッシュ ... VS-XX BBS | 90000 | ruota RAYS (match su メッシュ) |
| BBS RS / RG メッシュ 当時物 | VOLK RACING メッシュ 14インチ ... SSR BBS 街道レーサー | 65000 | ruota Volk |
| BBS RZ | 鍛造 4本 GRヤリス RZ ハイパフォーマンス 純正 BBS製 ... (2 annunci) | 150000-200000 | "RZ" e' la versione di auto (GR Yaris RZ), non il modello BBS RZ |
| Forged 1P generico | GRヤリス ... AME TRACER GT-V ... 鍛造並み超軽量 ENKEI (3 annunci) | 140140 | "鍛造並み" = "simile al forgiato", non forgiato |
| Forged 1P generico | Feroce フェローチェ ... 広告 A4 額付き ガレージ インテリア | 3500 | stampa incorniciata, non ruota |
| Deep rim / 3 pezzi | RAYS ホイールスタンド / カタログ / センターキャップ (RAYS SEBRING, MS-01 カタログ) | 1700-17589 | accessori/cataloghi |
| Deep rim / 3 pezzi | RAYS Volk Racing メッシュ 深リム ... 広告 A4 額付き; MARIO 3ピース ... 広告 A4 額付き (x2); Y31 グロリア ... 広告 A4 額付き | 3300 | stampe pubblicitarie in cornice |
| Work generico | 加工鉄ホイール ... 検(ハヤシ テクノ ワーク スピードスター) | 70000 | ruota in ferro, marchi solo come parole chiave |
| Work generico | ハヤシレーシング 7.5J ... ; IMPUL RC ... SSR RAYS ENKEI WO...; ザウバー スピードスターSSR ... WORK リバ... | 20000-180000 | marchio WORK/ワーク solo in coda/spam |
| Work generico | ボルクレーシング ... TE37 ブロンズ4本 (WORK in coda) | 60000 | ruota Volk |
| Work generico | ワーク ウェッズ TWS カタログ 3冊; WORK ALL PRODUCTS PRESENTATION 2009/2010 | 430-3300 | cataloghi |
| Work generico / Equip / Euroline / Ryver | ホイールセンターキャップ, センタープレート, ロックナット, カタログ | 1000-50000 | accessori, non ruote |
| Rays generico 当時物 | RAYS センタープレート / ハブリング / ヨコハマ カタログ | 1000-10000 | accessori/cataloghi |
| Volk Racing TE37 | RAYS TE37 センターキャップ (18000, 3500); ポスターカタログ (4500); 専用センターキャップ (59000) | 3500-59000 | accessori |
| Volk Racing TE37 | CP-035 RacingHart ... RAYS WEDS TE37 (109800) | 109800 | ruota Racing Hart, TE37 solo spam |
| Volk Racing TE37 | RAYS ISOTTA IR6 ... (CE28 TE37 in coda); VolkRacing VR GT-N ... CE28 TE37; グラムライツ 57PRO/57C ... TE37 in coda | 109800-198000 | altri modelli, TE37 solo come parola chiave |
| Volk Racing TE37 | 無限 GP 17in ... (439600) | 439600 | ruota Mugen (TE37 solo in coda) |
| SSR generico 当時物 | VOLK RACING Gr.C 8J/9J ... (SSR in coda); RAYS VOLK メッシュ ... 検 SSR ENKEI; RAYS Artisan Spirit; HIRO ROCK RACING | 19800-170000 | altre marche |
| SSR generico 当時物 | SSR 当時物 ホイール キャップ センターキャップ 4本 | 4000 | solo cappucci |
| Work Emotion CR Kiwami | WORK エモーション CR 至極 (SHIGOKU) x25 | 41580-53460 | 至極 e' un altro modello (match su `極`); sono annunci di negozio, quasi certamente nuovi |
| Work Emotion CR Kiwami | WORK ワーク EMOTION エモーション センターキャップ CR kiwami T5R M8R T7R | 6190 | solo cappuccio |
| Techno Speed / Advanti / Rodio | TWS T66-F ホイール (x~60, negozio) | 81125-183526 | `TWS` nel gruppo cattura TWS T66-F (altro marchio/modello), annunci di negozio, probabilmente nuovi |
| Work Emotion CR | WORK エモーション CR 2P ... (negozio, x~50) | 44165-85118 | probabile merce nuova di negozio (modello "2P" in vendita corrente), non usata |

## B. "Da verificare" (nessun gruppo, non escluso) con rilievo

Su 105 voci (campione prima di togliere i nodi): 18 sono nodi di categoria (prezzo 0, es. "ホイール", "17インチ"), circa 75 sono rumore estraneo
(pneumatici, modellini, parti moto, volanti ecc.) che e' normale finiscano qui. Sotto, i 9 casi veramente rilevanti:

| Prezzo JPY | Titolo | Probabile gruppo | Causa |
|---|---|---|---|
| 43800 | BBS【富山】PCD100 スバル純正 BRZ ... 軽量/鍛造 中古4本 | BBS generico 鍛造 | manca `ホイール/インチ/NJ` nel titolo |
| 120000 | WORK 極 9.5 ±0 ウルトラディープテーパー ... kiwami 2本 | Work Emotion CR Kiwami | manca `EMOTION`; ha WORK + 極/kiwami |
| 96679 | スピードスター ロンシャン XR4 タイプB 15インチホイール | SSR generico | manca `SSR` nel titolo |
| 21879 | ワタナベ RS-8 タイプB スピードスター 14インチ | (Watanabe, nessun gruppo) | marchio non coperto |
| 50000 | 当時物 SSR マーク1 4本セット PCD110 175/60R14 | SSR generico | manca `ホイール/インチ/NJ` (c'e' "14" ma non "14インチ") |
| 60000 | 旧車 当時物 SSR スピードスター HART スピナースポーク 4本セット | SSR generico | idem |
| 25289 | SPEED STAR スピードスター MK-1 12インチホイール 4本 (ローバーミニ) | SSR generico | manca `SSR` |
| 25000, 7000, 15000, 19800 | WORK Ewing / TEQUILA センターキャップ | (accessori) | sono solo cappucci: corretto che non entrino in un gruppo |
| 44000 | フェニーチェ RX5 ホイール 4本 | nessuno | marchio non in watchlist |

## C. Modifiche proposte (testuali, da approvare una per una)

Le regex sono in sintassi `re.I` e vengono applicate al titolo normalizzato NFKC (quindi "ＳＳＲ" == "SSR").
Ogni proposta e' stata rieseguita offline con `tracker.compile_group` / `tracker.assign_group` su una copia profonda
dei gruppi in memoria (watchlist.json non scritto) sullo stesso campione (916 titoli unici con prezzo > 0: 668 assegnati,
87 Da verificare, 161 gia' esclusi) piu' il titolo di regressione SSR 14 pollici. Le esclusioni sono valutate come in `main()`
(`assign_group`, poi `_ex` del gruppo scelto). "Perdite legittime" = annunci di vere ruote che smetterebbero di corrispondere.
I test automatici (casi inline) sono in `tests/test_groups.py`; il confronto completo sul campione e' stato fatto con uno script
fuori repo (campione non versionato), quindi i conteggi qui sotto NON sono riproducibili dal repository, solo dai casi nel test.

### C1. Accessori e carta nei gruppi generici
Gruppi: Work generico, Rays generico 当時物, SSR generico 当時物, BBS generico 鍛造, Deep rim / 3 pezzi vintage,
Forged 1P generico, Volk Racing TE37, Work Equip, Work Euroline. `exclude` +=
```
"^(?!.*(インチ|[0-9]\\s*J|PCD)).*(センター\\s*(キャップ|プレート)|ホイール\\s*キャップ)"
"ハブリング|ロックナット"
"カタログ|ポスター|広告|額付き|ホイールスタンド|ディスプレ[イィ]"
```
Il primo scarta i cappucci/piastre solo se il titolo NON contiene misure di ruota (インチ, nJ, PCD).
Una prima versione senza questa condizione scartava ruote vere che citano il cappuccio ("...センターキャップ無し",
"...4本セット センターキャップ・ナット"): corretta.

| Verifica offline | Risultato |
|---|---|
| Annunci che smettono di corrispondere | 49 (tutti accessori, cataloghi, stampe "広告 A4 額付き", ハブリング, cappucci, ホイールスタンド, ENKEI センターキャップ外し) |
| Perdite legittime | 0 (le 3 della prima versione sono ora mantenute: Euroline `センターキャップ無し` 55000, SSR MK-3 14インチ 122000, TE37SB SR 4本 320000) |
| Regressione SSR 14 pollici | invariata ("SSR Type-C / GTV01 / Formula") |

### C2 + C3. Work Emotion CR Kiwami: escludere 至極 e catturare "WORK 極 ... kiwami" senza EMOTION (variante sicura, RACCOMANDATA)
`exclude` += `["至極|SHIGOKU"]` e, per l'allargamento, `must` =
`["(?<![A-Za-z])WORK(?![A-Za-z])|ワーク", "EMOTION|エモーション|KIWAMI|キワミ"]`, `any` = `["KIWAMI|キワミ|(?<!至)極"]`.
Il `must` richiede ancora WORK piu' (EMOTION oppure KIWAMI): una semplice `WORK ... 極上` non entra.
La variante piu' larga (solo `WORK|ワーク` in must) e' SCARTATA: porterebbe annunci WORK non Kiwami.

| Verifica offline (C2+C3 insieme) | Risultato |
|---|---|
| Titoli che cambiano | 27 |
| 至極 (SHIGOKU) che lasciano il gruppo Kiwami | 26 (ora vanno in "Work Emotion CR", dove contengono CR) |
| Titoli che entrano in Kiwami | 1: "WORK 極 9.5 ±0 ウルトラディープテーパー ... kiwami 2本" (120000, prima in Da verificare) |
| Perdite legittime (annunci Kiwami veri che escono) | 0 |

### C4. Techno Speed / Advanti / Rodio: scartare TWS T66-F (variante RACCOMANDATA)
`exclude` += `["T66-F|T66F"]`. `TWS` resta in `any`, quindi le vere TWS (es. RS317 forgiate) mantengono il gruppo.
Rimuovere TWS dal gruppo (proposta precedente) e' SCARTATO: farebbe perdere le TWS genuine.

| Verifica offline | Risultato |
|---|---|
| Annunci che smettono di corrispondere | 63, tutti TWS T66-F di negozio |
| Perdite legittime | 0; "TWS Motorsport RS317 ... 鍛造 1ピース" resta nel gruppo (caso nel test) |

### C5. BBS RZ: `exclude` += `["ヤリス"]`
| Verifica offline | Risultato |
|---|---|
| Titoli che escono | 2 ("GRヤリス RZ ハイパフォーマンス 純正 BBS ...", 150000 e 200000) |
| Perdite legittime | 0 nel campione (il campione non ha altri "BBS RZ" veri: copertura debole) |

### C6. Forged 1P generico: `exclude` += `["鍛造並み?|鍛造風|MAT製法"]`
| Verifica offline | Risultato |
|---|---|
| Titoli che escono | 3 (AME TRACER GT-V "鍛造並み" ENKEI MAT, 140140) |
| Perdite legittime | 0 |

### C7 / C8. BBS generico 鍛造 e SSR generico: seconda `must` con `|PCD`
`must[1]` = `"ホイール|ホイル|WHEEL|インチ|[0-9]J|PCD"` (aggiunto `|PCD`).
(La proposta di un ramo senza "SSR" e' RITIRATA: aumenterebbe il rumore; "スピードスター ロンシャン XR4" senza SSR
resta in Da verificare.)

| Verifica offline | Risultato |
|---|---|
| C7: titoli che entrano | 1: "BBS【富山】PCD100 スバル純正 BRZ ... 軽量/鍛造 中古4本" (43800) |
| C8: titoli che entrano | 1: "当時物 SSR マーク1 4本セット PCD110 5h 175/60R14 ..." (50000) |
| Titoli che escono | 0; nessun nuovo falso positivo nel campione |

### C9. Spam di marchi dopo "検(": versione corretta
Vecchia regex (SCARTATA): `検\s*[\(（]?.*(SSR|...)`, con parentesi opzionale scartava "車検対応 SSR STAR FORMULA 14インチ".
Nuova, sui gruppi generici (stessi 9 di C1): `exclude` +=
```
"(?<!車)検\\s*[\\(（].*(SSR|BBS|RAYS|WORK|ENKEI|ワーク|レイズ|エンケイ)"
```
La parentesi e' obbligatoria e "車検" e' escluso dal match.

| Verifica offline | Risultato |
|---|---|
| Titoli che escono dal campione | 1: "加工鉄ホイール ... 検( ハヤシ テクノ ワーク スピードスター)" (70000, spam) |
| Perdite legittime | 0 |
| Casi nel test | "車検対応 SSR STAR FORMULA 14インチ", "車検OK BBS RS ...", "車検 SSR スピードスター ..." restano nel gruppo; titolo SSR 14 pollici invariato |
| Non coperto | spam senza "検(" (es. "... 検 SSR ENKEI", ", ... SSR BBS" a fine titolo): serve un controllo di codice, non risolvibile con regex senza rischi |

### C10. (OPZIONALE) Work Emotion CR: `exclude` += `["CR\\s*2P"]`
Scarta 53 annunci "WORK エモーション CR 2P ..." (negozio, 44165-124800 JPY). Sono ruote vere ma probabilmente nuove
(il titolo non dice 新品, quindi non verificabile). Da applicare solo se non interessano nuovi di negozio.
Perdite legittime: dipende dalla tua scelta (non conosciamo lo stato).

### Verifica combinata
Tutte le proposte C1-C9 (+C10) insieme: 200 titoli cambiano, il titolo di regressione SSR 14 pollici resta
in "SSR Type-C / GTV01 / Formula".

### Non applicabile con sole regex
Merce nuova di negozio senza "新品" in titolo, e spam di marchi in coda al titolo (richiede modifica di `group_matches`).

## Limiti

- Le proposte sono state rieseguite in memoria su una copia dei gruppi (non su `watchlist.json`, che non e' stato toccato); resta da riprovare dopo l'applicazione vera.
- Campione concentrato sui gruppi generici e TE37; Advan, Enkei, Weds, Nismo, Prodrive, OZ, Hot Stuff e i gruppi BBS specifici
  hanno pochi o nessun annuncio nel campione, quindi nessun giudizio su di loro.
- 8 richieste Yahoo dal vivo (ricerca, 1 pagina ciascuna), nessun errore 403/429.
