import { b64decode, toRunStatus, GhRun, RunJson } from './github-util';

const b64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

const run = (o: Partial<GhRun>): GhRun => ({
  id: 42,
  status: 'completed',
  conclusion: 'success',
  run_started_at: '2026-12-07T10:00:00Z',
  updated_at: '2026-12-07T10:15:00Z',
  html_url: 'https://github.com/o/r/actions/runs/42',
  ...o,
});

const runJson = (o: Partial<RunJson> = {}): RunJson => ({
  run_id: '42',
  exit_code: 0,
  finished: '2026-12-07T10:15:00',
  log: ['Fatto in 800s'],
  ...o,
});

describe('base64 helpers', () => {
  it('decodes unicode text (Japanese, accents)', () => {
    const text = JSON.stringify([{ name: 'ワーク エモーション', note: 'è già' }]);
    expect(b64decode(b64(text))).toBe(text);
  });

  it('decodes content with the line breaks GitHub inserts', () => {
    const enc = b64('hello world');
    expect(b64decode(enc.slice(0, 4) + '\n' + enc.slice(4))).toBe('hello world');
  });
});

describe('toRunStatus', () => {
  it('no run yet is idle', () => {
    expect(toRunStatus(undefined, null).state).toBe('idle');
  });

  it('queued and in-progress runs are running', () => {
    expect(toRunStatus(run({ status: 'queued', conclusion: null }), null).state).toBe('running');
    const s = toRunStatus(run({ status: 'in_progress', conclusion: null }), null);
    expect(s.state).toBe('running');
    expect(s.finished).toBeNull();
    expect(s.run_url).toContain('/actions/runs/42');
  });

  it('maps the conclusion of a completed run', () => {
    expect(toRunStatus(run({}), null).state).toBe('done');
    expect(toRunStatus(run({ conclusion: 'failure' }), null).state).toBe('failed');
    expect(toRunStatus(run({ conclusion: 'cancelled' }), null).state).toBe('stopped');
    expect(toRunStatus(run({ conclusion: 'timed_out' }), null).state).toBe('failed');
  });

  it('uses the log of run.json only when it belongs to the same run', () => {
    const same = toRunStatus(run({}), runJson());
    expect(same.log).toEqual(['Fatto in 800s']);
    expect(same.exit_code).toBe(0);
    const other = toRunStatus(run({}), runJson({ run_id: '41' }));
    expect(other.log).toEqual([]);
    expect(other.exit_code).toBeNull();
  });
});
