import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { ResultsTable } from './results-table';
import { RunPanel } from './run-panel';
import { WatchlistEditor } from './watchlist-editor';

type Tab = 'run' | 'results' | 'watchlist';

@Component({
  selector: 'app-root',
  imports: [RunPanel, ResultsTable, WatchlistEditor],
  template: `
    <header>
      <h1>Tracker cerchi usati</h1>
      <div class="conn">
        <select aria-label="Dove gira il tracker" (change)="setMode($event)">
          <option value="github" [selected]="api.mode() === 'github'">
            GitHub (senza il tuo PC)
          </option>
          <option value="local" [selected]="api.mode() === 'local'">API locale (api.py)</option>
        </select>
        @if (api.mode() === 'local') {
          <input
            [value]="apiUrl()"
            (input)="apiUrl.set(val($event))"
            aria-label="Indirizzo API locale"
          />
          <button type="button" (click)="connect()">Connetti</button>
        } @else {
          <input
            type="password"
            autocomplete="off"
            placeholder="Token GitHub (per avviare giri e salvare la watchlist)"
            [value]="tokenDraft()"
            (input)="tokenDraft.set(val($event))"
            aria-label="Token GitHub"
            class="token"
          />
          <button type="button" (click)="saveToken()">Salva token</button>
        }
        <span
          class="dot"
          [class.on]="api.connected() === true"
          [class.off]="api.connected() === false"
        ></span>
        <span class="hint">{{ statusText() }}</span>
      </div>
      @if (urlError()) {
        <p class="error">{{ urlError() }}</p>
      }
      @if (api.mode() === 'github') {
        <p class="hint">
          Il token resta solo in questo browser. Crealo su github.com → Settings → Developer
          settings → Fine-grained tokens: solo il repository <code>import-export</code>, permessi
          <strong>Actions</strong> e <strong>Contents</strong> in lettura e scrittura. Senza token
          puoi solo guardare i risultati.
          @if (api.githubToken()) {
            <strong> Token salvato.</strong>
          }
        </p>
      }
    </header>

    @if (api.connected() === false) {
      <section class="card">
        @if (api.mode() === 'local') {
          <h2>API locale non raggiungibile</h2>
          <p>
            Questa pagina non esegue il tracker da sola: parla con un piccolo server che gira
            <strong>sul tuo PC</strong>. Avvialo nella cartella del progetto:
          </p>
          <pre>python api.py</pre>
          <p class="hint">
            Poi premi "Connetti". Funziona con Chrome, Edge e Firefox. Safari blocca le chiamate da
            una pagina https verso localhost: in quel caso usa un altro browser.
          </p>
        } @else {
          <h2>GitHub non raggiungibile</h2>
          <p>
            Non riesco a leggere il repository. Controlla la connessione, oppure che il repository
            sia pubblico (o che il token abbia accesso).
          </p>
        }
      </section>
    }

    <nav>
      <button type="button" [class.active]="tab() === 'run'" (click)="tab.set('run')">
        Esegui
      </button>
      <button type="button" [class.active]="tab() === 'results'" (click)="tab.set('results')">
        Risultati
      </button>
      <button type="button" [class.active]="tab() === 'watchlist'" (click)="tab.set('watchlist')">
        Watchlist
      </button>
    </nav>

    @switch (tab()) {
      @case ('run') {
        <app-run-panel />
      }
      @case ('results') {
        <app-results-table />
      }
      @case ('watchlist') {
        <app-watchlist-editor />
      }
    }
  `,
})
export class App implements OnInit {
  protected readonly api = inject(ApiService);
  protected readonly tab = signal<Tab>('run');
  protected readonly apiUrl = signal(this.api.baseUrl());
  protected readonly urlError = signal('');
  protected readonly tokenDraft = signal('');

  ngOnInit(): void {
    void this.api.checkHealth();
  }

  protected setMode(e: Event): void {
    this.urlError.set('');
    this.api.setMode((e.target as HTMLSelectElement).value === 'github' ? 'github' : 'local');
    void this.api.checkHealth();
  }

  protected async saveToken(): Promise<void> {
    this.api.setGithubToken(this.tokenDraft());
    this.tokenDraft.set('');
    await this.api.checkHealth();
  }

  protected statusText(): string {
    const c = this.api.connected();
    return c === null ? 'controllo...' : c ? 'connesso' : 'non connesso';
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected async connect(): Promise<void> {
    const err = this.api.setBaseUrl(this.apiUrl());
    this.urlError.set(err ?? '');
    if (!err) await this.api.checkHealth();
  }
}
