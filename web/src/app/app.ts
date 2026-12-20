import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppNav, Tab } from './layout/app-nav/app-nav';
import { ApiService } from './core/api.service';
import { Favorites } from './features/favorites/favorites/favorites';
import { ResultsTable } from './features/results/results-table/results-table';
import { RunPanel } from './features/run/run-panel/run-panel';
import { WatchlistEditor } from './features/watchlist/watchlist-editor/watchlist-editor';

@Component({
  selector: 'app-root',
  imports: [AppNav, RunPanel, ResultsTable, Favorites, WatchlistEditor, TranslocoPipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  protected readonly api = inject(ApiService);
  protected readonly tab = signal<Tab>('run');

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

  protected async retry(): Promise<void> {
    await this.api.checkHealth();
  }
}
