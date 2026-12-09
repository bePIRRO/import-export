import { Row } from '../../core/models';

export type View = 'coerenti' | 'verificare' | 'tutti';
export type SortKey = 'nuovo' | 'sito' | 'gruppo' | 'titolo' | 'prezzo_jpy' | 'eur';

export interface Filter {
  text: string;
  site: string;
  group: string;
  onlyNew: boolean;
  view: View;
}

export function filterRows(rows: Row[], f: Filter): Row[] {
  const t = f.text.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.view === 'coerenti' && !r.coerente) return false;
    if (f.view === 'verificare' && r.coerente) return false;
    if (f.site && r.sito !== f.site) return false;
    if (f.group && r.gruppo !== f.group) return false;
    if (f.onlyNew && !r.nuovo) return false;
    if (t) {
      const hay = `${r.titolo} ${r.gruppo} ${r.trovato_con.join(' ')}`.toLowerCase();
      if (!hay.includes(t)) return false;
    }
    return true;
  });
}

/** Ordina senza modificare l'input. Prezzi vuoti sempre in fondo; ordine stabile a parita' di chiave. */
export function sortRows<T extends Pick<Row, 'prezzo_jpy' | 'eur'>>(
  rows: T[],
  key: SortKey & keyof T,
  dir: 1 | -1,
): T[] {
  const numeric = key === 'prezzo_jpy' || key === 'eur';
  const indexed = rows.map((r, i) => ({ r, i }));
  indexed.sort((a, b) => {
    const x = a.r[key];
    const y = b.r[key];
    if (numeric) {
      const xn = x as number | null;
      const yn = y as number | null;
      if (xn === null && yn === null) return a.i - b.i;
      if (xn === null) return 1;
      if (yn === null) return -1;
      return xn !== yn ? (xn - yn) * dir : a.i - b.i;
    }
    const xs = String(x).toLowerCase();
    const ys = String(y).toLowerCase();
    const c = xs.localeCompare(ys);
    return c ? c * dir : a.i - b.i;
  });
  return indexed.map((e) => e.r);
}

/** Nomi dei gruppi presenti, prima quelli con piu' novita'. */
export function groupNames(rows: Row[]): string[] {
  const news = new Map<string, number>();
  for (const r of rows) {
    if (!r.gruppo) continue;
    news.set(r.gruppo, (news.get(r.gruppo) ?? 0) + (r.nuovo ? 1 : 0));
  }
  return [...news.keys()].sort((a, b) => news.get(b)! - news.get(a)! || a.localeCompare(b));
}

export function pageOf<T>(
  items: T[],
  page: number,
  size: number,
): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(0, page), pages - 1);
  return { items: items.slice(p * size, p * size + size), page: p, pages };
}
