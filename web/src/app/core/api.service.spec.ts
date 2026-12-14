import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ApiService, DEFAULT_API, isValidApiUrl } from './api.service';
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
