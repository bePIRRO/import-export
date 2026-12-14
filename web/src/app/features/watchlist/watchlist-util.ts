import { OWNER, REPO } from '../../core/github.config';
import { Group } from '../../core/models';

/** Versione "da modulo" di un gruppo: ogni lista e' un testo con un elemento per riga. */
export interface Draft {
  name: string;
  maxPrice: string;
  queries: string;
  must: string;
  any: string;
  exclude: string;
}

export const emptyDraft = (): Draft => ({
  name: '',
  maxPrice: '',
  queries: '',
  must: '',
  any: '',
  exclude: '',
});

const lines = (s: string): string[] =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

export function toDraft(g: Group): Draft {
  return {
    name: g.name,
    maxPrice: g.max_price_jpy ? String(g.max_price_jpy) : '',
    queries: g.queries.join('\n'),
    must: (g.must ?? []).join('\n'),
    any: (g.any ?? []).join('\n'),
    exclude: (g.exclude ?? []).join('\n'),
  };
}

export function fromDraft(d: Draft): Group {
  const g: Group = { name: d.name.trim(), queries: lines(d.queries) };
  const price = parseInt(d.maxPrice.trim(), 10);
  if (price > 0) g.max_price_jpy = price;
  for (const key of ['must', 'any', 'exclude'] as const) {
    const v = lines(d[key]);
    if (v.length) g[key] = v;
  }
  return g;
}

/**
 * Controlli di base prima di salvare: restituisce la chiave di traduzione dell'errore, o null. Le espressioni regolari NON si controllano qui: sono Python e la
 * sintassi differisce da quella di JavaScript, quindi le verifica il server.
 */
export function validateDraft(d: Draft, otherNames: string[]): string | null {
  const name = d.name.trim();
  if (!name) return 'watchlist.error.nameRequired';
  if (otherNames.includes(name)) return 'watchlist.error.nameDuplicate';
  if (!lines(d.queries).length) return 'watchlist.error.queryRequired';
  if (d.maxPrice.trim() && !/^[1-9]\d*$/.test(d.maxPrice.trim()))
    return 'watchlist.error.priceInvalid';
  if (!lines(d.must).length && !lines(d.any).length)
    return 'watchlist.error.ruleRequired';
  return null;
}

/** JSON canonico (chiavi ordinate, senza spazi): lo stesso testo che produce group_hash() in src/apply_watchlist_issue.py. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

/** FNV-1a a 32 bit: impronta del gruppo, per accorgersi che e' cambiato mentre lo si modificava. */
export function groupHash(g: Group): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(canonical(g))) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** Operazione che il workflow apply-watchlist.yml applica a watchlist.json (una per issue). */
export type WatchlistOp =
  | { op: 'upsert'; name: string | null; base: string | null; group: Group }
  | { op: 'delete'; name: string; base: string }
  | { op: 'reorder'; names: string[] };

/** `original` = il gruppo com'era alla lettura (null = gruppo nuovo). */
export const upsertOp = (original: Group | null, group: Group): WatchlistOp => ({
  op: 'upsert',
  name: original ? original.name : null,
  base: original ? groupHash(original) : null,
  group,
});

export const deleteOp = (g: Group): WatchlistOp => ({ op: 'delete', name: g.name, base: groupHash(g) });

export const reorderOp = (groups: Group[]): WatchlistOp => ({ op: 'reorder', names: groups.map((g) => g.name) });

/** Nuova lista con il gruppo `i` spostato di `delta` posti. Non modifica l'originale. */
export function moveGroup(groups: Group[], i: number, delta: number): Group[] {
  const j = i + delta;
  if (i < 0 || i >= groups.length || j < 0 || j >= groups.length) return [...groups];
  const next = [...groups];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Modulo precompilato con una copia del gruppo, con un nome non ancora usato. */
export function duplicateDraft(g: Group, usedNames: string[]): Draft {
  let name = `${g.name} (copia)`;
  for (let n = 2; usedNames.includes(name); n++) name = `${g.name} (copia ${n})`;
  return { ...toDraft(g), name };
}

/** Indici (nella lista originale) dei gruppi il cui nome o una ricerca contiene il testo. */
export function filterGroups(groups: Group[], query: string): number[] {
  const q = query.trim().toLowerCase();
  const all = groups.map((_, i) => i);
  if (!q) return all;
  return all.filter((i) => {
    const g = groups[i];
    return g.name.toLowerCase().includes(q) || g.queries.some((s) => s.toLowerCase().includes(q));
  });
}

export interface RuleResult {
  field: 'must' | 'any' | 'exclude';
  pattern: string;
  /** null = JavaScript non sa leggere questa espressione (sintassi solo Python): non si puo' dire. */
  matched: boolean | null;
}

export interface RuleTest {
  verdict: 'ok' | 'rejected' | 'unknown';
  rules: RuleResult[];
}

/**
 * Prova le regole del modulo su un titolo, come fa il tracker: titolo NFKC, senza maiuscole/minuscole,
 * tutte le `must`, almeno una `any`, nessuna `exclude`. Differenze: il tracker aggiunge al titolo alcune
 * traslitterazioni di marchi e applica anche le esclusioni di base (DEFAULT_EXCLUDE), qui no.
 */
export function testRules(d: Draft, title: string): RuleTest {
  const text = title.normalize('NFKC').replace(/\s+/g, ' ').trim();
  const rules: RuleResult[] = [];
  for (const field of ['must', 'any', 'exclude'] as const) {
    for (const pattern of lines(d[field])) {
      let matched: boolean | null;
      try {
        matched = new RegExp(pattern, 'i').test(text);
      } catch {
        matched = null;
      }
      rules.push({ field, pattern, matched });
    }
  }
  const of = (f: RuleResult['field']) => rules.filter((r) => r.field === f);
  if (!of('must').length && !of('any').length) return { verdict: 'unknown', rules };
  const failed =
    of('must').some((r) => r.matched === false) ||
    (of('any').length > 0 && of('any').every((r) => r.matched === false)) ||
    of('exclude').some((r) => r.matched === true);
  if (failed) return { verdict: 'rejected', rules };
  return { verdict: rules.some((r) => r.matched === null) ? 'unknown' : 'ok', rules };
}

/** Oltre questa lunghezza GitHub rifiuta il link (limite delle richieste, circa 8 KB). */
const MAX_ISSUE_URL = 7500;

const opLabel = (op: WatchlistOp): string =>
  op.op === 'upsert' ? `${op.name === null ? 'nuovo' : 'modifica'} ${op.group.name}` : op.op === 'delete' ? `elimina ${op.name}` : 'riordina i gruppi';

/**
 * Pagina "nuova issue" di GitHub gia' compilata con l'operazione: l'utente la invia da loggato e il workflow
 * apply-watchlist.yml la applica a watchlist.json. Null se il link sarebbe troppo lungo.
 */
export function watchlistIssueUrl(op: WatchlistOp): string | null {
  const title = `watchlist: ${opLabel(op)}`;
  const body =
    "Operazione generata dall'app: invia la issue cosi' com'e', senza modificarla.\n\n```json\n" +
    JSON.stringify(op) +
    '\n```\n';
  const url =
    `https://github.com/${OWNER}/${REPO}/issues/new?title=${encodeURIComponent(title)}` +
    `&body=${encodeURIComponent(body)}`;
  return url.length <= MAX_ISSUE_URL ? url : null;
}
