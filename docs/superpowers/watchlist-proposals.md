# Proposte di modifica a watchlist.json (DA APPROVARE, nessuna applicata)

Origine: raggruppamento offline (stessa logica di `tracker.assign_group` + esclusioni) su titoli reali:
8 ricerche Yahoo dal vivo del 2026-12-07 (100 annunci ciascuna circa), fixture e pagine salvate, CSV delle esecuzioni precedenti.
Campione grezzo 1110 titoli; 162 scartati da esclusioni/prezzo massimo; 773 titoli unici restanti
(668 assegnati a un gruppo, 105 in "Da verificare"). Il campione e' sbilanciato verso i gruppi generici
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

Su 105 voci: 18 sono nodi di categoria (prezzo 0, es. "ホイール", "17インチ"), circa 75 sono rumore estraneo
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

Le regex sono in sintassi `re.I` e vengono applicate a titolo normalizzato NFKC (quindi "ＳＳＲ" == "SSR").

1. Accessori e carta, per i gruppi generici (`Work generico`, `Rays generico 当時物`, `SSR generico 当時物`,
   `BBS generico 鍛造`, `Deep rim / 3 pezzi vintage`, `Forged 1P generico`, `Volk Racing TE37`, `Work Equip`, `Work Euroline`):
   `exclude` += `["センター\\s*(キャップ|プレート)", "ホイール\\s*キャップ", "ハブリング", "ロックナット", "カタログ|ポスター|広告|額付き|ディスプレ[イィ]|スタンド"]`.
   In alternativa: aggiungere queste cinque a `DEFAULT_EXCLUDE` (proposta piu' semplice, vale per tutti i gruppi;
   attualmente c'e' solo `センターキャップのみ`). Da decidere: l'utente potrebbe voler vedere i cappucci rari
   (es. TE37 centerplate 59000 JPY) come ricerca separata.
2. `Work Emotion CR Kiwami`: `exclude` += `["至極|SHIGOKU"]`.
3. `Work Emotion CR Kiwami`: allargare per catturare "WORK 極 ... kiwami" senza EMOTION: sostituire
   `must` con `["(?<![A-Za-z])WORK(?![A-Za-z])|ワーク"]` e `any` con `["KIWAMI|キワミ|(?<!至)極"]`
   (rischio: "ワーク 極" in altri prodotti; piu' sicuro: aggiungere `EMOTION|エモーション|KIWAMI` come must e lasciare 極 in any).
4. `Techno Speed / Advanti / Rodio`: togliere `TWS` da `any` e fare un gruppo `TWS` separato (modifica di struttura,
   serve il tuo OK); in alternativa `exclude` += `["T66-F|T66F"]` per scartare gli annunci di negozio TWS T66-F.
5. `BBS RZ`: `exclude` += `["GR\\s*ヤリス|ヤリス"]` oppure imporre `any` = `["(?<![A-Za-z])RZ[0-9]{3}|BBS\\s*RZ"]`
   (il modello BBS RZ ha codici tipo RZ0xx, e il titolo cita "BBS RZ").
6. `Forged 1P generico`: `exclude` += `["鍛造並み?|鍛造風|MAT製法"]`.
7. `BBS generico 鍛造`: rendere `must` meno sensibile al testo: `ホイール|ホイル|WHEEL|インチ|[0-9]J` -> aggiungere `|PCD|[0-9]H` per catturare "BBS【富山】PCD100 ... 鍛造 中古4本".
8. `SSR generico 当時物`: aggiungere `any`: `スピードスター|SPEED\\s*STAR|ロンシャン|マーク\\s*[123]|MK-?[123]` con un secondo ramo di `must` che non richieda "SSR" (modifica di struttura: va valutata, perche' il match senza "SSR" aumenta il rumore).
9. Spam di marchi in coda: non risolvibile bene con regex. Opzione: aggiungere in `DEFAULT_EXCLUDE` o per gruppo
   `exclude`: `["検\\s*[\\(（]?.*(SSR|BBS|RAYS|WORK|ENKEI)"]`, cioe' scartare i titoli con "検(...)" seguito da elenchi di marchi.
   Coprirebbe "検( ハヤシ テクノ ワーク スピードス..." e "検 SSR ENKEI". Gli altri casi (", ... SSR BBS" a fine titolo)
   richiederebbero un controllo "marchio nella prima meta' del titolo", che richiede modifica di codice (`group_matches`), non solo watchlist.
10. Merce nuova di negozio senza "新品" (Work Emotion CR 2P, TWS T66-F): non risolvibile con le sole regex; valutare un
    `exclude` sul nome del modello (`CR\\s*2P`) se non interessa la merce nuova.

## Limiti

- Nessuna modifica e' stata testata su `watchlist.json` (non toccato); le regex sopra sono proposte e vanno provate con
  `tracker.assign_group` prima di applicarle.
- Campione concentrato sui gruppi generici e TE37; Advan, Enkei, Weds, Nismo, Prodrive, OZ, Hot Stuff e i gruppi BBS specifici
  hanno pochi o nessun annuncio nel campione, quindi nessun giudizio su di loro.
- 8 richieste Yahoo dal vivo (ricerca, 1 pagina ciascuna), nessun errore 403/429.
