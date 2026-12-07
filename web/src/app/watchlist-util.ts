import { Group } from './models';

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
 * Controlli di base prima di salvare. Le espressioni regolari NON si controllano qui: sono Python e la
 * sintassi differisce da quella di JavaScript, quindi le verifica il server.
 */
export function validateDraft(d: Draft, otherNames: string[]): string | null {
  const name = d.name.trim();
  if (!name) return 'Il nome del gruppo e obbligatorio.';
  if (otherNames.includes(name)) return 'Esiste gia un gruppo con questo nome.';
  if (!lines(d.queries).length) return 'Serve almeno una ricerca.';
  if (d.maxPrice.trim() && !/^[1-9]\d*$/.test(d.maxPrice.trim()))
    return 'Il prezzo massimo deve essere un intero positivo.';
  if (!lines(d.must).length && !lines(d.any).length)
    return 'Serve almeno una regola in "tutte" o "almeno una".';
  return null;
}
