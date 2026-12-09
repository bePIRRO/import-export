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
