import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GH_API, GH_RAW } from './github.config';
import { b64decode, b64encode } from './github-util';
import { GithubService } from './github.service';

describe('GithubService', () => {
  let gh: GithubService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    gh = TestBed.inject(GithubService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const RUNS = `${GH_API}/actions/workflows/run-tracker.yml/runs?per_page=1`;
  // lascia girare le promise del servizio prima di cercare la richiesta successiva
  const tick = () => new Promise<void>((r) => setTimeout(r));

  it('stores and clears the token in localStorage', () => {
    gh.setToken('  github_pat_abc  ');
    expect(gh.token()).toBe('github_pat_abc');
    expect(localStorage.getItem('githubToken')).toBe('github_pat_abc');
    gh.setToken('');
    expect(localStorage.getItem('githubToken')).toBeNull();
  });

  it('reads results from the data branch without sending the token', async () => {
    gh.setToken('secret');
    const p = gh.results();
    const req = http.expectOne((r) => r.url.startsWith(`${GH_RAW}/results.json`));
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ rows: [], updated: null });
    expect(await p).toEqual({ rows: [], updated: null });
  });

  it('sends the token on API calls', async () => {
    gh.setToken('secret');
    const p = gh.status();
    const req = http.expectOne(RUNS);
    expect(req.request.headers.get('Authorization')).toBe('Bearer secret');
    req.flush({ workflow_runs: [] });
    expect((await p).state).toBe('idle');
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

  it('run dispatches the workflow on main with the chosen inputs', async () => {
    gh.setToken('secret');
    const p = gh.run(['paypay', 'rakuma'], 3);
    const req = http.expectOne(`${GH_API}/actions/workflows/run-tracker.yml/dispatches`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      ref: 'main',
      inputs: { platforms: 'paypay,rakuma', workers: '3' },
    });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await p;
  });

  it('run without a token fails before calling GitHub', async () => {
    await expect(gh.run(['yahoo'], 2)).rejects.toMatchObject({
      error: { error: expect.stringMatching(/token/i) },
    });
  });

  it('stop cancels the run that is in progress', async () => {
    gh.setToken('secret');
    const p = gh.stop();
    http.expectOne(RUNS).flush({
      workflow_runs: [
        {
          id: 9,
          status: 'in_progress',
          conclusion: null,
          run_started_at: 'a',
          updated_at: 'b',
          html_url: 'u',
        },
      ],
    });
    await tick();
    const req = http.expectOne(`${GH_API}/actions/runs/9/cancel`);
    expect(req.request.method).toBe('POST');
    req.flush({}, { status: 202, statusText: 'Accepted' });
    await p;
  });

  it('reads the watchlist from main and decodes it', async () => {
    const groups = [{ name: 'ワーク', queries: ['q'], must: ['x'] }];
    const p = gh.watchlist();
    const req = http.expectOne(`${GH_API}/contents/watchlist.json?ref=main`);
    req.flush({ content: b64encode(JSON.stringify(groups)), sha: 'abc' });
    expect(await p).toEqual(groups);
  });

  it('saves the watchlist by committing it with the latest sha', async () => {
    gh.setToken('secret');
    const groups = [{ name: 'G', queries: ['q'], must: ['x'] }];
    const p = gh.putWatchlist(groups);
    http
      .expectOne(`${GH_API}/contents/watchlist.json?ref=main`)
      .flush({ content: b64encode('[]'), sha: 'old-sha' });
    await tick();
    const put = http.expectOne(`${GH_API}/contents/watchlist.json`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.sha).toBe('old-sha');
    expect(put.request.body.branch).toBe('main');
    expect(JSON.parse(b64decode(put.request.body.content))).toEqual(groups);
    put.flush({});
    await p;
  });

  it('saving the watchlist without a token fails before calling GitHub', async () => {
    await expect(gh.putWatchlist([])).rejects.toMatchObject({
      error: { error: expect.stringMatching(/token/i) },
    });
  });
});
