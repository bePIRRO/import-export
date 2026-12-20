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
import { provideTestI18n } from './testing';
import { ResultsTable } from './features/results/results-table/results-table';
import { RunPanel } from './features/run/run-panel/run-panel';
import { WatchlistEditor } from './features/watchlist/watchlist-editor/watchlist-editor';

const RUNS = `${GH_API}/actions/workflows/run-tracker.yml/runs?per_page=1`;
const CONTENTS = `${GH_API}/contents/watchlist.json?ref=main`;
// il controllo di connessione in modalita' GitHub legge un file del branch `data`: non consuma le 60 chiamate/ora dell'API
const HEALTH = (r: { url: string }) => r.url.startsWith(`${GH_RAW}/results.json`);

function setupHosted() {
  localStorage.clear();
  localStorage.setItem('trackerMode', 'github');
  localStorage.setItem('githubToken', 'stale'); // un token vecchio nel browser va ignorato
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideTestI18n(),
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
    expect(texts(el, 'button').some((t) => t.includes('Salva token'))).toBe(false);
    expect(el.textContent).not.toMatch(/token/i);
    expect(el.querySelector('input')).toBeNull();
    expect(el.textContent).not.toContain('python src/api.py');
    expect(el.textContent).not.toContain('GitHub non raggiungibile');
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
    expect(el.textContent).not.toContain('Riprova');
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

describe('Hosted mode: watchlist (saved through a GitHub issue)', () => {
  const GROUPS = [
    { name: 'BBS RS', queries: ['q'], must: ['x'] },
    { name: 'Work CR', queries: ['w'], any: ['cr'] },
  ];
  let open: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    open = vi.spyOn(window, 'open').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  async function render(select = true) {
    const { api, http } = setupHosted();
    api.connected.set(true);
    const fixture = TestBed.createComponent(WatchlistEditor);
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne((r) => r.url.startsWith(CONTENTS)).flush({ content: btoa(JSON.stringify(GROUPS)) });
    await tick();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    if (select) {
      (el.querySelector('.list-group button') as HTMLButtonElement).click();
      fixture.detectChanges();
    }
    return { api, fixture, http, el };
  }

  const submit = async (fixture: { whenStable(): Promise<unknown> }, el: HTMLElement) => {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    await tick();
  };

  const button = (el: HTMLElement, text: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;

  const issueOp = (call = 0) => {
    const u = new URL(open.mock.calls[call][0] as string);
    const body = u.searchParams.get('body')!;
    return {
      title: u.searchParams.get('title')!,
      op: JSON.parse(/```json\n([\s\S]*?)\n```/.exec(body)![1]),
    };
  };

  it('is editable without a password or token', async () => {
    const { el } = await render();
    expect(el.querySelector('input[type=password]')).toBeNull();
    expect(el.textContent).not.toMatch(/token|password/i);
    const labels = texts(el, 'button');
    expect(labels.some((t) => t.includes('Nuovo gruppo'))).toBe(true);
    expect(labels.some((t) => t.includes('Salva su GitHub'))).toBe(true);
    const fields = [...el.querySelectorAll('form input, form textarea')] as HTMLInputElement[];
    expect(fields.every((f) => !f.disabled)).toBe(true);
  });

  it('save opens a prefilled issue with an upsert op and waits, sending nothing to the API', async () => {
    const { fixture, http, el } = await render();
    const name = el.querySelector('#wl-name') as HTMLInputElement;
    name.value = 'BBS RS 2';
    name.dispatchEvent(new Event('input'));
    await submit(fixture, el);
    fixture.detectChanges();
    expect(open).toHaveBeenCalledTimes(1);
    const { title, op } = issueOp();
    expect(title).toMatch(/^watchlist: /);
    expect(op).toMatchObject({ op: 'upsert', name: 'BBS RS', group: { name: 'BBS RS 2' } });
    expect(op.base).toMatch(/^[0-9a-f]{8}$/);
    expect(el.querySelector('.alert-success')?.textContent).toContain('Submit new issue');
    expect(button(el, 'Ricarica watchlist')).toBeTruthy();
    http.expectNone((r) => r.method !== 'GET');
  });

  it('a new group is an upsert without name and base', async () => {
    const { fixture, el } = await render(false);
    button(el, 'Nuovo gruppo').click();
    fixture.detectChanges();
    const set = (id: string, v: string) => {
      const f = el.querySelector(id) as HTMLInputElement;
      f.value = v;
      f.dispatchEvent(new Event('input'));
    };
    set('#wl-name', 'Nuovo');
    set('#wl-queries', 'qq');
    set('#wl-any', 'zz');
    await submit(fixture, el);
    expect(issueOp().op).toMatchObject({ op: 'upsert', name: null, base: null, group: { name: 'Nuovo' } });
  });

  it('an invalid draft shows the error and opens nothing', async () => {
    const { fixture, el } = await render();
    const q = el.querySelector('#wl-queries') as HTMLTextAreaElement;
    q.value = '';
    q.dispatchEvent(new Event('input'));
    await submit(fixture, el);
    fixture.detectChanges();
    expect(el.querySelector('.alert-danger')).not.toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('delete opens an issue with a delete op after the confirm', async () => {
    const { fixture, el } = await render();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    button(el, 'Elimina').click();
    await fixture.whenStable();
    await tick();
    expect(issueOp().op).toMatchObject({ op: 'delete', name: 'BBS RS' });
  });

  it('move down opens an issue with the new order', async () => {
    const { fixture, el } = await render();
    (el.querySelector('button[aria-label="Sposta giù"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    await tick();
    expect(issueOp().op).toEqual({ op: 'reorder', names: ['Work CR', 'BBS RS'] });
  });

  it('a group too big for a link falls back to the edit page of the file', async () => {
    const { fixture, el } = await render();
    const q = el.querySelector('#wl-queries') as HTMLTextAreaElement;
    q.value = Array.from({ length: 500 }, (_, i) => `ricerca lunga numero ${i}`).join('\n');
    q.dispatchEvent(new Event('input'));
    await submit(fixture, el);
    fixture.detectChanges();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]).toBe(EDIT_WATCHLIST_URL);
    expect(el.querySelector('.alert-danger')?.textContent).toContain('troppo grande');
  });

  it('the reload button reads the watchlist once more and clears the waiting state', async () => {
    const { fixture, http, el } = await render();
    await submit(fixture, el);
    fixture.detectChanges();
    button(el, 'Ricarica watchlist').click();
    await tick();
    http
      .expectOne((r) => r.url.startsWith(CONTENTS))
      .flush({ content: btoa(JSON.stringify([GROUPS[1]])) });
    await tick();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelectorAll('.groups-list button').length).toBe(1);
    expect(el.textContent).not.toContain('Ricarica watchlist');
  });

  it('search filters the list by name or query', async () => {
    const { fixture, el } = await render(false);
    const search = el.querySelector('.group-search') as HTMLInputElement;
    search.value = 'work';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(texts(el, '.groups-list button').map((t) => t.trim())).toEqual(['Work CR']);
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Nessun gruppo trovato');
  });

  it('duplicate opens a new unsaved group with a free name', async () => {
    const { fixture, el } = await render();
    button(el, 'Duplica').click();
    fixture.detectChanges();
    expect((el.querySelector('#wl-name') as HTMLInputElement).value).toBe('BBS RS (copia)');
    expect(texts(el, 'button').some((t) => t.includes('Elimina'))).toBe(false);
  });

  it('the rules test tells whether a title passes', async () => {
    const { fixture, el } = await render();
    const t = el.querySelector('#wl-test') as HTMLInputElement;
    t.value = 'x';
    t.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.querySelector('.rules-test')?.textContent).toContain('passa le regole');
    t.value = 'niente';
    t.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.querySelector('.rules-test')?.textContent).toContain('non passa');
  });

  it('switching to local mode keeps the controls', async () => {
    const { api, fixture, el } = await render();
    api.setMode('local');
    fixture.detectChanges();
    expect(texts(el, 'button').some((t) => t.includes('Nuovo gruppo'))).toBe(true);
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
