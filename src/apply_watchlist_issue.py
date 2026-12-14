#!/usr/bin/env python3
"""Applica a watchlist.json un'operazione scritta in una issue GitHub (lo lancia il workflow apply-watchlist.yml).

L'app web, in modalita' GitHub, non ha token: il modulo di modifica apre una issue gia' compilata con un blocco ```json
che descrive UNA operazione sola, e l'utente la invia da loggato. Operazioni:

    {"op": "upsert", "name": <nome attuale o null>, "base": <hash del gruppo o null>, "group": {...}}
    {"op": "delete", "name": <nome>, "base": <hash del gruppo>}
    {"op": "reorder", "names": [<tutti i nomi, nel nuovo ordine>]}

`base` e' l'hash del gruppo com'era quando l'utente ha aperto il modulo: se nel frattempo il gruppo e' cambiato
l'operazione viene rifiutata (stessa idea dell'If-Match del vecchio Worker). Il testo della issue arriva dalla
variabile d'ambiente ISSUE_BODY, mai dentro un comando di shell.

Esito: 0 = applicata (watchlist.json riscritto), 1 = rifiutata (file intatto). In entrambi i casi il testo
del commento per la issue e' in --summary.
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path

import api

BASE = Path(__file__).resolve().parent.parent
WATCHLIST = BASE / "watchlist.json"


class OpError(Exception):
    """Operazione non applicabile: il messaggio e' per l'utente (in italiano)."""


def group_hash(group):
    """FNV-1a a 32 bit del JSON canonico del gruppo. Deve restare identico a groupHash() in watchlist-util.ts."""
    text = json.dumps(group, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    h = 0x811C9DC5
    for byte in text.encode("utf-8"):
        h = ((h ^ byte) * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def parse_issue_body(body):
    m = re.search(r"```json\s*\n(.*?)\n\s*```", body or "", re.S)
    if not m:
        raise OpError("Nella issue non c'e' nessun blocco ```json con l'operazione.")
    try:
        op = json.loads(m.group(1))
    except json.JSONDecodeError as e:
        raise OpError(f"Il JSON dell'operazione non e' valido: {e}.")
    if not isinstance(op, dict):
        raise OpError("L'operazione deve essere un oggetto JSON.")
    return op


def _index(groups, name):
    for i, g in enumerate(groups):
        if g.get("name") == name:
            return i
    return -1


def _find_for_change(groups, op):
    name = op.get("name")
    i = _index(groups, name)
    if i < 0:
        raise OpError(f"Il gruppo '{name}' non esiste piu' nella watchlist.")
    if group_hash(groups[i]) != op.get("base"):
        raise OpError(f"Il gruppo '{name}' e' stato modificato nel frattempo: ricarica l'app e rifai la modifica.")
    return i


def apply_op(groups, op):
    """Ritorna la nuova lista di gruppi (la lista data non viene toccata) o solleva OpError."""
    if not all(isinstance(g, dict) for g in groups):
        raise OpError("watchlist.json contiene un elemento che non e' un gruppo.")
    groups = [dict(g) for g in groups]
    kind = op.get("op")
    if kind == "upsert":
        group = op.get("group")
        if not isinstance(group, dict):
            raise OpError("Manca il gruppo da salvare.")
        new_name = group.get("name")
        if op.get("name") is None:
            if _index(groups, new_name) >= 0:
                raise OpError(f"Il gruppo '{new_name}' esiste gia'.")
            groups.append(group)
            return groups
        i = _find_for_change(groups, op)
        other = _index(groups, new_name)
        if other >= 0 and other != i:
            raise OpError(f"Il gruppo '{new_name}' esiste gia'.")
        groups[i] = group
        return groups
    if kind == "delete":
        del groups[_find_for_change(groups, op)]
        return groups
    if kind == "reorder":
        names = op.get("names")
        current = [g.get("name") for g in groups]
        if (not isinstance(names, list) or not all(isinstance(n, str) for n in names)
                or len(names) != len(set(names)) or sorted(names) != sorted(current)):
            raise OpError("Il nuovo ordine deve contenere esattamente i gruppi attuali, una volta ciascuno.")
        by_name = {g["name"]: g for g in groups}
        return [by_name[n] for n in names]
    raise OpError(f"Tipo di operazione sconosciuto: {kind!r}.")


def check(groups):
    """Messaggio d'errore della validazione di api.py, o None."""
    return api.validate_watchlist(groups)


def describe(op):
    kind = op.get("op")
    if kind == "upsert":
        name = (op.get("group") or {}).get("name")
        return f"Gruppo '{name}' {'aggiunto' if op.get('name') is None else 'aggiornato'}."
    if kind == "delete":
        return f"Gruppo '{op.get('name')}' eliminato."
    return "Ordine dei gruppi aggiornato."


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--watchlist", default=str(WATCHLIST))
    ap.add_argument("--summary", required=True, help="file dove scrivere il commento per la issue")
    args = ap.parse_args(argv)
    wl = Path(args.watchlist)
    summary = Path(args.summary)

    def done(code, text):
        summary.write_text(text, encoding="utf-8")
        print(text)
        return code

    owner = os.environ.get("REPO_OWNER", "")
    author = os.environ.get("ISSUE_AUTHOR", "")
    if not owner or author != owner:
        return done(1, "Rifiutata: la issue non e' stata aperta dal proprietario del repository.")
    try:
        op = parse_issue_body(os.environ.get("ISSUE_BODY", ""))
        new = apply_op(json.loads(wl.read_text(encoding="utf-8")), op)
        err = check(new)
        if err:
            raise OpError(f"La watchlist risultante non e' valida (regex o campi): {err}")
    except OpError as e:
        return done(1, f"Rifiutata: {e}")
    except (KeyError, AttributeError, TypeError) as e:  # operazione con campi del tipo sbagliato
        return done(1, f"Rifiutata: l'operazione e' malformata ({type(e).__name__}).")
    wl.write_text(json.dumps(new, indent=1, ensure_ascii=False), encoding="utf-8")
    return done(0, describe(op))


if __name__ == "__main__":
    sys.exit(main())
