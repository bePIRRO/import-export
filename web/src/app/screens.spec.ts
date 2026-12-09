import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiService, DEFAULT_API } from './core/api.service';
import { App } from './app';
import { provideTestI18n } from './testing';
import { Favorites } from './features/favorites/favorites';
import { FavoritesService } from './features/favorites/favorites.service';
import { ResultsTable } from './features/results/results-table';
import { RunPanel } from './features/run/run-panel';
import { WatchlistEditor } from './features/watchlist/watchlist-editor';

const ROWS = [
  {
    nuovo: true,
    coerente: true,
    sito: 'Yahoo Auctions',
    gruppo: 'BBS RS',
    titolo: 'BBS RS 17インチ',
    prezzo_jpy: 30000,
    eur: 180,
    url: 'https://example.com/1',
    trovato_con: ['BBS RS'],
    verifica: 'non controllato',
  },
  {
    nuovo: false,
    coerente: true,
    sito: 'Rakuma',
    gruppo: 'Rays',
    titolo: 'RAYS TE37',
    prezzo_jpy: 50000,
    eur: 300,
    url: 'https://example.com/2',
    trovato_con: ['Rays'],
    verifica: 'non controllato',
  },
  {
    nuovo: false,
    coerente: false,
    sito: 'Rakuma',
    gruppo: '',
    titolo: 'Cerchio sconosciuto',
    prezzo_jpy: null,
    eur: null,
    url: 'https://example.com/3',
    trovato_con: ['Rays'],
    verifica: 'non controllato',
  },
];

function setup() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideTestI18n()],
  });
  return { api: TestBed.inject(ApiService), http: TestBed.inject(HttpTestingController) };
}

describe('App shell', () => {
  it('shell shows translated tab labels', async () => {
    const { http } = setup();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne(`${DEFAULT_API}/api/health`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    const nav = (fixture.nativeElement as HTMLElement).querySelector('nav')?.textContent ?? '';
    expect(nav).toContain('Esegui');
    expect(nav).toContain('Risultati');
    expect(nav).toContain('Watchlist');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('nav.nav-pills')).not.toBeNull();
    expect(el.querySelector('.badge.text-bg-danger')).not.toBeNull();
  });

  it('shows the "how to start the API" help when the API is unreachable', async () => {
    const { http } = setup();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne(`${DEFAULT_API}/api/health`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('API locale non raggiungibile');
    expect(text).toContain('python src/api.py');
  });

  it('hides the help once connected', async () => {
    const { http } = setup();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http
      .expectOne(`${DEFAULT_API}/api/health`)
      .flush({ ok: true, platforms: { yahoo: 'Yahoo Auctions' } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'API locale non raggiungibile',
    );
  });

  it('rejects a non-local API address without calling it', () => {
    const { api } = setup();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('.conn input') as HTMLInputElement;
    input.value = 'https://evil.example';
    input.dispatchEvent(new Event('input'));
    (el.querySelector('.conn button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.textContent).toContain('locale');
    expect(api.baseUrl()).toBe(DEFAULT_API);
  });
});

describe('RunPanel', () => {
  async function render() {
    const { api, http } = setup();
    api.platforms.set({ yahoo: 'Yahoo Auctions' });
    api.connected.set(true);
    const fixture = TestBed.createComponent(RunPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    return { api, http, fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('run panel shows the translated state label', async () => {
    const { http, fixture, el } = await render();
    http.expectOne(`${DEFAULT_API}/api/status`).flush({
      state: 'done',
      platforms: [],
      workers: 2,
      started: null,
      finished: null,
      exit_code: 0,
      progress: { done: 0, total: 0 },
      log: ['riga uno'],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('finito');
    const pre = el.querySelector('pre');
    expect(pre?.classList.contains('text-body')).toBe(true);
    expect(pre?.classList.contains('bg-body-tertiary')).toBe(true);
    expect(el.querySelector('.card')).not.toBeNull();
    expect(el.querySelector('button.btn-primary')).not.toBeNull();
    fixture.destroy();
  });

  it('run panel probe result is translated', async () => {
    const { http, fixture, el } = await render();
    http.expectOne(`${DEFAULT_API}/api/status`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    const probeBtn = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Prova'),
    ) as HTMLButtonElement;
    probeBtn.click();
    await fixture.whenStable();
    http.expectOne(`${DEFAULT_API}/api/probe`).flush({ platform: 'yahoo', status: 200, items: 5 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('OK (HTTP 200, 5 oggetti)');
    fixture.destroy();
  });
});

describe('ResultsTable', () => {
  async function render() {
    const { api, http } = setup();
    api.connected.set(true);
    const fixture = TestBed.createComponent(ResultsTable);
    fixture.detectChanges();
    await fixture.whenStable();
    http
      .expectOne(`${DEFAULT_API}/api/results`)
      .flush({ rows: ROWS, updated: '2026-12-07T10:00:00' });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows coherent rows by default and marks the new one', async () => {
    const { el } = await render();
    const rows = el.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].classList.contains('table-success')).toBe(true); // i nuovi vengono prima
    expect(rows[0].textContent).toContain('NUOVO');
    expect(el.textContent).toContain('2 risultati (1 nuovi)');
  });

  it('the text filter narrows the table', async () => {
    const { fixture, el } = await render();
    const input = el.querySelector('input[type=search]') as HTMLInputElement;
    input.value = 'te37';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
    expect(el.querySelector('tbody')?.textContent).toContain('RAYS TE37');
  });

  it('results table has no Verif. column', async () => {
    const { el } = await render();
    const heads = [...el.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(heads.slice(0, 6)).toEqual(['Nuovo ▼', 'Sito', 'Cerchio', 'Titolo', 'Prezzo ¥', '≈ €']);
    expect(heads.length).toBe(7);
    expect(heads.join('|')).not.toContain('Verif.');
    expect(el.querySelector('table.table.table-hover.align-middle')).not.toBeNull();
    expect(el.querySelector('.table-responsive')).not.toBeNull();
    expect(el.querySelector('tbody .badge.text-bg-success')?.textContent).toContain('NUOVO');
  });

  it('empty row text is translated', async () => {
    const { fixture, el } = await render();
    const input = el.querySelector('input[type=search]') as HTMLInputElement;
    input.value = 'zzzz-nessuno';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('tbody')?.textContent).toContain('Nessun risultato.');
    expect(el.textContent).toContain('Pagina 1 di 1');
  });

  it('null price renders an empty cell', async () => {
    const { fixture, el } = await render();
    const sel = el.querySelector('select') as HTMLSelectElement;
    sel.value = 'tutti';
    sel.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    const row = [...el.querySelectorAll('tbody tr')].find((tr) =>
      tr.textContent?.includes('Cerchio sconosciuto'),
    ) as HTMLElement;
    const cells = row.querySelectorAll('td');
    expect(cells[4].textContent?.trim()).toBe('');
    expect(cells[5].textContent?.trim()).toBe('');
  });

  it('links open in a new tab without leaking the opener', async () => {
    const { el } = await render();
    const a = el.querySelector('tbody a') as HTMLAnchorElement;
    expect(a.target).toBe('_blank');
    expect(a.rel).toContain('noopener');
  });
});

describe('Favorites', () => {
  async function renderTable() {
    const { api, http } = setup();
    api.connected.set(true);
    const fixture = TestBed.createComponent(ResultsTable);
    fixture.detectChanges();
    await fixture.whenStable();
    http
      .expectOne(`${DEFAULT_API}/api/results`)
      .flush({ rows: ROWS, updated: '2026-12-07T10:00:00' });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  async function renderFavorites() {
    const { api, http } = setup();
    api.connected.set(true);
    return { api, http };
  }

  it('star click adds a favorite and the Preferiti tab lists it', async () => {
    const { fixture, el } = await renderTable();
    const star = el.querySelector('tbody button.btn.btn-link') as HTMLButtonElement;
    expect(star.getAttribute('aria-pressed')).toBe('false');
    expect(star.getAttribute('aria-label')).toBe('Aggiungi ai preferiti');
    star.click();
    fixture.detectChanges();
    expect(star.getAttribute('aria-pressed')).toBe('true');
    expect(star.getAttribute('aria-label')).toBe('Togli dai preferiti');
    expect(star.querySelector('svg')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem('favorites') ?? '{}')).toHaveProperty(
      'Yahoo Auctions:https://example.com/1',
    );

    const fav = TestBed.createComponent(Favorites);
    fav.detectChanges();
    await fav.whenStable();
    TestBed.inject(HttpTestingController)
      .expectOne(`${DEFAULT_API}/api/results`)
      .flush({ rows: ROWS, updated: null });
    await fav.whenStable();
    fav.detectChanges();
    const fel = fav.nativeElement as HTMLElement;
    expect(fel.querySelectorAll('tbody tr').length).toBe(1);
    expect(fel.querySelector('tbody')?.textContent).toContain('BBS RS 17インチ');
    expect(fel.querySelector('.badge.text-bg-warning')).toBeNull();
    expect(fel.textContent).toContain('solo in questo browser');
  });

  it('clicking the star again removes it', async () => {
    const { fixture, el } = await renderTable();
    const star = el.querySelector('tbody button.btn.btn-link') as HTMLButtonElement;
    star.click();
    fixture.detectChanges();
    star.click();
    fixture.detectChanges();
    expect(star.getAttribute('aria-pressed')).toBe('false');
    expect(TestBed.inject(FavoritesService).items().length).toBe(0);
  });

  it('favorite missing from latest results shows the gone badge', async () => {
    const { api, http } = await renderFavorites();
    TestBed.inject(FavoritesService).toggle({
      ...ROWS[0],
      url: 'https://example.com/gone',
    });
    const fav = TestBed.createComponent(Favorites);
    fav.detectChanges();
    await fav.whenStable();
    http.expectOne(`${DEFAULT_API}/api/results`).flush({ rows: ROWS, updated: null });
    await fav.whenStable();
    fav.detectChanges();
    expect(api.connected()).toBe(true);
    expect(
      (fav.nativeElement as HTMLElement).querySelector('.badge.text-bg-warning'),
    ).not.toBeNull();
  });

  it('no badge when the latest results are empty (not loaded yet)', async () => {
    const { http } = await renderFavorites();
    TestBed.inject(FavoritesService).toggle(ROWS[0]);
    const fav = TestBed.createComponent(Favorites);
    fav.detectChanges();
    await fav.whenStable();
    http.expectOne(`${DEFAULT_API}/api/results`).flush({ rows: [], updated: null });
    await fav.whenStable();
    fav.detectChanges();
    expect((fav.nativeElement as HTMLElement).querySelector('.badge.text-bg-warning')).toBeNull();
  });

  it('no badge and no crash when the results load fails', async () => {
    const { http } = await renderFavorites();
    TestBed.inject(FavoritesService).toggle(ROWS[0]);
    const fav = TestBed.createComponent(Favorites);
    fav.detectChanges();
    await fav.whenStable();
    http.expectOne(`${DEFAULT_API}/api/results`).error(new ProgressEvent('error'));
    await fav.whenStable();
    fav.detectChanges();
    const el = fav.nativeElement as HTMLElement;
    expect(el.querySelector('.badge.text-bg-warning')).toBeNull();
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('price sort puts a null price last in both directions', async () => {
    const { http } = await renderFavorites();
    const svc = TestBed.inject(FavoritesService);
    svc.toggle(ROWS[2]); // prezzo null
    svc.toggle(ROWS[1]); // 50000
    svc.toggle(ROWS[0]); // 30000
    const fav = TestBed.createComponent(Favorites);
    fav.detectChanges();
    await fav.whenStable();
    http.expectOne(`${DEFAULT_API}/api/results`).flush({ rows: ROWS, updated: null });
    await fav.whenStable();
    fav.detectChanges();
    const el = fav.nativeElement as HTMLElement;
    const titles = () =>
      [...el.querySelectorAll('tbody tr')].map((tr) => tr.querySelectorAll('td')[2].textContent);
    const th = [...el.querySelectorAll('thead th')][3] as HTMLElement;
    th.click();
    fav.detectChanges();
    let t = titles();
    expect(t[0]).toContain('BBS RS');
    expect(t[1]).toContain('RAYS');
    expect(t[2]).toContain('sconosciuto');
    th.click();
    fav.detectChanges();
    t = titles();
    expect(t[0]).toContain('RAYS');
    expect(t[1]).toContain('BBS RS');
    expect(t[2]).toContain('sconosciuto');
  });

  it('service works when localStorage throws', () => {
    localStorage.clear();
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    try {
      TestBed.configureTestingModule({});
      const svc = TestBed.inject(FavoritesService);
      expect(svc.items()).toEqual([]);
      svc.toggle(ROWS[0]);
      expect(svc.items().length).toBe(1);
      expect(svc.has('Yahoo Auctions:https://example.com/1')).toBe(true);
      svc.remove('Yahoo Auctions:https://example.com/1');
      expect(svc.items().length).toBe(0);
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });
});

describe('WatchlistEditor', () => {
  const GROUPS = [{ name: 'BBS RS', queries: ['BBS RS'], must: ['BBS'] }];

  async function render() {
    const { api, http } = setup();
    api.connected.set(true);
    const fixture = TestBed.createComponent(WatchlistEditor);
    fixture.detectChanges();
    http.expectOne(`${DEFAULT_API}/api/watchlist`).flush(GROUPS);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  it('lists the groups and opens one in the form', async () => {
    const { fixture, el } = await render();
    (el.querySelector('.list-group button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((el.querySelector('form input') as HTMLInputElement).value).toBe('BBS RS');
  });

  it('blocks saving an invalid group locally, without calling the API', async () => {
    const { fixture, http, el } = await render();
    (el.querySelector('button.btn-outline-primary.new-group') as HTMLButtonElement).click(); // nuovo gruppo
    fixture.detectChanges();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.alert-danger')?.textContent).toMatch(/nome/i);
    http.expectNone(`${DEFAULT_API}/api/watchlist`);
  });

  it('saves a valid new group with PUT of the whole list', async () => {
    const { fixture, http, el } = await render();
    (el.querySelector('button.btn-outline-primary.new-group') as HTMLButtonElement).click();
    fixture.detectChanges();
    const fill = (selector: string, value: string) => {
      const f = el.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
      f.value = value;
      f.dispatchEvent(new Event('input'));
    };
    fill('form input', 'Rays TE37');
    const areas = el.querySelectorAll('form textarea');
    (areas[0] as HTMLTextAreaElement).value = 'RAYS TE37';
    areas[0].dispatchEvent(new Event('input'));
    (areas[1] as HTMLTextAreaElement).value = 'TE37';
    areas[1].dispatchEvent(new Event('input'));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    const req = http.expectOne(`${DEFAULT_API}/api/watchlist`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual([
      ...GROUPS,
      { name: 'Rays TE37', queries: ['RAYS TE37'], must: ['TE37'] },
    ]);
    req.flush({ ok: true, groups: 2 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.alert-success')?.textContent).toContain(
      'Gruppo "Rays TE37" salvato.',
    );
  });

  it('shows the server error when it refuses the list', async () => {
    const { fixture, http, el } = await render();
    (el.querySelector('.list-group button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    http
      .expectOne(`${DEFAULT_API}/api/watchlist`)
      .flush({ error: 'regex non valida' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.alert-danger')?.textContent).toContain('regex non valida');
  });
});
