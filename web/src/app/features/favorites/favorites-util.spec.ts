import { Row } from '../../core/models';
import { favKey, parseFavorites, toFavorite } from './favorites-util';

const ROW: Row = {
  nuovo: true,
  coerente: true,
  sito: 'Rakuma',
  gruppo: 'Rays',
  titolo: 'RAYS TE37',
  prezzo_jpy: 50000,
  eur: 300,
  url: 'https://example.com/2',
  trovato_con: ['Rays'],
};

describe('favorites-util', () => {
  it('favKey joins site and url', () => {
    expect(favKey(ROW)).toBe('Rakuma:https://example.com/2');
  });

  it('toFavorite copies fields and stamps the date', () => {
    const f = toFavorite(ROW, new Date('2026-12-09T10:00:00Z'));
    expect(f).toEqual({
      key: 'Rakuma:https://example.com/2',
      saved: '2026-12-09T10:00:00.000Z',
      sito: 'Rakuma',
      gruppo: 'Rays',
      titolo: 'RAYS TE37',
      prezzo_jpy: 50000,
      eur: 300,
      url: 'https://example.com/2',
    });
  });

  it('parseFavorites returns {} for null', () => {
    expect(parseFavorites(null)).toEqual({});
  });

  it('parseFavorites returns {} for invalid JSON', () => {
    expect(parseFavorites('{nope')).toEqual({});
  });

  it('parseFavorites returns {} for non-objects', () => {
    expect(parseFavorites('[1,2]')).toEqual({});
    expect(parseFavorites('"x"')).toEqual({});
    expect(parseFavorites('42')).toEqual({});
  });

  it('parseFavorites drops entries without url', () => {
    const raw = JSON.stringify({
      a: { key: 'a', url: 'https://x/a', sito: 'S', titolo: 'T', gruppo: '', saved: '2026-01-01' },
      b: { key: 'b', sito: 'S' },
      c: { url: 'https://x/c' },
      d: null,
    });
    expect(Object.keys(parseFavorites(raw))).toEqual(['a']);
  });

  it('parseFavorites keeps a null price', () => {
    const raw = JSON.stringify({
      a: { key: 'a', url: 'u', sito: 'S', titolo: 'T', gruppo: '', saved: 's', prezzo_jpy: null, eur: null },
    });
    const f = parseFavorites(raw)['a'];
    expect(f.prezzo_jpy).toBeNull();
    expect(f.eur).toBeNull();
  });
});
