import { Row } from '../../core/models';
import { filterRows, groupNames, pageOf, sortRows } from './results-util';

const row = (o: Partial<Row>): Row => ({
  nuovo: false,
  coerente: true,
  sito: 'Yahoo Auctions',
  gruppo: 'G1',
  titolo: 'titolo',
  prezzo_jpy: 1000,
  eur: 6,
  url: 'https://example.com/x',
  trovato_con: [],
  verifica: 'non controllato',
  ...o,
});

const ROWS: Row[] = [
  row({ titolo: 'BBS RS 17インチ', gruppo: 'BBS RS', prezzo_jpy: 30000, nuovo: true }),
  row({ titolo: 'RAYS TE37', gruppo: 'Rays', prezzo_jpy: null, sito: 'Rakuma' }),
  row({
    titolo: 'Cerchio x',
    gruppo: '',
    coerente: false,
    prezzo_jpy: 500,
    trovato_con: ['BBS RS'],
  }),
  row({ titolo: 'WORK EMOTION', gruppo: 'Work', prezzo_jpy: 12000, sito: 'PayPayフリマ' }),
];

describe('filterRows', () => {
  const base = { text: '', site: '', group: '', onlyNew: false, view: 'tutti' as const };

  it('returns everything with the neutral filter', () => {
    expect(filterRows(ROWS, base).length).toBe(4);
  });

  it('views split coherent and to-verify rows', () => {
    expect(filterRows(ROWS, { ...base, view: 'coerenti' }).length).toBe(3);
    expect(filterRows(ROWS, { ...base, view: 'verificare' }).map((r) => r.titolo)).toEqual([
      'Cerchio x',
    ]);
  });

  it('text matches title, group and found-by, case-insensitively', () => {
    expect(filterRows(ROWS, { ...base, text: 'bbs' }).map((r) => r.titolo)).toEqual([
      'BBS RS 17インチ',
      'Cerchio x',
    ]);
    expect(filterRows(ROWS, { ...base, text: '17インチ' }).length).toBe(1);
  });

  it('filters by site, group and new-only', () => {
    expect(filterRows(ROWS, { ...base, site: 'Rakuma' }).length).toBe(1);
    expect(filterRows(ROWS, { ...base, group: 'Work' }).length).toBe(1);
    expect(filterRows(ROWS, { ...base, onlyNew: true }).length).toBe(1);
  });
});

describe('sortRows', () => {
  it('sorts numbers ascending with empty prices last, in both directions', () => {
    expect(sortRows(ROWS, 'prezzo_jpy', 1).map((r) => r.prezzo_jpy)).toEqual([
      500,
      12000,
      30000,
      null,
    ]);
    expect(sortRows(ROWS, 'prezzo_jpy', -1).map((r) => r.prezzo_jpy)).toEqual([
      30000,
      12000,
      500,
      null,
    ]);
  });

  it('sorts text case-insensitively and does not mutate the input', () => {
    const copy = [...ROWS];
    expect(sortRows(ROWS, 'titolo', 1).map((r) => r.titolo)).toEqual([
      'BBS RS 17インチ',
      'Cerchio x',
      'RAYS TE37',
      'WORK EMOTION',
    ]);
    expect(ROWS).toEqual(copy);
  });

  it('is stable for equal keys', () => {
    const a = row({ titolo: 'a', prezzo_jpy: 1 });
    const b = row({ titolo: 'b', prezzo_jpy: 1 });
    expect(sortRows([a, b], 'prezzo_jpy', 1)).toEqual([a, b]);
  });
});

describe('groupNames', () => {
  it('lists distinct non-empty groups, most new items first', () => {
    const rows = [
      row({ gruppo: 'A', nuovo: false }),
      row({ gruppo: 'B', nuovo: true }),
      row({ gruppo: 'B', nuovo: true }),
      row({ gruppo: '', coerente: false }),
    ];
    expect(groupNames(rows)).toEqual(['B', 'A']);
  });
});

describe('pageOf', () => {
  it('slices and clamps the page', () => {
    const items = Array.from({ length: 250 }, (_, i) => i);
    expect(pageOf(items, 0, 100).items.length).toBe(100);
    expect(pageOf(items, 2, 100)).toEqual({ items: items.slice(200), page: 2, pages: 3 });
    expect(pageOf(items, 99, 100).page).toBe(2);
    expect(pageOf([], 0, 100)).toEqual({ items: [], page: 0, pages: 1 });
  });
});
