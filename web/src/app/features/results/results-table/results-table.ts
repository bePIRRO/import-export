import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../core/api.service';
import { favKey } from '../../favorites/favorites-util';
import { FavoritesService } from '../../favorites/favorites.service';
import { Row } from '../../../core/models';
import { Filter, SortKey, View, filterRows, groupNames, pageOf, sortRows } from '../results-util';

const PAGE_SIZE = 100;

@Component({
  selector: 'app-results-table',
  imports: [TranslocoPipe],
  templateUrl: './results-table.html',
  styleUrl: './results-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultsTable {
  protected readonly api = inject(ApiService);
  protected readonly favs = inject(FavoritesService);
  protected readonly favKey = favKey;

  protected readonly rows = signal<Row[]>([]);
  protected readonly updated = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly view = signal<View>('coerenti');
  protected readonly site = signal('');
  protected readonly group = signal('');
  protected readonly text = signal('');
  protected readonly onlyNew = signal(false);
  private readonly sortKey = signal<SortKey>('nuovo');
  private readonly sortDir = signal<1 | -1>(-1);
  private readonly pageNo = signal(0);

  protected readonly sites = computed(() => [...new Set(this.rows().map((r) => r.sito))].sort());
  protected readonly groups = computed(() => groupNames(this.rows()));

  protected readonly filtered = computed(() => {
    const f: Filter = {
      text: this.text(),
      site: this.site(),
      group: this.group(),
      onlyNew: this.onlyNew(),
      view: this.view(),
    };
    const rows = filterRows(this.rows(), f);
    // dentro "nuovo" ordina come il report: prima i nuovi, poi per prezzo crescente
    return this.sortKey() === 'nuovo'
      ? sortRows(sortRows(rows, 'prezzo_jpy', 1), 'nuovo', this.sortDir() === -1 ? -1 : 1)
      : sortRows(rows, this.sortKey(), this.sortDir());
  });
  protected readonly newCount = computed(() => this.filtered().filter((r) => r.nuovo).length);
  protected readonly page = computed(() => pageOf(this.filtered(), this.pageNo(), PAGE_SIZE));

  constructor() {
    // ricarica quando ci si connette e ogni volta che un giro finisce
    effect(() => {
      this.api.connected();
      this.api.resultsVersion();
      untracked(() => void this.reload());
    });
    // un nuovo filtro riporta alla prima pagina
    effect(() => {
      this.view();
      this.site();
      this.group();
      this.text();
      this.onlyNew();
      untracked(() => this.pageNo.set(0));
    });
  }

  protected async reload(): Promise<void> {
    if (this.api.connected() !== true) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const r = await this.api.results();
      this.rows.set(r.rows);
      this.updated.set(r.updated);
    } catch (e) {
      this.error.set(this.api.errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected sortBy(key: SortKey): void {
    if (this.sortKey() === key) this.sortDir.update((d) => (d === 1 ? -1 : 1));
    else {
      this.sortKey.set(key);
      this.sortDir.set(key === 'nuovo' ? -1 : 1);
    }
  }

  protected arrow(key: SortKey): string {
    return this.sortKey() === key ? (this.sortDir() === 1 ? ' ▲' : ' ▼') : '';
  }

  protected go(p: number): void {
    this.pageNo.set(p);
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected sel<T extends string>(e: Event, _fallback: T): T {
    return (e.target as HTMLSelectElement).value as T;
  }
}
