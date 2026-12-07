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
        <input
          [value]="apiUrl()"
          (input)="apiUrl.set(val($event))"
          aria-label="Indirizzo API locale"
        />
        <button type="button" (click)="connect()">Connetti</button>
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
    </header>

    @if (api.connected() === false) {
      <section class="card">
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

  ngOnInit(): void {
    void this.api.checkHealth();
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
