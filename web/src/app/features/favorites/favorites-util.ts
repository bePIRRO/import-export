import { Row } from '../../core/models';

export interface Favorite {
  key: string;
  /** Data ISO del salvataggio. */
  saved: string;
  sito: string;
  gruppo: string;
  titolo: string;
  prezzo_jpy: number | null;
  eur: number | null;
  url: string;
}

export function favKey(r: Pick<Row, 'sito' | 'url'>): string {
  return `${r.sito}:${r.url}`;
}

export function toFavorite(r: Row, now: Date): Favorite {
  return {
    key: favKey(r),
    saved: now.toISOString(),
    sito: r.sito,
    gruppo: r.gruppo,
    titolo: r.titolo,
    prezzo_jpy: r.prezzo_jpy,
    eur: r.eur,
    url: r.url,
  };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);

/** Legge il JSON salvato nel browser; tollera null, JSON rotto, non-oggetti e voci senza key/url. */
export function parseFavorites(raw: string | null): Record<string, Favorite> {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
  const out: Record<string, Favorite> = {};
  for (const v of Object.values(data as Record<string, unknown>)) {
    if (typeof v !== 'object' || v === null) continue;
    const e = v as Record<string, unknown>;
    const key = str(e['key']);
    const url = str(e['url']);
    if (!key || !url) continue;
    out[key] = {
      key,
      saved: str(e['saved']),
      sito: str(e['sito']),
      gruppo: str(e['gruppo']),
      titolo: str(e['titolo']),
      prezzo_jpy: num(e['prezzo_jpy']),
      eur: num(e['eur']),
      url,
    };
  }
  return out;
}
