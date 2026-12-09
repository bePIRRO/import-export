import { Component, OnInit, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from './core/api.service';
import { Favorites } from './features/favorites/favorites';
import { ResultsTable } from './features/results/results-table';
import { RunPanel } from './features/run/run-panel';
import { WatchlistEditor } from './features/watchlist/watchlist-editor';

type Tab = 'run' | 'results' | 'favorites' | 'watchlist';

@Component({
  selector: 'app-root',
  imports: [RunPanel, ResultsTable, Favorites, WatchlistEditor, TranslocoPipe],
  template: `
    <header class="navbar bg-body-tertiary border-bottom mb-3 px-3 flex-wrap gap-2">
      <h1 class="navbar-brand fs-4 mb-0">{{ 'common.appTitle' | transloco }}</h1>
      <div class="conn d-flex flex-wrap align-items-center gap-2">
        <select
          class="form-select form-select-sm w-auto"
          [attr.aria-label]="'shell.modeLabel' | transloco"
          (change)="setMode($event)"
        >
          <option value="github" [selected]="api.mode() === 'github'">
            {{ 'shell.modeGithub' | transloco }}
          </option>
          <option value="local" [selected]="api.mode() === 'local'">
            {{ 'shell.modeLocal' | transloco }}
          </option>
        </select>
        @if (api.mode() === 'local') {
          <input
            class="form-control form-control-sm w-auto"
            [value]="apiUrl()"
            (input)="apiUrl.set(val($event))"
            [attr.aria-label]="'shell.apiUrlLabel' | transloco"
          />
          <button type="button" class="btn btn-sm btn-outline-primary" (click)="connect()">
            {{ 'shell.connect' | transloco }}
          </button>
        }
        <span class="badge" [class]="statusClass()">{{ statusKey() | transloco }}</span>
      </div>
      @if (urlError()) {
        <p class="text-danger fw-bold w-100 mb-0">{{ urlError() }}</p>
      }
      @if (api.mode() === 'github') {
        <p class="text-body-secondary small w-100 mb-0">{{ 'shell.hostedHint' | transloco }}</p>
      }
    </header>

    @if (api.connected() === false) {
      <section class="card mb-3">
        <div class="card-body">
          @if (api.mode() === 'local') {
            <h2 class="h5">{{ 'shell.localUnreachableTitle' | transloco }}</h2>
            <p>
              {{ 'shell.localUnreachableIntro' | transloco }}
              <strong>{{ 'shell.localUnreachableBold' | transloco }}</strong
              >{{ 'shell.localUnreachableOutro' | transloco }}
            </p>
            <pre>python src/api.py</pre>
            <p class="text-body-secondary small mb-0">
              {{ 'shell.localUnreachableHint' | transloco }}
            </p>
          } @else {
            <h2 class="h5">{{ 'shell.githubUnreachableTitle' | transloco }}</h2>
            <p>{{ 'shell.githubUnreachableText' | transloco }}</p>
            <button type="button" class="btn btn-primary btn-sm" (click)="retry()">
              {{ 'shell.retry' | transloco }}
            </button>
          }
        </div>
      </section>
    }

    <nav class="nav nav-pills mb-3 gap-1">
      <button
        type="button"
        class="nav-link"
        [class.active]="tab() === 'run'"
        (click)="tab.set('run')"
      >
        {{ 'nav.run' | transloco }}
      </button>
      <button
        type="button"
        class="nav-link"
        [class.active]="tab() === 'results'"
        (click)="tab.set('results')"
      >
        {{ 'nav.results' | transloco }}
      </button>
      <button
        type="button"
        class="nav-link"
        [class.active]="tab() === 'favorites'"
        (click)="tab.set('favorites')"
      >
        {{ 'nav.favorites' | transloco }}
      </button>
      <button
        type="button"
        class="nav-link"
        [class.active]="tab() === 'watchlist'"
        (click)="tab.set('watchlist')"
      >
        {{ 'nav.watchlist' | transloco }}
      </button>
    </nav>

    @switch (tab()) {
      @case ('run') {
        <app-run-panel />
      }
      @case ('results') {
        <app-results-table />
      }
      @case ('favorites') {
        <app-favorites />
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

  constructor() {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = (dark: boolean) => {
      document.documentElement.dataset['bsTheme'] = dark ? 'dark' : 'light';
    };
    apply(mq.matches);
    mq.addEventListener('change', (e) => apply(e.matches));
  }

  ngOnInit(): void {
    void this.api.checkHealth();
  }

  protected setMode(e: Event): void {
    this.urlError.set('');
    this.api.setMode((e.target as HTMLSelectElement).value === 'github' ? 'github' : 'local');
    void this.api.checkHealth();
  }

  protected async retry(): Promise<void> {
    await this.api.checkHealth();
  }

  protected statusKey(): string {
    const c = this.api.connected();
    return c === null ? 'shell.statusChecking' : c ? 'shell.statusConnected' : 'shell.statusOffline';
  }

  protected statusClass(): string {
    const c = this.api.connected();
    return c === null ? 'text-bg-secondary' : c ? 'text-bg-success' : 'text-bg-danger';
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
