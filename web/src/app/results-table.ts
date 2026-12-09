import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from './api.service';
import { Row } from './models';
import { Filter, SortKey, View, filterRows, groupNames, pageOf, sortRows } from './results-util';

const PAGE_SIZE = 100;

@Component({
  selector: 'app-results-table',
  imports: [TranslocoPipe],
  template: `
    <section>
      <h2 class="h5">{{ 'results.title' | transloco }}</h2>
      @if (error()) {
        <p class="error text-danger fw-bold">{{ error() }}</p>
      }
      <div class="card sticky-top mb-3 shadow-sm">
        <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
          <select
            class="form-select form-select-sm w-auto"
            (change)="view.set(sel($event, 'coerenti'))"
          >
            <option value="coerenti" [selected]="view() === 'coerenti'">
              {{ 'results.view.coerenti' | transloco }}
            </option>
            <option value="verificare" [selected]="view() === 'verificare'">
              {{ 'results.view.verificare' | transloco }}
            </option>
            <option value="tutti" [selected]="view() === 'tutti'">
              {{ 'results.view.tutti' | transloco }}
            </option>
          </select>
          <select class="form-select form-select-sm w-auto" (change)="site.set(sel($event, ''))">
            <option value="">{{ 'results.allSites' | transloco }}</option>
            @for (s of sites(); track s) {
              <option [value]="s" [selected]="site() === s">{{ s }}</option>
            }
          </select>
          <select class="form-select form-select-sm w-auto" (change)="group.set(sel($event, ''))">
            <option value="">{{ 'results.allGroups' | transloco }}</option>
            @for (g of groups(); track g) {
              <option [value]="g" [selected]="group() === g">{{ g }}</option>
            }
          </select>
          <input
            class="form-control form-control-sm w-auto flex-grow-1"
            type="search"
            [placeholder]="'results.filterPlaceholder' | transloco"
            [value]="text()"
            (input)="text.set(val($event))"
          />
          <div class="form-check mb-0">
            <input
              class="form-check-input"
              type="checkbox"
              id="only-new"
              [checked]="onlyNew()"
              (change)="onlyNew.set(!onlyNew())"
            />
            <label class="form-check-label" for="only-new">{{
              'results.onlyNew' | transloco
            }}</label>
          </div>
          <button
            type="button"
            class="btn btn-sm btn-outline-secondary"
            (click)="reload()"
            [disabled]="loading()"
          >
            {{ 'results.reload' | transloco }}
          </button>
        </div>
      </div>

      <p class="text-body-secondary small">
        {{ 'results.count' | transloco: { count: filtered().length, newCount: newCount() } }}
        @if (updated()) {
          — {{ 'results.updated' | transloco: { when: updated() } }}
        }
      </p>

      <div class="table-responsive">
        <table class="table table-hover align-middle">
          <thead>
            <tr>
              <th role="button" (click)="sortBy('nuovo')">
                {{ 'results.col.new' | transloco }}{{ arrow('nuovo') }}
              </th>
              <th role="button" (click)="sortBy('sito')">
                {{ 'results.col.site' | transloco }}{{ arrow('sito') }}
              </th>
              <th role="button" (click)="sortBy('gruppo')">
                {{ 'results.col.group' | transloco }}{{ arrow('gruppo') }}
              </th>
              <th role="button" (click)="sortBy('titolo')">
                {{ 'results.col.title' | transloco }}{{ arrow('titolo') }}
              </th>
              <th class="text-end" role="button" (click)="sortBy('prezzo_jpy')">
                {{ 'results.col.priceJpy' | transloco }}{{ arrow('prezzo_jpy') }}
              </th>
              <th class="text-end" role="button" (click)="sortBy('eur')">
                {{ 'results.col.priceEur' | transloco }}{{ arrow('eur') }}
              </th>
              @if (view() === 'verificare') {
                <th>{{ 'results.col.foundBy' | transloco }}</th>
              }
              <th class="text-end">
                <span class="visually-hidden">{{ 'results.col.favorite' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (r of page().items; track r.url) {
              <tr [class.table-success]="r.nuovo">
                <td>
                  @if (r.nuovo) {
                    <span class="badge text-bg-success">{{ 'results.newBadge' | transloco }}</span>
                  }
                </td>
                <td>{{ r.sito }}</td>
                <td>{{ r.gruppo || '—' }}</td>
                <td>
                  <a [href]="r.url" target="_blank" rel="noopener noreferrer">{{
                    r.titolo || r.url
                  }}</a>
                </td>
                <td class="text-end">{{ r.prezzo_jpy ?? '' }}</td>
                <td class="text-end">{{ r.eur ?? '' }}</td>
                @if (view() === 'verificare') {
                  <td>{{ r.trovato_con.join(', ') }}</td>
                }
                <td class="text-end"></td>
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="view() === 'verificare' ? 8 : 7" class="text-body-secondary">
                  {{ 'results.empty' | transloco }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <nav class="d-flex justify-content-center align-items-center gap-3">
        <ul class="pagination pagination-sm mb-0">
          <li class="page-item" [class.disabled]="page().page === 0">
            <button
              type="button"
              class="page-link"
              (click)="go(page().page - 1)"
              [disabled]="page().page === 0"
            >
              ‹ {{ 'results.prev' | transloco }}
            </button>
          </li>
          <li class="page-item" [class.disabled]="page().page >= page().pages - 1">
            <button
              type="button"
              class="page-link"
              (click)="go(page().page + 1)"
              [disabled]="page().page >= page().pages - 1"
            >
              {{ 'results.next' | transloco }} ›
            </button>
          </li>
        </ul>
        <span class="small">{{
          'results.pageOf' | transloco: { page: page().page + 1, pages: page().pages }
        }}</span>
      </nav>
    </section>
  `,
})
export class ResultsTable {
  private readonly api = inject(ApiService);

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
