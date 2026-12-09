import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService, DEFAULT_API, PasswordRequiredError, isValidApiUrl } from './api.service';
import { GH_API, WORKER_URL_TOKEN } from './github.config';
import { WorkerError } from './github.service';
import { provideTestI18n } from '../testing';

const WORKER = 'https://w.example.workers.dev';

describe('ApiService', () => {
  let api: ApiService;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestI18n(),
        { provide: WORKER_URL_TOKEN, useValue: WORKER },
      ],
    });
    api = TestBed.inject(ApiService);
    http = TestBed.inject(HttpTestingController);
    await firstValueFrom(TestBed.inject(TranslocoService).load('it'));
  });

  afterEach(() => http.verify());

  it('defaults to the local API address', () => {
    expect(api.baseUrl()).toBe(DEFAULT_API);
  });

  it('only accepts local http addresses', () => {
    expect(isValidApiUrl('http://127.0.0.1:8765')).toBe(true);
    expect(isValidApiUrl('http://localhost:9000/')).toBe(true);
    expect(isValidApiUrl('https://evil.example')).toBe(false);
    expect(isValidApiUrl('http://127.0.0.1.evil.example')).toBe(false);
    expect(isValidApiUrl('http://192.168.1.5:8765')).toBe(false);
  });

  it('setBaseUrl normalises, stores and rejects bad addresses', () => {
    expect(api.setBaseUrl('http://localhost:9000/')).toBeNull();
    expect(api.baseUrl()).toBe('http://localhost:9000');
    expect(localStorage.getItem('trackerApiUrl')).toBe('http://localhost:9000');
    expect(api.setBaseUrl('https://evil.example')).toMatch(/locale/i);
    expect(api.baseUrl()).toBe('http://localhost:9000');
  });

  it('health marks the API as connected and stores the platforms', async () => {
    const p = api.checkHealth();
    http
      .expectOne(`${DEFAULT_API}/api/health`)
      .flush({ ok: true, platforms: { yahoo: 'Yahoo Auctions' } });
    await p;
    expect(api.connected()).toBe(true);
    expect(api.platforms()).toEqual({ yahoo: 'Yahoo Auctions' });
  });

  it('health marks the API as disconnected on a network error', async () => {
    const p = api.checkHealth();
    http.expectOne(`${DEFAULT_API}/api/health`).error(new ProgressEvent('error'));
    await p;
    expect(api.connected()).toBe(false);
  });

  it('run posts platforms and workers', async () => {
    const p = api.run(['paypay', 'rakuma'], 2);
    const req = http.expectOne(`${DEFAULT_API}/api/run`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ platforms: ['paypay', 'rakuma'], workers: 2 });
    req.flush({ started: true, workers: 2 }, { status: 202, statusText: 'Accepted' });
    await p;
  });

  it('putWatchlist sends the whole list with PUT', async () => {
    const groups = [{ name: 'G', queries: ['q'], must: ['x'] }];
    const p = api.putWatchlist(groups);
    const req = http.expectOne(`${DEFAULT_API}/api/watchlist`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(groups);
    req.flush({ ok: true, groups: 1 });
    await p;
  });

  it('errorMessage prefers the server message', () => {
    const e = { error: { error: 'Un giro e gia in corso.' }, status: 409 };
    expect(api.errorMessage(e)).toBe('Un giro e gia in corso.');
    expect(api.errorMessage({ status: 0 })).toMatch(/non raggiungibile/i);
  });

  it('errorMessage in github mode never mentions a token', () => {
    api.setMode('github');
    for (const status of [401, 403, 404, 429]) {
      expect(api.errorMessage({ status })).not.toMatch(/token/i);
    }
    expect(api.errorMessage({ status: 403 })).toMatch(/riprova/i);
    expect(api.errorMessage({ status: 0 })).toMatch(/GitHub non raggiungibile/);
  });

  it('readOnly follows the mode', () => {
    api.setMode('local');
    expect(api.readOnly()).toBe(false);
    api.setMode('github');
    expect(api.readOnly()).toBe(true);
  });

  it('has no token API', () => {
    expect('setGithubToken' in api).toBe(false);
    expect('githubToken' in api).toBe(false);
  });

  const groups = [{ name: 'G', queries: ['q'], must: ['x'] }];
  const tick = () => new Promise<void>((r) => setTimeout(r));

  const SHA = '0123456789abcdef0123456789abcdef01234567';
  /** Legge la watchlist come fa l'editor: il servizio ne ricorda lo sha per il salvataggio. */
  async function loadWatchlist(): Promise<void> {
    api.setMode('github');
    const p = api.watchlist();
    http
      .expectOne((r) => r.url.startsWith(`${GH_API}/contents/watchlist.json`))
      .flush({ content: btoa(JSON.stringify(groups)), sha: SHA });
    await p;
  }

  it('putWatchlist in github mode calls the worker with the stored password and the sha', async () => {
    await loadWatchlist();
    api.setPassword('pw');
    expect(localStorage.getItem('trackerWatchlistPassword')).toBe('pw');
    const p = api.putWatchlist(groups);
    const req = http.expectOne(`${WORKER}/watchlist`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.headers.get('Authorization')).toBe('Bearer pw');
    expect(req.request.headers.get('If-Match')).toBe(SHA);
    req.flush({ ok: true, sha: 'f'.repeat(40) });
    await p;
  });

  it('putWatchlist without a stored password rejects with the password-required text and makes no request', async () => {
    await loadWatchlist();
    const e = await api.putWatchlist(groups).catch((x) => x);
    expect(e).toBeInstanceOf(PasswordRequiredError);
    expect(api.errorMessage(e)).toMatch(/password/i);
    http.expectNone(`${WORKER}/watchlist`);
  });

  it('putWatchlist before the watchlist was read is a conflict and makes no request', async () => {
    api.setMode('github');
    api.setPassword('pw');
    const e = await api.putWatchlist(groups).catch((x) => x);
    expect((e as WorkerError).status).toBe(409);
    http.expectNone(`${WORKER}/watchlist`);
  });

  it('watchlist read bypasses the GitHub API cache with a timestamp', async () => {
    api.setMode('github');
    const p = api.watchlist();
    const req = http.expectOne((r) => r.url.startsWith(`${GH_API}/contents/watchlist.json`));
    expect(req.request.url).toMatch(/\?ref=main&t=\d+$/);
    req.flush({ content: btoa('[]'), sha: SHA });
    await p;
  });

  it('a second save uses the sha returned by the first', async () => {
    await loadWatchlist();
    api.setPassword('pw');
    const NEW = 'f'.repeat(40);
    const p1 = api.putWatchlist(groups);
    http.expectOne(`${WORKER}/watchlist`).flush({ ok: true, sha: NEW });
    await p1;
    const p2 = api.putWatchlist(groups);
    const req = http.expectOne(`${WORKER}/watchlist`);
    expect(req.request.headers.get('If-Match')).toBe(NEW);
    req.flush({ ok: true, sha: null });
    await p2;
  });

  it('watchlistPassword is read-only', () => {
    expect('set' in api.watchlistPassword).toBe(false);
  });

  it('watchlistEditable is true locally and in github mode with a worker url', () => {
    expect(api.watchlistEditable()).toBe(true);
    api.setMode('github');
    expect(api.watchlistEditable()).toBe(true);
  });

  it('401 from the worker clears the stored password and errorMessage is the bad-password text', async () => {
    await loadWatchlist();
    api.setPassword('pw');
    const p = api.putWatchlist(groups);
    http
      .expectOne(`${WORKER}/watchlist`)
      .flush({ error: 'no' }, { status: 401, statusText: 'Unauthorized' });
    const e = await p.catch((x) => x);
    expect(e).toBeInstanceOf(WorkerError);
    expect(api.watchlistPassword()).toBe('');
    expect(localStorage.getItem('trackerWatchlistPassword')).toBeNull();
    expect(api.errorMessage(e)).toMatch(/password/i);
  });

  it('network error from the worker maps to the worker-unreachable text', async () => {
    await loadWatchlist();
    api.setPassword('pw');
    const p = api.putWatchlist(groups).catch((x) => x);
    await tick();
    http.expectOne(`${WORKER}/watchlist`).error(new ProgressEvent('error'));
    const e = await p;
    expect((e as WorkerError).status).toBe(0);
    expect(api.errorMessage(e)).toMatch(/servizio di salvataggio/i);
  });

  it('409 from the worker maps to the conflict text', async () => {
    await loadWatchlist();
    api.setPassword('pw');
    const p = api.putWatchlist(groups).catch((x) => x);
    http.expectOne(`${WORKER}/watchlist`).flush({}, { status: 409, statusText: 'Conflict' });
    expect(api.errorMessage(await p)).toMatch(/modificat/i);
  });

  it('worker errors are shown in Italian, never the raw English server text', async () => {
    const cases: Array<[number, RegExp]> = [
      [400, /rifiutato/i],
      [413, /rifiutato/i],
      [422, /rifiutato/i],
      [500, /configurato/i],
      [502, /GitHub/],
    ];
    for (const [status, expected] of cases) {
      await loadWatchlist();
      api.setPassword('pw');
      const p = api.putWatchlist(groups).catch((x) => x);
      http
        .expectOne(`${WORKER}/watchlist`)
        .flush({ error: 'Server is not configured.' }, { status, statusText: 'x' });
      const msg = api.errorMessage(await p);
      expect(msg, String(status)).toMatch(expected);
      expect(msg, String(status)).not.toMatch(/Server is not|failed/i);
    }
  });

  it('a non-HTTP error shows a generic Italian text, not the engine message', () => {
    expect(api.errorMessage(new SyntaxError('Unexpected token < in JSON'))).toBe(
      'Errore imprevisto. Riprova.',
    );
  });

  it('forgetPassword clears the password', () => {
    api.setPassword('pw');
    api.forgetPassword();
    expect(api.watchlistPassword()).toBe('');
    expect(localStorage.getItem('trackerWatchlistPassword')).toBeNull();
  });
});

describe('ApiService without a worker url', () => {
  it('watchlistEditable is false in github mode', () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestI18n(),
        { provide: WORKER_URL_TOKEN, useValue: '' },
      ],
    });
    const api = TestBed.inject(ApiService);
    api.setMode('github');
    expect(api.watchlistEditable()).toBe(false);
    api.setMode('local');
    expect(api.watchlistEditable()).toBe(true);
  });
});
