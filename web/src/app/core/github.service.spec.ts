import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  EDIT_WATCHLIST_URL,
  GH_API,
  GH_RAW,
  RUN_WORKFLOW_URL,
  WORKER_URL_TOKEN,
} from './github.config';
import { GithubService } from './github.service';

const b64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

describe('GithubService', () => {
  let gh: GithubService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('githubToken', 'stale'); // token lasciato da una versione precedente: va ignorato
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WORKER_URL_TOKEN, useValue: 'https://w.example.workers.dev' },
      ],
    });
    gh = TestBed.inject(GithubService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const RUNS = `${GH_API}/actions/workflows/run-tracker.yml/runs?per_page=1`;
  // lascia girare le promise del servizio prima di cercare la richiesta successiva
  const tick = () => new Promise<void>((r) => setTimeout(r));

  it('never sends an Authorization header, even with a stale token in localStorage', async () => {
    const p = gh.status();
    const req = http.expectOne(RUNS);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ workflow_runs: [] });
    expect((await p).state).toBe('idle');
  });

  it('health reads results.json from the data branch and spends no GitHub API call', async () => {
    const p = gh.health();
    http
      .expectOne((r) => r.url.startsWith(`${GH_RAW}/results.json`))
      .flush({ rows: [], updated: null });
    expect(await p).toEqual({
      ok: true,
      platforms: expect.objectContaining({ yahoo: 'Yahoo Auctions' }),
    });
    http.expectNone((r) => r.url.startsWith(GH_API));
  });

  it('exposes only read methods', () => {
    expect('run' in gh).toBe(false);
    expect('stop' in gh).toBe(false);
    expect('setToken' in gh).toBe(false);
    expect('token' in gh).toBe(false);
  });

  it('builds the GitHub links', () => {
    expect(RUN_WORKFLOW_URL).toMatch(
      /^https:\/\/github\.com\/.+\/actions\/workflows\/run-tracker\.yml$/,
    );
    expect(EDIT_WATCHLIST_URL).toMatch(/^https:\/\/github\.com\/.+\/edit\/main\/watchlist\.json$/);
  });

  it('reads results from the data branch without an Authorization header', async () => {
    const p = gh.results();
    const req = http.expectOne((r) => r.url.startsWith(`${GH_RAW}/results.json`));
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ rows: [], updated: null });
    expect(await p).toEqual({ rows: [], updated: null });
  });

  it('status of a finished run adds the log from run.json', async () => {
    const p = gh.status();
    http.expectOne(RUNS).flush({
      workflow_runs: [
        {
          id: 7,
          status: 'completed',
          conclusion: 'success',
          run_started_at: 'a',
          updated_at: 'b',
          html_url: 'u',
        },
      ],
    });
    await tick();
    http
      .expectOne((r) => r.url.startsWith(`${GH_RAW}/run.json`))
      .flush({ run_id: '7', exit_code: 0, finished: 'x', log: ['ok'] });
    const s = await p;
    expect(s.state).toBe('done');
    expect(s.log).toEqual(['ok']);
  });

  it('status of a running run does not fetch run.json', async () => {
    const p = gh.status();
    http.expectOne(RUNS).flush({
      workflow_runs: [
        {
          id: 8,
          status: 'in_progress',
          conclusion: null,
          run_started_at: 'a',
          updated_at: 'b',
          html_url: 'u',
        },
      ],
    });
    expect((await p).state).toBe('running');
  });

  it('reads the watchlist from main and decodes it', async () => {
    const groups = [{ name: 'ワーク', queries: ['q'], must: ['x'] }];
    const p = gh.watchlist();
    const req = http.expectOne((r) =>
      r.url.startsWith(`${GH_API}/contents/watchlist.json?ref=main&t=`),
    );
    req.flush({ content: b64(JSON.stringify(groups)), sha: 'abc1234' });
    expect(await p).toEqual(groups);
  });

  it('saveWatchlist sends bearer password, If-Match sha and JSON body', async () => {
    const groups = [{ name: 'G', queries: ['q'], must: ['x'] }];
    const r = gh.watchlist();
    http
      .expectOne((q) => q.url.startsWith(`${GH_API}/contents/watchlist.json`))
      .flush({ content: b64(JSON.stringify(groups)), sha: 'abc1234' });
    await r;
    const p = gh.saveWatchlist(groups, 'pw');
    const req = http.expectOne('https://w.example.workers.dev/watchlist');
    expect(req.request.method).toBe('PUT');
    expect(req.request.headers.get('Authorization')).toBe('Bearer pw');
    expect(req.request.headers.get('If-Match')).toBe('abc1234');
    expect(req.request.body).toEqual(groups);
    req.flush({ ok: true, sha: 'def5678' });
    await p;
  });

  it('saveWatchlist without a prior read rejects with 409 and sends nothing', async () => {
    await expect(gh.saveWatchlist([], 'pw')).rejects.toMatchObject({ status: 409 });
    http.expectNone('https://w.example.workers.dev/watchlist');
  });
});
