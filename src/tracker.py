#!/usr/bin/env python3
"""
Tracker usato giapponese v3 - Yahoo Auctions, PayPayフリマ, Rakuma (+ link manuali Mercari/Aucfan/Jmty)

USO (sul tuo computer):
    pip install requests beautifulsoup4
    python src/tracker.py                      # scansione completa -> report.html + risultati.csv
    python src/tracker.py --platforms yahoo    # solo Yahoo Auctions
    python src/tracker.py --verify             # apre ogni NUOVA asta Yahoo e ricontrolla il titolo reale
    python src/tracker.py --debug              # salva l'HTML grezzo in debug/ per capire perché non trova nulla
    python src/tracker.py --workers 4          # meno richieste in parallelo (più cauto)

Output: UN solo report (report.html, con una sezione a tendina per ogni gruppo) + risultati.csv.
Controllo coerenza: ogni gruppo ha regole (marca/modello) che il TITOLO deve soddisfare. Le inserzioni
che il sito restituisce ma che non rispettano le regole finiscono nella sezione "Da verificare".
Le novità rispetto all'ultima esecuzione sono segnate NUOVO (memoria in seen.json).

NOTE
 - Uso personale: controlla i Termini di Servizio di ogni sito. Non lanciare il giro completo
   più di poche volte al giorno.
 - Solo usato: i titoli con 新品 / 未使用 vengono scartati (le diciture 新品同様 e 未使用に近い restano).
 - Mercari non si può leggere in modo affidabile con uno script semplice: nel report trovi
   i link di ricerca già pronti da aprire a mano.
"""
import argparse
import csv
import difflib
import html
import json
import random
import re
import sys
import threading
import unicodedata
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from contextlib import ExitStack
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

import requests
from bs4 import BeautifulSoup

try:  # evita i caratteri giapponesi illeggibili sulla console Windows
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

BASE = Path(__file__).resolve().parent.parent  # radice del repo: qui stanno watchlist.json e i file dei risultati
WATCHLIST = BASE / "watchlist.json"
SEEN = BASE / "seen.json"
OUT_CSV = BASE / "risultati.csv"
OUT_HTML = BASE / "report.html"
CACHE = BASE / "results_cache.json"  # ultimi oggetti letti per sito: riusati se il sito non viene scansionato
DEBUG_DIR = BASE / "debug"
VERSION = "v3"
JPY_EUR = 0.0060  # aggiorna a mano il cambio

HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "ja,en-US;q=0.8,en;q=0.6",
}

# Parole che fanno scartare un titolo (regex). 新品同様 e 未使用に近い restano.
DEFAULT_EXCLUDE = [
    r"ジャンク", r"レプリカ", r"リプロ", r"偽", r"コピー", r"パチ", r"社外品?ナット",
    r"新品(?!同様)", r"未使用(?!に近い)", r"タイヤのみ", r"ナットのみ", r"センターキャップのみ",
    r"ミニカー", r"ラジコン", r"おもちゃ", r"プラモ", r"ステッカー", r"1本のみ", r"1本単品", r"単品",
    # miniature / giocattoli: modellini, trading toy, scale model (1/64, 1/43, 1/24, 1/18, 1/10...)
    r"ミニチュア", r"玩具", r"トミカ", r"TOMICA", r"ホットウィール", r"HOT\s*WHEELS", r"ミニ四駆",
    r"ダイキャスト", r"DIE\s*-?\s*CAST", r"フィギュア", r"食玩", r"ガチャ", r"チョロ\s*Q",
    r"(?<![0-9.])1[/:](?:10|12|18|20|24|32|43|64|87)(?![0-9])",
]

# Yahoo Auctions: valori verificati dal vivo il 2026-12-07 (query "ホイール").
YAHOO_PAGE_SIZE = 100  # verificato: n=100 restituisce 100 annunci per pagina
REQUEST_WARN = 800     # avviso se la stima delle richieste supera questa soglia
# Ordine: s1=new&o1=d verificato, startTime decrescente (piu' recenti per primi).
# Pagina 2: b=101 verificato, 100 annunci, 0 in comune con la pagina 1.
# Categoria ホイール (auccat=2084005140): il filtro si applica (tutti i risultati sono nella
# categoria), ma con una query senza risultati ("りんご") Yahoo ignora la query e restituisce
# TUTTE le ruote (29084 annunci, non ~0). Quindi NON incluso in build_yahoo_params.
YAHOO_CATEGORY = "2084005140"


def build_yahoo_params(query, page=1):
    params = {"p": query, "s1": "new", "o1": "d", "n": YAHOO_PAGE_SIZE}
    if page > 1:
        params["b"] = 1 + YAHOO_PAGE_SIZE * (page - 1)
    return params


def needs_next_page(items, page, max_pages=2):
    """True solo se la pagina e' piena (probabile che ce ne siano altre) e non si e' al limite."""
    return len(items) >= YAHOO_PAGE_SIZE and page < max_pages


# --- piattaforme --------------------------------------------------------------
PLATFORMS = {
    "yahoo": {
        "label": "Yahoo Auctions",
        "url": lambda q, page=1: ("https://auctions.yahoo.co.jp/search/search", build_yahoo_params(q, page)),
        "id_re": re.compile(r"/auction/([a-z]?\d{8,})"),
        "id_ok": re.compile(r"^[a-z]?\d{8,}$"),
        "item_url": "https://auctions.yahoo.co.jp/jp/auction/{id}",
    },
    "paypay": {
        "label": "PayPayフリマ",
        "url": lambda q, page=1: ("https://paypayfleamarket.yahoo.co.jp/search/" + quote(q, safe=""),
                          {"sort": "openTime", "order": "DESC"}),
        "id_re": re.compile(r"/item/(z\d+)"),
        "id_ok": re.compile(r"^z\d+$"),
        "item_url": "https://paypayfleamarket.yahoo.co.jp/item/{id}",
    },
    "rakuma": {
        "label": "Rakuma",
        "url": lambda q, page=1: ("https://fril.jp/s", {"query": q, "sort": "created_at", "order": "desc"}),
        "id_re": re.compile(r"fril\.jp/([0-9a-f]{16,})"),
        "id_ok": re.compile(r"^[0-9a-f]{16,}$"),
        "item_url": "https://item.fril.jp/{id}",
    },
    "jmty": {
        "label": "ジモティー",
        "url": lambda q, page=1: ("https://jmty.jp/all/sale", {"keyword": q}),
        "id_re": re.compile(r"(/[a-z0-9\-]+/sale-[a-z]+/article-[a-z0-9]+)"),
        "id_ok": re.compile(r"article-"),
        "item_url": "https://jmty.jp{id}",
    },
}
MANUAL_LINKS = {
    "Mercari": lambda q: f"https://jp.mercari.com/search?keyword={quote(q)}&sort=created_time&order=desc&status=on_sale",
    "Aucfan (storico prezzi)": lambda q: f"https://aucfan.com/search1/q-{quote(q)}/",
}

PRICE_RES = [re.compile(r"([\d,]{3,})\s*円"), re.compile(r"[¥￥]\s*([\d,]{3,})")]
PRICE_KEYS = ("price", "currentPrice", "bidPrice", "buyNowPrice", "salePrice", "winPrice", "initPrice")
ID_KEYS = ("auctionId", "auction_id", "itemId", "item_id", "id")
TITLE_KEYS = ("title", "name", "itemName")


def to_int(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, str):
        d = re.sub(r"[^\d]", "", v)
        return int(d) if d else None
    if isinstance(v, dict):
        for k in ("value", "price", "amount"):
            if k in v:
                return to_int(v[k])
    return None


def walk(o):
    if isinstance(o, dict):
        yield o
        for v in o.values():
            yield from walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v)


def parse_json_blobs(soup, plat):
    """Cerca nei JSON incorporati (Next.js ecc.) oggetti con id + titolo."""
    items = {}
    for s in soup.find_all("script"):
        txt = s.string or s.get_text() or ""
        if not txt.strip().startswith(("{", "[")):
            continue
        try:
            data = json.loads(txt)
        except Exception:
            continue
        for d in walk(data):
            iid = next((str(d[k]) for k in ID_KEYS if k in d and isinstance(d[k], (str, int))), None)
            title = next((d[k] for k in TITLE_KEYS if k in d and isinstance(d[k], str)), None)
            if not iid or not title or not plat["id_ok"].search(iid):
                continue
            price = next((to_int(d[k]) for k in PRICE_KEYS if k in d and to_int(d[k]) is not None), None)
            if price is None:
                continue  # senza prezzo non è un'inserzione (es. nodi categoria {id,name})
            items.setdefault(iid, {"id": iid, "title": title, "price_jpy": price,
                                   "url": plat["item_url"].format(id=iid)})
    return list(items.values())


def price_near(a):
    node = a
    for _ in range(6):
        node = node.parent
        if node is None:
            break
        text = node.get_text(" ", strip=True)
        if len(text) > 800:
            break
        for rx in PRICE_RES:
            m = rx.search(text)
            if m:
                return to_int(m.group(1))
    return None


def parse_anchors(soup, plat):
    items = {}
    from_text = set()
    for a in soup.find_all("a", href=True):
        m = plat["id_re"].search(a["href"])
        if not m:
            continue
        iid = m.group(1)
        text = a.get_text(" ", strip=True)
        title = (text or a.get("title") or a.get("aria-label")
                 or (a.find("img") or {}).get("alt") or "")
        if iid in items:
            # il testo visibile batte gli attributi (Rakuma: title="...の商品詳細ページへのリンク")
            was_text = iid in from_text
            if (bool(text), len(title)) > (was_text, len(items[iid]["title"])):
                items[iid]["title"] = title
                if text:
                    from_text.add(iid)
            continue
        if text:
            from_text.add(iid)
        items[iid] = {"id": iid, "title": title, "price_jpy": price_near(a),
                      "url": plat["item_url"].format(id=iid)}
    return [i for i in items.values()]


def parse_raw_ids(text, plat):
    ids = []
    for m in plat["id_re"].finditer(text):
        if m.group(1) not in ids:
            ids.append(m.group(1))
    return [{"id": i, "title": "(titolo non leggibile)", "price_jpy": None,
             "url": plat["item_url"].format(id=i)} for i in ids]


def parse_items(page_html, plat):
    soup = BeautifulSoup(page_html, "html.parser")
    by_json = parse_json_blobs(soup, plat)
    by_a = parse_anchors(soup, plat)
    # unisce: il JSON dà titolo/prezzo affidabili, gli anchor coprono i casi senza JSON
    merged = {i["id"]: i for i in by_a}
    for j in by_json:
        if j["id"] in merged:
            if j["title"]:
                merged[j["id"]]["title"] = j["title"]
            if j["price_jpy"] is not None:
                merged[j["id"]]["price_jpy"] = j["price_jpy"]
        else:
            merged[j["id"]] = j
    if not merged:
        for i in parse_raw_ids(page_html, plat):
            merged[i["id"]] = i
    return list(merged.values())


_local = threading.local()


def session():
    if not hasattr(_local, "s"):
        _local.s = requests.Session()
        _local.s.headers.update(HEADERS)
    return _local.s


_BLOCKED = set()  # siti che hanno risposto 429 in questa esecuzione: niente piu' richieste

# Intervallo minimo (secondi) tra due richieste allo stesso sito, valido per tutti i worker insieme.
# PayPay risponde 429 dopo circa 50 richieste in meno di un minuto (verificato il 2026-12-07).
PACE = {"paypay": 3.0}
_LAST_REQ = {}
_pace_lock = threading.Lock()


def _pace(pkey):
    gap = PACE.get(pkey)
    if not gap:
        return
    with _pace_lock:  # tiene il lock mentre aspetta: i worker si mettono in coda
        wait_s = _LAST_REQ.get(pkey, -1e9) + gap - time.monotonic()
        if wait_s > 0:
            time.sleep(wait_s)
        _LAST_REQ[pkey] = time.monotonic()


def fetch_one(task, debug, page=1):
    pkey, group, query = task
    plat = PLATFORMS[pkey]
    if pkey in _BLOCKED:
        return task, [], "saltata (429 su questo sito)", 0, 0
    url, params = plat["url"](query, page)
    time.sleep(random.uniform(0.2, 0.7))
    last_err = None
    attempts = 0
    for attempt in range(2):
        attempts += 1
        try:
            _pace(pkey)
            r = session().get(url, params=params, timeout=25)
            if r.status_code == 200:
                items = parse_items(r.text, plat)
                if debug or (not items and not getattr(fetch_one, "dumped_" + pkey, False)):
                    DEBUG_DIR.mkdir(exist_ok=True)
                    (DEBUG_DIR / f"{pkey}_{abs(hash(query)) % 10000}.html").write_text(r.text, encoding="utf-8")
                    setattr(fetch_one, "dumped_" + pkey, True)
                return task, items, r.status_code, len(r.text), attempts
            # Risposta HTTP di errore (404, 429, 5xx): NESSUN secondo tentativo, per non insistere su un sito
            # che sta rifiutando o limitando le richieste. Su 429 il sito viene saltato per il resto del giro.
            if r.status_code == 429:
                _BLOCKED.add(pkey)
            return task, [], r.status_code, 0, attempts
        except Exception as e:  # rete, timeout: un solo nuovo tentativo
            last_err = str(e)[:80]
            time.sleep(1)
    return task, [], last_err, 0, attempts


def print_failed(failed):
    """Elenca le ricerche andate male (sito, stato HTTP, query, gruppo) per capire cosa non e' stato letto."""
    if not failed:
        return
    print(f"\nRicerche fallite ({len(failed)}):")
    for pkey, group, query, page, status in failed:
        where = f", pagina {page}" if page > 1 else ""
        print(f"  [{PLATFORMS[pkey]['label']}] {status}  {query}  (gruppo: {group}{where})")


# Marchi e modelli noti: (katakana, forma latina). norm() aggiunge in coda al titolo la forma che manca, cosi' una
# regola scritta in latino (BBS) trova anche i titoli in katakana (ビービーエス) e viceversa.
BRAND_PAIRS = [
    ("ビービーエス", "BBS"), ("ワーク", "WORK"), ("レイズ", "RAYS"), ("ボルクレーシング", "VOLK RACING"),
    ("エンケイ", "ENKEI"), ("ウェッズスポーツ", "WEDSSPORT"), ("ウェッズ", "WEDS"), ("アドバン", "ADVAN"),
    ("ニスモ", "NISMO"), ("エスエスアール", "SSR"), ("ホットスタッフ", "HOT STUFF"), ("プロドライブ", "PRODRIVE"),
    ("ロデオドライブ", "RODEO DRIVE"), ("スプーン", "SPOON"), ("ティーダブリューエス", "TWS"),
    ("グラムライツ", "GRAM LIGHTS"), ("エモーション", "EMOTION"), ("グノーシス", "GNOSIS"),
    ("ユーロライン", "EUROLINE"), ("マイスター", "MEISTER"), ("クレンツェ", "KRANZE"), ("ホムラ", "HOMURA"),
    ("ヴェルサス", "VERSUS"), ("ジースト", "ZEAST"), ("シュヴァート", "SCHWERT"), ("レザックス", "REZAX"),
    ("エクイップ", "EQUIP"), ("レーシングハート", "RACING HART"), ("ソニック", "SONIC"),
    ("プロフェッサー", "PROFESSOR"), ("フォーミュラ", "FORMULA"), ("レボリューション", "REVOLUTION"),
    ("チームデイトナ", "TEAM DAYTONA"), ("アドバンティ", "ADVANTI"),
]
_KATA = "゠-ヿ"
_BRAND_RX = [
    (k, l,
     re.compile(f"(?<![{_KATA}]){re.escape(k)}(?![{_KATA}])"),
     re.compile(r"(?<![A-Za-z])" + r"\s*".join(re.escape(w) for w in l.split()) + r"(?![A-Za-z])", re.I))
    for k, l in BRAND_PAIRS
]


def norm(s):
    s = unicodedata.normalize("NFKC", s or "")
    s = re.sub(r"\s+", " ", s).strip()
    extra = []
    for k, l, krx, lrx in _BRAND_RX:
        has_k = k in s and krx.search(s)
        has_l = lrx.search(s)
        if has_k and not has_l:
            extra.append(l)
        elif has_l and not has_k:
            extra.append(k)
    return f"{s} {' '.join(extra)}" if extra else s


def compile_group(g):
    g["_must"] = [re.compile(x, re.I) for x in g.get("must", [])]
    g["_any"] = [re.compile(x, re.I) for x in g.get("any", [])]
    g["_ex"] = [re.compile(x, re.I) for x in DEFAULT_EXCLUDE + g.get("exclude", [])]
    g["_spec"] = len(g["_must"]) + (1 if g["_any"] else 0)


def same_title(a, b):
    """True se i due titoli coincidono a meno di spazi, full-width e troncature con '...'."""
    clean = lambda x: re.sub(r"[\s…\.]+", "", norm(x)).lower()
    a, b = clean(a), clean(b)
    if not a or not b:
        return False
    if a.startswith(b) or b.startswith(a):
        return True
    return difflib.SequenceMatcher(None, a, b).ratio() >= 0.8


def group_matches(g, title):
    t = norm(title)
    if not (g["_must"] or g["_any"]):
        return False
    return all(rx.search(t) for rx in g["_must"]) and (not g["_any"] or any(rx.search(t) for rx in g["_any"]))


def assign_group(groups, title):
    """Gruppo più specifico le cui regole sono soddisfatte dal titolo (None se nessuno)."""
    best = None
    for g in groups:
        if group_matches(g, title) and (best is None or g["_spec"] > best["_spec"]):
            best = g
    return best


def esc(s):
    return html.escape(str(s if s is not None else ""))


def verify_yahoo(it):
    """Apre la pagina dell'asta e legge il titolo reale (h1)."""
    time.sleep(random.uniform(0.2, 0.7))
    try:
        r = session().get(it["url"], timeout=25)
        if r.status_code != 200:
            return it, None
        soup = BeautifulSoup(r.text, "html.parser")
        h1 = soup.find("h1")
        return it, (h1.get_text(" ", strip=True) if h1 else None)
    except Exception:
        return it, None


def load_cache(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def merge_previous(results, cache, stats):
    """Rimette in `results` gli oggetti della cache per i siti non scansionati o con errori.

    Un sito scansionato senza errori e con oggetti sostituisce la cache; altrimenti i vecchi oggetti che la
    scansione non ha riletto restano (quelli riletti vincono). Ritorna {sito: oggetti riusati}."""
    reused = {}
    for p, old in cache.items():
        st = stats.get(p)
        if st is not None and st["items"] and not st["err"]:
            continue
        for it in old:
            key = (p, it["id"])
            if key not in results:
                results[key] = dict(it, platform=p, found_by=list(it.get("found_by", [])))
                reused[p] = reused.get(p, 0) + 1
    return reused


def load_seen(path):
    """Legge seen.json -> (insieme, first_run). File assente, vuoto o corrotto = prima esecuzione."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        if not isinstance(data, list):
            raise ValueError("seen.json non è una lista")
        return {str(x) for x in data}, False
    except Exception:
        return set(), True


def row_html(r, show_found=False):
    tick = {"ok": "✔", "diff": "≠"}.get(r.get("verified"), "")
    real = (f"<br><small>Titolo reale: {esc(r['real_title'])}</small>"
            if r.get("real_title") and r.get("verified") == "diff" else "")
    found = f"<td>{esc(', '.join(r['found_by']))}</td>" if show_found else ""
    return (f"<tr class='{'new' if r['new'] else ''}' data-t='{esc((norm(r['title']) + ' ' + norm(r.get('group') or '')).lower().strip())}'>"
            f"<td class='n'>{'NUOVO' if r['new'] else ''}</td><td>{esc(PLATFORMS[r['platform']]['label'])}</td>"
            f"<td>{esc(r.get('group') or '—')}</td>"
            f"<td><a href='{esc(r['url'])}' target='_blank'>{esc(r['title'] or r['id'])}</a>{real}</td>"
            f"<td align='right'>{r['price_jpy'] if r['price_jpy'] else ''}</td><td align='right'>{r['eur']}</td>"
            f"<td align='center'>{tick}</td>{found}</tr>")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--platforms", default="yahoo,paypay,rakuma", help="yahoo,paypay,rakuma,jmty")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--verify", action="store_true", help="ricontrolla il titolo reale delle NUOVE aste Yahoo")
    ap.add_argument("--verify-max", type=int, default=150)
    ap.add_argument("--debug", action="store_true")
    args = ap.parse_args()
    plats = [p.strip() for p in args.platforms.split(",") if p.strip() in PLATFORMS]

    groups = json.loads(WATCHLIST.read_text(encoding="utf-8"))
    for g in groups:
        compile_group(g)
    seen, first_run = load_seen(SEEN)

    tasks = [(p, g["name"], q) for g in groups for q in g["queries"] for p in plats]
    n_yahoo = sum(1 for t in tasks if t[0] == "yahoo")
    print(f"{len(groups)} gruppi, {len(tasks)} richieste su {', '.join(plats)} ({args.workers} in parallelo per sito)...")
    print(f"Stima richieste: {len(tasks)} (fino a {len(tasks) + n_yahoo} se ogni ricerca Yahoo ha una pagina 2)")
    if len(tasks) + n_yahoo > REQUEST_WARN:
        print(f"ATTENZIONE: oltre {REQUEST_WARN} richieste, rischio di blocco da parte dei siti.")
    t0 = time.time()

    stats = {p: {"ok": 0, "err": 0, "items": 0, "errs": set()} for p in plats}
    results = {}  # (plat,id) -> item
    total_requests = 0
    failed = []  # (piattaforma, gruppo, query, pagina, stato) delle richieste non andate a buon fine
    _BLOCKED.clear()
    # Un gruppo di worker per sito: i siti si scansionano in parallelo, ma su ciascuno al massimo
    # `--workers` richieste insieme (come prima). Cosi' l'attesa obbligata di PayPay (PACE) non ferma Yahoo e Rakuma.
    with ExitStack() as stack:
        pools = {p: stack.enter_context(ThreadPoolExecutor(max_workers=args.workers)) for p in plats}
        pending = {pools[t[0]].submit(fetch_one, t, args.debug, 1): 1 for t in tasks}
        n = 0
        while pending:
            done, _ = wait(pending, return_when=FIRST_COMPLETED)
            for f in done:
                page = pending.pop(f)
                n += 1
                (pkey, group, query), items, status, size, attempts = f.result()
                total_requests += attempts
                st = stats[pkey]
                if status == 200:
                    st["ok"] += 1
                    st["items"] += len(items)
                    # pagina 2 solo per Yahoo e solo se la pagina 1 era piena
                    if pkey == "yahoo" and needs_next_page(items, page):
                        pending[pools[pkey].submit(fetch_one, (pkey, group, query), args.debug, page + 1)] = page + 1
                else:
                    st["err"] += 1
                    st["errs"].add(str(status))
                    failed.append((pkey, group, query, page, status))
                for it in items:
                    key = (pkey, it["id"])
                    if key not in results:
                        it.update(platform=pkey, found_by=[], query=query)
                        results[key] = it
                    if group not in results[key]["found_by"]:
                        results[key]["found_by"].append(group)
                if n % 40 == 0:
                    print(f"  ...{n}")

    if not any(st["items"] for st in stats.values()):
        # Nessun oggetto letto da nessun sito (es. HTTP 500 su tutto): non toccare report, CSV e seen.json.
        print(f"\nRichieste effettuate: {total_requests}")
        print("ERRORE: nessun risultato da nessun sito. File precedenti NON sovrascritti "
              "(report.html, risultati.csv, seen.json).")
        for p, st in stats.items():
            codes = ", ".join(sorted(st["errs"])) or "nessun errore"
            print(f"  {PLATFORMS[p]['label']}: {st['ok']} ok / {st['err']} errori ({codes})")
        print_failed(failed)
        print("Riprova piu' tardi con meno richieste in parallelo (--workers 2).")
        sys.exit(1)

    reused = merge_previous(results, load_cache(CACHE), stats)
    for p, n_old in reused.items():
        print(f"Risultati precedenti riusati per {PLATFORMS[p]['label']}: {n_old} oggetti "
              f"(sito non scansionato o con errori)")

    gmeta = {g["name"]: g for g in groups}
    items = list(results.values())
    for it in items:
        it["new"] = (it["platform"] + ":" + it["id"]) not in seen
        it["eur"] = ""
        it["verified"] = ""

    # verifica opzionale del titolo reale (solo Yahoo, solo novità)
    if args.verify:
        todo = [i for i in items if i["platform"] == "yahoo" and i["new"]][: args.verify_max]
        print(f"Verifica del titolo reale su {len(todo)} aste nuove...")
        total_requests += len(todo)
        with ThreadPoolExecutor(max_workers=args.workers) as ex:
            for it, real in ex.map(verify_yahoo, todo):
                if real:
                    it["real_title"] = real
                    it["verified"] = "ok" if same_title(real, it["title"]) else "diff"
                    it["title_for_match"] = real
    # assegnazione ai gruppi in base al TITOLO (non alla ricerca che l'ha trovato)
    grouped, unverified, scartati = {}, [], 0
    for it in items:
        title = it.get("title_for_match") or it["title"] or ""
        both = norm(title) + " " + norm(it["title"] or "")
        g = assign_group(groups, title)
        if g is None:
            g0 = gmeta[it["found_by"][0]]
            if any(rx.search(both) for rx in g0["_ex"]):
                scartati += 1
                continue
            if it["price_jpy"] and g0.get("max_price_jpy") and it["price_jpy"] > g0["max_price_jpy"]:
                scartati += 1
                continue
            it["eur"] = round(it["price_jpy"] * JPY_EUR) if it["price_jpy"] else ""
            unverified.append(it)
            continue
        if any(rx.search(both) for rx in g["_ex"]) or (
                it["price_jpy"] and g.get("max_price_jpy") and it["price_jpy"] > g["max_price_jpy"]):
            scartati += 1
            continue
        it["group"] = g["name"]
        it["eur"] = round(it["price_jpy"] * JPY_EUR) if it["price_jpy"] else ""
        grouped.setdefault(g["name"], []).append(it)

    key = lambda r: (not r["new"], r["price_jpy"] or 10**12)
    for lst in grouped.values():
        lst.sort(key=key)
    unverified.sort(key=key)
    order = [g["name"] for g in groups if g["name"] in grouped]
    order.sort(key=lambda n: -sum(r["new"] for r in grouped[n]))  # prima i gruppi con più novità
    n_ok = sum(len(v) for v in grouped.values())
    n_new = sum(r["new"] for v in grouped.values() for r in v)
    now = datetime.now().strftime("%Y-%m-%d %H:%M")

    with OUT_CSV.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["data", "nuovo", "regole_gruppo", "titolo_pagina", "piattaforma", "gruppo", "titolo", "titolo_reale",
                    "prezzo_jpy", "prezzo_eur_circa", "url", "trovato_con"])
        for name in order + ["_"]:
            for r in (grouped.get(name, []) if name != "_" else unverified):
                w.writerow([now, "SI" if r["new"] else "", "OK" if name != "_" else "DA VERIFICARE",
                            {"ok": "uguale", "diff": "DIVERSO"}.get(r.get("verified"), "non controllato"),
                            PLATFORMS[r["platform"]]["label"], name if name != "_" else "", r["title"],
                            r.get("real_title", ""), r["price_jpy"] or "", r["eur"], r["url"],
                            " | ".join(r["found_by"])])

    head_cols = "<tr><th>Nuovo</th><th>Sito</th><th>Cerchio</th><th>Titolo</th><th>Prezzo ¥</th><th>≈ €</th><th>Verif.</th></tr>"
    h = [f"<!doctype html><html lang='it'><head><meta charset='utf-8'><title>Report {VERSION} {esc(now)}</title>"
         "<style>body{font-family:Arial,sans-serif;margin:20px;max-width:1300px}"
         "details{border:1px solid #bbb;border-radius:6px;margin:6px 0}"
         "summary{cursor:pointer;padding:8px 10px;background:#eef2f9;font-weight:bold}"
         "summary small{font-weight:normal;color:#555}details.warn summary{background:#fff3cd}"
         "table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:4px 6px;font-size:13px}"
         "th{background:#1F3864;color:#fff;cursor:pointer}th.asc::after{content:' ▲'}th.desc::after{content:' ▼'}"
         ".new{background:#e6ffe6}.n{color:#c00;font-weight:bold}"
         "button,input{padding:5px 8px;margin-right:6px}</style></head><body>"
         f"<h2>Report {VERSION} {esc(now)}</h2>"
         f"<p>{n_ok} risultati coerenti con le regole di gruppo ({n_new} nuovi"
         f"{' - prima esecuzione: tutto è nuovo' if first_run else ''}); {len(unverified)} da verificare; "
         f"{scartati} scartati dai filtri (usato, prezzo, esclusioni).</p>"
         "<p><button onclick=\"document.querySelectorAll('details').forEach(d=>d.open=true)\">Espandi tutto</button>"
         "<button onclick=\"document.querySelectorAll('details').forEach(d=>d.open=false)\">Comprimi tutto</button>"
         "<input id='q' placeholder='Filtra per testo (es. 17インチ, 114.3)'></p>"
         "<p><small>Controlla sempre l'inserzione prima di agire: i siti possono restituire annunci solo "
         "vagamente correlati alla ricerca. La colonna Verif. mostra ✔ se il titolo reale (aprendo la pagina) "
         "coincide, ≠ se è diverso (solo con --verify).</small></p>"]
    for name in order:
        lst = grouped[name]
        nn = sum(r["new"] for r in lst)
        h.append(f"<details{' open' if nn else ''}><summary>{esc(name)} <small>— {len(lst)} risultati, "
                 f"{nn} nuovi</small></summary><table>{head_cols}" + "".join(row_html(r) for r in lst) + "</table></details>")
    if unverified:
        h.append(f"<details class='warn'><summary>⚠ Da verificare <small>— {len(unverified)} inserzioni il cui "
                 "titolo NON conferma nessun gruppo (marca/modello non trovati nel titolo)</small></summary>"
                 "<table><tr><th>Nuovo</th><th>Sito</th><th>Cerchio</th><th>Titolo</th><th>Prezzo ¥</th><th>≈ €</th>"
                 "<th>Verif.</th><th>Trovato cercando</th></tr>"
                 + "".join(row_html(r, True) for r in unverified) + "</table></details>")
    h.append("<h3>Link manuali (Mercari e storico prezzi Aucfan)</h3><ul>")
    for g in groups:
        q = g["queries"][-1]
        h.append("<li>" + esc(g["name"]) + ": " + " | ".join(
            f"<a href='{esc(fn(q))}' target='_blank'>{esc(k)}</a>" for k, fn in MANUAL_LINKS.items()) + "</li>")
    h.append("</ul><script>const q=document.getElementById('q');q.addEventListener('input',()=>{"
             "const v=q.value.toLowerCase();document.querySelectorAll('details').forEach(d=>{"
             "let any=false;d.querySelectorAll('tr[data-t]').forEach(r=>{const s=!v||r.dataset.t.includes(v);"
             "r.style.display=s?'':'none';if(s)any=true;});if(d.querySelector('tr[data-t]'))"
             "{d.style.display=any?'':'none';if(v&&any)d.open=true;}});});"
             "document.querySelectorAll('th').forEach(th=>th.addEventListener('click',()=>{"
             "const tb=th.closest('table'),i=th.cellIndex,num=/^(Prezzo|≈)/.test(th.textContent),"
             "dir=th.classList.contains('asc')?-1:1;"
             "tb.querySelectorAll('th').forEach(x=>x.classList.remove('asc','desc'));"
             "th.classList.add(dir>0?'asc':'desc');"
             "const val=r=>{const t=r.cells[i].textContent.trim();return num?(t===''?null:parseFloat(t)):t.toLowerCase();};"
             "const rows=[...tb.querySelectorAll('tr[data-t]')].map((r,k)=>[r,val(r),k]);"
             "rows.sort((a,b)=>{const x=a[1],y=b[1];if(x===null||x===''){if(y===null||y==='')return a[2]-b[2];return 1;}"
             "if(y===null||y==='')return -1;const c=num?x-y:x.localeCompare(y);return c?c*dir:a[2]-b[2];});"
             "const body=rows[0]&&rows[0][0].parentNode;rows.forEach(a=>body.appendChild(a[0]));}));"
             "</script></body></html>")
    OUT_HTML.write_text("".join(h), encoding="utf-8")
    # seen.json per ultimo: se CSV/HTML falliscono (es. CSV aperto in Excel) le novità restano NUOVE
    SEEN.write_text(json.dumps(sorted(set(seen) | {f"{k[0]}:{k[1]}" for k in results})), encoding="utf-8")
    new_cache = {}
    for it in items:
        new_cache.setdefault(it["platform"], []).append(
            {k: it[k] for k in ("id", "title", "price_jpy", "url", "found_by", "query") if k in it})
    CACHE.write_text(json.dumps(new_cache, ensure_ascii=False), encoding="utf-8")

    print(f"\nRichieste effettuate: {total_requests}")
    print(f"Fatto in {time.time() - t0:.0f}s. Coerenti: {n_ok} | da verificare: {len(unverified)} | scartati: {scartati}")
    print("Per sito (richieste ok / errori / oggetti letti):")
    for p, st in stats.items():
        flag = "" if st["items"] else "   <-- 0 RISULTATI: guarda la cartella debug/"
        print(f"  {PLATFORMS[p]['label']:16} {st['ok']:4} / {st['err']:4} / {st['items']:6}"
              f"  {('errori: ' + ','.join(sorted(st['errs']))) if st['errs'] else ''}{flag}")
    print_failed(failed)
    news = [r for n_ in order for r in grouped[n_] if r["new"]][:25]
    if news:
        print("\nPrime novità coerenti:")
        for r in news:
            print(f"  [{r['group']}] ¥{r['price_jpy'] or '?'} {r['title'][:70]}")
            print(f"     {r['url']}")
    print(f"\nApri {OUT_HTML.name} nel browser (sezioni a tendina per gruppo); dati in {OUT_CSV.name}.")


if __name__ == "__main__":
    main()
