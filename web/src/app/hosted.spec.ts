import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiService } from './api.service';
import { App } from './app';
import { GH_API, GH_PLATFORMS, GH_RAW } from './github.config';
import { ResultsTable } from './results-table';
import { RunPanel } from './run-panel';

const RUNS = `${GH_API}/actions/workflows/run-tracker.yml/runs?per_page=1`;

function setupHosted(token = '') {
  localStorage.clear();
  localStorage.setItem('trackerMode', 'github');
  if (token) localStorage.setItem('githubToken', token);
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  return { api: TestBed.inject(ApiService), http: TestBed.inject(HttpTestingController) };
}

const tick = () => new Promise<void>((r) => setTimeout(r));

describe('Hosted mode: app shell', () => {
  it('shows the token field instead of the local API address', async () => {
    const { http } = setupHosted();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne(GH_API).flush({});
    await tick();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('input[type=password]')).toBeTruthy();
    expect(el.textContent).not.toContain('python api.py');
    expect(el.textContent).toContain('connesso');
  });

  it('saves the token in the browser and clears the field', async () => {
    const { api, http } = setupHosted();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne(GH_API).flush({});
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input[type=password]') as HTMLInputElement;
    input.value = 'github_pat_xyz';
    input.dispatchEvent(new Event('input'));
    const save = [...el.querySelectorAll('.conn button')].find((b) =>
      b.textContent?.includes('Salva token'),
    ) as HTMLButtonElement;
    save.click();
    await tick();
    http.expectOne(GH_API).flush({}); // ricontrolla la connessione con il nuovo token
    await fixture.whenStable();
    expect(api.githubToken()).toBe('github_pat_xyz');
    expect(localStorage.getItem('githubToken')).toBe('github_pat_xyz');
    expect(
      input.value === '' ||
        (fixture.componentInstance as unknown as { tokenDraft: () => string }).tokenDraft() === '',
    ).toBe(true);
  });

  it('says GitHub is unreachable when the repository cannot be read', async () => {
    const { http } = setupHosted();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http
      .expectOne(GH_API)
      .flush({ message: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await tick();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'GitHub non raggiungibile',
    );
  });
});

describe('Hosted mode: run panel', () => {
  async function render(token = '') {
    const { api, http } = setupHosted(token);
    api.connected.set(true);
    api.platforms.set(GH_PLATFORMS);
    const fixture = TestBed.createComponent(RunPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne(RUNS).flush({ workflow_runs: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  it('has no per-site "Prova" button and explains the hosted run', async () => {
    const { el } = await render();
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Prova'))).toBe(
      false,
    );
    expect(el.textContent).toContain('server di GitHub');
    expect(el.textContent).toContain('Yahoo Auctions');
  });

  it('asks for the token instead of calling GitHub when there is none', async () => {
    const { fixture, http, el } = await render();
    (el.querySelector('button.primary') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.error')?.textContent).toMatch(/token/i);
    http.expectNone((r) => r.url.includes('/dispatches'));
  });

  it('dispatches the workflow with the chosen sites and tells the user it started', async () => {
    const { fixture, http, el } = await render('secret');
    (el.querySelector('button.primary') as HTMLButtonElement).click();
    await tick();
    const req = http.expectOne(`${GH_API}/actions/workflows/run-tracker.yml/dispatches`);
    expect(req.request.body).toEqual({
      ref: 'main',
      inputs: { platforms: 'yahoo,paypay,rakuma', workers: '2' },
    });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await tick();
    http.expectOne(RUNS).flush({
      workflow_runs: [
        {
          id: 5,
          status: 'queued',
          conclusion: null,
          run_started_at: 'a',
          updated_at: 'b',
          html_url: 'https://github.com/x',
        },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Avviato su GitHub');
    expect(el.textContent).toContain('in corso');
    expect((el.querySelector('.status a') as HTMLAnchorElement).href).toContain('github.com/x');
    fixture.destroy(); // ferma i controlli programmati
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
