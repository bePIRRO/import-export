import { Group } from './models';
import { emptyDraft, fromDraft, toDraft, validateDraft } from './watchlist-util';

const G: Group = {
  name: 'BBS RS-GT',
  queries: ['BBS RS-GT', 'ビービーエス RS-GT'],
  max_price_jpy: 150000,
  must: ['(?<![A-Za-z])BBS(?![A-Za-z])'],
  any: ['RS-GT|RSGT'],
  exclude: ['レプリカ'],
};

describe('watchlist drafts', () => {
  it('round-trips a group through the text draft', () => {
    expect(fromDraft(toDraft(G))).toEqual(G);
  });

  it('omits empty optional fields', () => {
    const g = fromDraft({ ...emptyDraft(), name: 'X', queries: 'a\n\n b ', must: 'M' });
    expect(g).toEqual({ name: 'X', queries: ['a', 'b'], must: ['M'] });
  });

  it('parses the max price as an integer', () => {
    expect(fromDraft({ ...toDraft(G), maxPrice: ' 90000 ' }).max_price_jpy).toBe(90000);
  });
});

describe('validateDraft', () => {
  const ok = toDraft(G);

  it('accepts a complete draft', () => {
    expect(validateDraft(ok, [])).toBeNull();
  });

  it('requires a name that is not already used', () => {
    expect(validateDraft({ ...ok, name: '  ' }, [])).toMatch(/nome/i);
    expect(validateDraft(ok, ['BBS RS-GT'])).toMatch(/gia/i);
  });

  it('requires at least one query', () => {
    expect(validateDraft({ ...ok, queries: ' \n ' }, [])).toMatch(/ricerca/i);
  });

  it('requires a must or any rule', () => {
    expect(validateDraft({ ...ok, must: '', any: '' }, [])).toMatch(/regola/i);
    expect(validateDraft({ ...ok, must: '', any: 'x' }, [])).toBeNull();
  });

  it('rejects a bad price but accepts an empty one', () => {
    expect(validateDraft({ ...ok, maxPrice: 'abc' }, [])).toMatch(/prezzo/i);
    expect(validateDraft({ ...ok, maxPrice: '-5' }, [])).toMatch(/prezzo/i);
    expect(validateDraft({ ...ok, maxPrice: '' }, [])).toBeNull();
  });
});
