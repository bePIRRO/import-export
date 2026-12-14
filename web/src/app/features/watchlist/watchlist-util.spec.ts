import { Group } from '../../core/models';
import {
  deleteOp,
  watchlistIssueUrl,
  duplicateDraft,
  filterGroups,
  groupHash,
  moveGroup,
  reorderOp,
  testRules,
  upsertOp,
  emptyDraft,
  fromDraft,
  toDraft,
  validateDraft,
} from './watchlist-util';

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
    expect(validateDraft({ ...ok, name: '  ' }, [])).toBe('watchlist.error.nameRequired');
    expect(validateDraft(ok, ['BBS RS-GT'])).toBe('watchlist.error.nameDuplicate');
  });

  it('requires at least one query', () => {
    expect(validateDraft({ ...ok, queries: ' \n ' }, [])).toBe('watchlist.error.queryRequired');
  });

  it('requires a must or any rule', () => {
    expect(validateDraft({ ...ok, must: '', any: '' }, [])).toBe('watchlist.error.ruleRequired');
    expect(validateDraft({ ...ok, must: '', any: 'x' }, [])).toBeNull();
  });

  it('rejects a bad price but accepts an empty one', () => {
    expect(validateDraft({ ...ok, maxPrice: 'abc' }, [])).toBe('watchlist.error.priceInvalid');
    expect(validateDraft({ ...ok, maxPrice: '-5' }, [])).toBe('watchlist.error.priceInvalid');
    expect(validateDraft({ ...ok, maxPrice: '' }, [])).toBeNull();
  });
});

describe('groupHash', () => {
  // Gli stessi valori sono in tests/test_apply_watchlist_issue.py: se divergono, il controllo conflitti del workflow si rompe.
  it('matches the Python implementation', () => {
    expect(groupHash({ name: 'A', queries: ['a'] })).toBe('5cf137f6');
    expect(groupHash({ name: 'ボルク', queries: ['x'] })).toBe('e66e4679');
  });

  it('does not depend on key order', () => {
    expect(groupHash({ queries: ['a'], name: 'A' })).toBe(groupHash({ name: 'A', queries: ['a'] }));
  });
});

describe('operations', () => {
  const A: Group = { name: 'A', queries: ['a'], any: ['a'] };

  it('upsertOp for a new group has no name and no base', () => {
    expect(upsertOp(null, A)).toEqual({ op: 'upsert', name: null, base: null, group: A });
  });

  it('upsertOp for an existing group carries its name and hash', () => {
    const next = { ...A, name: 'A2' };
    expect(upsertOp(A, next)).toEqual({ op: 'upsert', name: 'A', base: groupHash(A), group: next });
  });

  it('deleteOp carries name and hash', () => {
    expect(deleteOp(A)).toEqual({ op: 'delete', name: 'A', base: groupHash(A) });
  });

  it('reorderOp lists the names', () => {
    expect(reorderOp([A, { ...A, name: 'B' }])).toEqual({ op: 'reorder', names: ['A', 'B'] });
  });
});

describe('moveGroup', () => {
  const gs = ['A', 'B', 'C'].map((name) => ({ name, queries: ['x'] }));
  const names = (l: Group[]) => l.map((g) => g.name).join('');

  it('moves up and down', () => {
    expect(names(moveGroup(gs, 1, -1))).toBe('BAC');
    expect(names(moveGroup(gs, 1, 1))).toBe('ACB');
  });

  it('does nothing past the ends and does not mutate', () => {
    expect(names(moveGroup(gs, 0, -1))).toBe('ABC');
    expect(names(moveGroup(gs, 2, 1))).toBe('ABC');
    expect(names(gs)).toBe('ABC');
  });
});

describe('duplicateDraft', () => {
  it('copies the group with a free name', () => {
    expect(duplicateDraft(G, ['BBS RS-GT']).name).toBe('BBS RS-GT (copia)');
    expect(duplicateDraft(G, ['BBS RS-GT', 'BBS RS-GT (copia)']).name).toBe('BBS RS-GT (copia 2)');
  });

  it('keeps every other field', () => {
    expect({ ...duplicateDraft(G, []), name: G.name }).toEqual(toDraft(G));
  });
});

describe('filterGroups', () => {
  const gs: Group[] = [
    { name: 'BBS RS-GT', queries: ['ビービーエス'] },
    { name: 'Work Emotion', queries: ['work emotion cr'] },
  ];

  it('returns every index for an empty query', () => {
    expect(filterGroups(gs, '  ')).toEqual([0, 1]);
  });

  it('matches the name or a query, ignoring case and keeping original indexes', () => {
    expect(filterGroups(gs, 'emotion')).toEqual([1]);
    expect(filterGroups(gs, 'bbs')).toEqual([0]);
    expect(filterGroups(gs, 'ビービー')).toEqual([0]);
    expect(filterGroups(gs, 'zzz')).toEqual([]);
  });
});

describe('testRules', () => {
  const d = { ...emptyDraft(), name: 'X', queries: 'q', must: 'BBS', any: 'RS-GT|RSGT', exclude: 'レプリカ' };

  it('accepts a title that satisfies every rule (case-insensitive, NFKC)', () => {
    const r = testRules(d, 'ＢＢＳ rs-gt 18inch');
    expect(r.verdict).toBe('ok');
    expect(r.rules.every((x) => x.matched !== null)).toBe(true);
  });

  it('rejects when a must rule does not match', () => {
    const r = testRules(d, 'Work RS-GT');
    expect(r.verdict).toBe('rejected');
    expect(r.rules.find((x) => x.field === 'must')?.matched).toBe(false);
  });

  it('rejects when no any rule matches', () => {
    expect(testRules(d, 'BBS LM').verdict).toBe('rejected');
  });

  it('rejects when an exclude rule matches', () => {
    const r = testRules(d, 'BBS RS-GT レプリカ');
    expect(r.verdict).toBe('rejected');
    expect(r.rules.find((x) => x.field === 'exclude')?.matched).toBe(true);
  });

  it('reports a regex JavaScript cannot read as unknown, not as a failure', () => {
    const r = testRules({ ...d, must: '(?i)BBS' }, 'BBS RS-GT');
    expect(r.rules.find((x) => x.field === 'must')?.matched).toBeNull();
    expect(r.verdict).toBe('unknown');
  });

  it('is unknown with no rules at all', () => {
    expect(testRules({ ...d, must: '', any: '', exclude: '' }, 'BBS').verdict).toBe('unknown');
  });
});

describe('watchlistIssueUrl', () => {
  const A: Group = { name: 'ボルク A', queries: ['a'], any: ['a'] };

  it('opens a new issue of the repo whose title starts with "watchlist:"', () => {
    const u = new URL(watchlistIssueUrl(upsertOp(null, A))!);
    expect(u.origin + u.pathname).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/new$/);
    expect(u.searchParams.get('title')).toMatch(/^watchlist: /);
    expect(u.searchParams.get('title')).toContain('ボルク A');
  });

  it('carries the operation as a ```json block the workflow can parse back', () => {
    const op = deleteOp(A);
    const body = new URL(watchlistIssueUrl(op)!).searchParams.get('body')!;
    const m = /```json\n([\s\S]*?)\n```/.exec(body);
    expect(JSON.parse(m![1])).toEqual(op);
  });

  it('returns null when the link would be too long for GitHub', () => {
    const big: Group = { name: 'Big', queries: Array.from({ length: 400 }, (_, i) => `query numero ${i}`), any: ['a'] };
    expect(watchlistIssueUrl(upsertOp(null, big))).toBeNull();
  });
});
