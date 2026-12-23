import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  ApiService,
  DEFAULT_API,
  DEV_MOCK,
  GITHUB_MODE_AVAILABLE,
  MockModeError,
  isValidApiUrl,
} from './api.service';
import { GH_API } from './github.config';
import { provideTestI18n } from '../testing';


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
  it('watchlist read bypasses the GitHub API cache with a timestamp', async () => {
    api.setMode('github');
    const p = api.watchlist();
    const req = http.expectOne((r) => r.url.startsWith(`${GH_API}/contents/watchlist.json`));
    expect(req.request.url).toMatch(/\?ref=main&t=\d+$/);
    req.flush({ content: btoa('[]') });
    await p;
  });

  it('a non-HTTP error shows a generic Italian text, not the engine message', () => {
    expect(api.errorMessage(new SyntaxError('Unexpected token < in JSON'))).toBe(
      'Errore imprevisto. Riprova.',
    );
  });

  it('has no password or worker API any more', () => {
    expect('setPassword' in api).toBe(false);
    expect('watchlistPassword' in api).toBe(false);
    expect('watchlistEditable' in api).toBe(false);
  });
});

describe('ApiService dev mock (ng serve without the local API)', () => {
  function setup(devMock: boolean) {
    localStorage.clear();
    localStorage.setItem('trackerMode', 'local');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestI18n(),
        { provide: DEV_MOCK, useValue: devMock },
      ],
    });
    return { api: TestBed.inject(ApiService), http: TestBed.inject(HttpTestingController) };
  }

  async function unreachable(api: ApiService, http: HttpTestingController) {
    await firstValueFrom(TestBed.inject(TranslocoService).load('it'));
    const p = api.checkHealth();
    http.expectOne(`${DEFAULT_API}/api/health`).error(new ProgressEvent('error'));
    return p;
  }

  it('is off by default in tests: an unreachable API stays disconnected', async () => {
    const { api, http } = setup(false);
    expect(await unreachable(api, http)).toBe(false);
    expect(api.connected()).toBe(false);
    expect(api.mockActive()).toBe(false);
  });

  it('shows mock results and watchlist when the API is unreachable', async () => {
    const { api, http } = setup(true);
    expect(await unreachable(api, http)).toBe(true);
    expect(api.connected()).toBe(true);
    expect(api.mockActive()).toBe(true);
    const r = await api.results();
    expect(r.rows.length).toBeGreaterThan(20);
    expect(r.rows.some((x) => x.nuovo)).toBe(true);
    expect(r.rows.some((x) => !x.coerente)).toBe(true);
    expect((await api.watchlist()).length).toBeGreaterThan(5);
    http.expectNone(() => true);
  });

  it('keeps watchlist edits in memory only', async () => {
    const { api, http } = setup(true);
    await unreachable(api, http);
    const gs = await api.watchlist();
    await api.putWatchlist(gs.slice(1));
    expect((await api.watchlist()).length).toBe(gs.length - 1);
    http.expectNone(() => true);
  });

  it('cannot run, stop or probe with mock data, and says why in Italian', async () => {
    const { api, http } = setup(true);
    await unreachable(api, http);
    for (const act of [() => api.run(['yahoo'], 2), () => api.stop(), () => api.probe('yahoo')]) {
      const e = await Promise.resolve()
        .then(act)
        .catch((x) => x);
      expect(e).toBeInstanceOf(MockModeError);
      expect(api.errorMessage(e)).toMatch(/Dati finti/);
    }
    expect((await api.status()).state).toBe('idle');
    http.expectNone(() => true);
  });

  it('a reachable API wins over the mock', async () => {
    const { api, http } = setup(true);
    await firstValueFrom(TestBed.inject(TranslocoService).load('it'));
    const p = api.checkHealth();
    http.expectOne(`${DEFAULT_API}/api/health`).flush({ ok: true, platforms: { yahoo: 'Y' } });
    await p;
    expect(api.mockActive()).toBe(false);
  });
});

describe('ApiService with a private repository', () => {
  function setupPrivate() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestI18n(),
        { provide: GITHUB_MODE_AVAILABLE, useValue: false },
      ],
    });
    return TestBed.inject(ApiService);
  }

  beforeEach(() => localStorage.clear());

  it('starts in local mode even when github mode was stored earlier', () => {
    localStorage.setItem('trackerMode', 'github');
    expect(setupPrivate().mode()).toBe('local');
  });

  it('refuses to switch to github mode and keeps the local API', () => {
    const api = setupPrivate();
    api.setMode('github');
    expect(api.mode()).toBe('local');
    expect(localStorage.getItem('trackerMode')).not.toBe('github');
  });

  it('keeps github mode available while the repository is public', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestI18n()],
    });
    const api = TestBed.inject(ApiService);
    api.setMode('github');
    expect(api.mode()).toBe('github');
  });
});
