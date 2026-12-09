import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiService } from './core/api.service';
import { App } from './app';
import {
  EDIT_WATCHLIST_URL,
  GH_API,
  GH_PLATFORMS,
  GH_RAW,
  RUN_WORKFLOW_URL,
} from './core/github.config';
import { WORKER_URL_TOKEN } from './core/github.config';
import { provideTestI18n } from './testing';
import { ResultsTable } from './features/results/results-table';
import { RunPanel } from './features/run/run-panel';
import { WatchlistEditor } from './features/watchlist/watchlist-editor';

const RUNS = `${GH_API}/actions/workflows/run-tracker.yml/runs?per_page=1`;
const CONTENTS = `${GH_API}/contents/watchlist.json?ref=main`;
// il controllo di connessione in modalita' GitHub legge un file del branch `data`: non consuma le 60 chiamate/ora dell'API
const HEALTH = (r: { url: string }) => r.url.startsWith(`${GH_RAW}/results.json`);

function setupHosted(worker = '') {
  localStorage.clear();
  localStorage.setItem('trackerMode', 'github');
  localStorage.setItem('githubToken', 'stale'); // un token vecchio nel browser va ignorato
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideTestI18n(),
      { provide: WORKER_URL_TOKEN, useValue: worker },
    ],
  });
  return { api: TestBed.inject(ApiService), http: TestBed.inject(HttpTestingController) };
}

const tick = () => new Promise<void>((r) => setTimeout(r));
const texts = (el: HTMLElement, sel: string) =>
  [...el.querySelectorAll(sel)].map((b) => b.textContent ?? '');

describe('Hosted mode: app shell', () => {
  it('has no token field and no local API address', async () => {
    const { http } = setupHosted();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne(HEALTH).flush({ rows: [], updated: null });
    await tick();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('input[type=password]')).toBeNull();
    expect(el.querySelector('input.token')).toBeNull();
    expect(texts(el, '.conn button').some((t) => t.includes('Salva token'))).toBe(false);
    expect(el.querySelector('header')?.textContent).not.toMatch(/token/i);
    expect(el.textContent).not.toContain('python src/api.py');
    expect(el.textContent).toContain('connesso');
  });

  it('says GitHub is unreachable when the repository cannot be read', async () => {
    const { http } = setupHosted();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http
      .expectOne(HEALTH)
      .flush({ message: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await tick();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('GitHub non raggiungibile');
    expect(text).not.toMatch(/token/i);

    // "Riprova" controlla di nuovo, senza ricaricare la pagina
    const retry = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Riprova'),
    ) as HTMLButtonElement;
    retry.click();
    await tick();
    http.expectOne(HEALTH).flush({ rows: [], updated: null });
    await tick();
    fixture.detectChanges();
    expect(el.textContent).not.toContain('GitHub non raggiungibile');
    expect(el.textContent).toContain('connesso');
  });
});

describe('Hosted mode: run panel', () => {
  async function render() {
    const { api, http } = setupHosted();
    api.connected.set(true);
    api.platforms.set(GH_PLATFORMS);
    const fixture = TestBed.createComponent(RunPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne(RUNS).flush({ workflow_runs: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    return { api, fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  it('has no run controls, only a link to run on GitHub and a refresh button', async () => {
    const { fixture, el } = await render();
    const buttons = texts(el, 'button');
    expect(buttons.some((t) => t.includes('Avvia'))).toBe(false);
    expect(buttons.some((t) => t.includes('Ferma'))).toBe(false);
    expect(buttons.some((t) => t.includes('Prova'))).toBe(false);
    expect(buttons.some((t) => t.includes('Aggiorna stato'))).toBe(true);
    expect(el.querySelector('input[type=checkbox]')).toBeNull();
    expect(el.querySelector('select')).toBeNull();
    const link = [...el.querySelectorAll('a')].find((a) => a.textContent?.includes('Esegui ora'));
    expect(link?.getAttribute('href')).toBe(RUN_WORKFLOW_URL);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
    expect(el.textContent).not.toMatch(/token/i);
    fixture.destroy();
  });

  it('does not poll the GitHub API on its own', async () => {
    const { fixture, http } = await render();
    const tickFn = (fixture.componentInstance as unknown as { tick: () => Promise<void> }).tick;
    await tickFn.call(fixture.componentInstance);
    http.expectNone(RUNS);
    fixture.destroy();
  });

  it('the refresh button reads the status once', async () => {
    const { fixture, http, el } = await render();
    const btn = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Aggiorna stato'),
    ) as HTMLButtonElement;
    btn.click();
    await tick();
    http.expectOne(RUNS).flush({ workflow_runs: [] });
    await fixture.whenStable();
    fixture.destroy();
  });

  it('the refresh button shows the rate-limit message when GitHub refuses', async () => {
    const { fixture, http, el } = await render();
    const btn = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Aggiorna stato'),
    ) as HTMLButtonElement;
    btn.click();
    await tick();
    http.expectOne(RUNS).flush({ message: 'rate limit' }, { status: 403, statusText: 'Forbidden' });
    await tick();
    fixture.detectChanges();
    expect(el.querySelector('.error')?.textContent).toMatch(/riprova/i);
    fixture.destroy();
  });

  it('switching back to local mode brings the run controls back', async () => {
    const { api, fixture, el } = await render();
    api.setMode('local');
    api.connected.set(true);
    fixture.detectChanges();
    expect(texts(el, 'button').some((t) => t.includes('Avvia'))).toBe(true);
    fixture.destroy();
  });
});

describe('Hosted mode: watchlist', () => {
  async function render() {
    const { api, http } = setupHosted();
    api.connected.set(true);
    const fixture = TestBed.createComponent(WatchlistEditor);
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne((r) => r.url.startsWith(CONTENTS)).flush({
      content: btoa(JSON.stringify([{ name: 'BBS RS', queries: ['q'], must: ['x'] }])),
      sha: 'abc',
    });
    await tick();
    await fixture.whenStable();
    fixture.detectChanges();
    return { api, fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the groups read-only, with a link to edit the file on GitHub', async () => {
    const { fixture, el } = await render();
    expect(el.textContent).toContain('BBS RS');
    const buttons = texts(el, 'button');
    expect(buttons.some((t) => t.includes('Nuovo gruppo'))).toBe(false);
    expect(buttons.some((t) => t.includes('Salva'))).toBe(false);
    expect(buttons.some((t) => t.includes('Elimina gruppo'))).toBe(false);
    const link = [...el.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Modifica watchlist.json'),
    );
    expect(link?.getAttribute('href')).toBe(EDIT_WATCHLIST_URL);
    expect(link?.getAttribute('rel')).toContain('noopener');
    (el.querySelector('.list-group button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const fields = [...el.querySelectorAll('form input, form textarea')] as HTMLInputElement[];
    expect(fields.length).toBeGreaterThan(0);
    expect(fields.every((f) => f.disabled)).toBe(true);
    expect(el.querySelector('input[type=password]')).toBeNull();
    expect(el.textContent).toContain('solo da leggere');
    expect(el.textContent).not.toMatch(/token/i);
  });

  it('switching back to local mode brings the edit controls back', async () => {
    const { api, fixture, el } = await render();
    api.setMode('local');
    fixture.detectChanges();
    expect(texts(el, 'button').some((t) => t.includes('Nuovo gruppo'))).toBe(true);
  });
});

describe('Hosted mode: editable watchlist (worker configured)', () => {
  const WORKER = 'https://w.example.workers.dev';

  async function render() {
    const { api, http } = setupHosted(WORKER);
    api.connected.set(true);
    const fixture = TestBed.createComponent(WatchlistEditor);
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne((r) => r.url.startsWith(CONTENTS)).flush({
      content: btoa(JSON.stringify([{ name: 'BBS RS', queries: ['q'], must: ['x'] }])),
      sha: 'abc',
    });
    await tick();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.list-group button') as HTMLButtonElement).click();
    fixture.detectChanges();
    return { api, fixture, http, el };
  }

  const submit = async (fixture: { whenStable(): Promise<unknown> }, el: HTMLElement) => {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    await tick();
  };

  it('is editable and shows the password field', async () => {
    const { el } = await render();
    expect(el.querySelector('input[type=password].form-control')).not.toBeNull();
    const buttons = texts(el, 'button');
    expect(buttons.some((t) => t.includes('Nuovo gruppo'))).toBe(true);
    expect(buttons.some((t) => t.includes('Salva'))).toBe(true);
    expect(buttons.some((t) => t.includes('Dimentica password'))).toBe(true);
    const link = [...el.querySelectorAll('a')].find((a) =>
      a.textContent?.includes('Modifica watchlist.json'),
    );
    expect(link).toBeUndefined();
    const fields = [...el.querySelectorAll('form input, form textarea')] as HTMLInputElement[];
    expect(fields.every((f) => !f.disabled)).toBe(true);
  });

  it('save without a password shows the password-required error and sends nothing', async () => {
    const { fixture, http, el } = await render();
    await submit(fixture, el);
    fixture.detectChanges();
    expect(el.querySelector('.alert-danger')?.textContent).toContain('Inserisci la password');
    http.expectNone((r) => r.method !== 'GET');
    expect((el.querySelector('form input') as HTMLInputElement).value).toBe('BBS RS');
  });

  it('save with a 401 shows the bad-password text, clears the password and keeps the draft', async () => {
    const { api, fixture, http, el } = await render();
    const pw = el.querySelector('input[type=password]') as HTMLInputElement;
    pw.value = 'wrong';
    pw.dispatchEvent(new Event('input'));
    expect(api.watchlistPassword()).toBe('wrong');
    await submit(fixture, el);
    const req = http.expectOne((r) => r.url.startsWith(WORKER));
    req.flush({ error: 'no' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    await tick();
    fixture.detectChanges();
    expect(el.querySelector('.alert-danger')?.textContent).toContain('Password errata');
    expect(api.watchlistPassword()).toBe('');
    expect((el.querySelector('form input') as HTMLInputElement).value).toBe('BBS RS');
  });
});

describe('Hosted mode: results', () => {
  it('reads the results file from the data branch', async () => {
    const { api, http } = setupHosted();
    api.connected.set(true);
    const fixture = TestBed.createComponent(ResultsTable);
    fixture.detectChanges();
    await fixture.whenStable();
    const req = http.expectOne((r) => r.url.startsWith(`${GH_RAW}/results.json`));
    req.flush({
      rows: [
        {
          nuovo: true,
          coerente: true,
          sito: 'Rakuma',
          gruppo: 'G',
          titolo: 'BBS RS',
          prezzo_jpy: 1,
          eur: 1,
          url: 'https://e.com/1',
          trovato_con: [],
          verifica: 'non controllato',
        },
      ],
      updated: '2026-12-07T10:00:00',
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(1);
  });
});
