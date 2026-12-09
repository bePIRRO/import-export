import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../core/api.service';
import { favKey } from '../favorites/favorites-util';
import { FavoritesService } from '../favorites/favorites.service';
import { Row } from '../../core/models';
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
                <td class="text-end">
                  <button
                    type="button"
                    class="btn btn-link btn-sm p-0"
                    [attr.aria-pressed]="favs.has(favKey(r))"
                    [attr.aria-label]="
                      (favs.has(favKey(r)) ? 'results.favorite.remove' : 'results.favorite.add')
                        | transloco
                    "
                    (click)="favs.toggle(r)"
                  >
                    @if (favs.has(favKey(r))) {
                      <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <path d="M3.612 15.443c-.386.198-.824-.149-.746-.592l.83-4.73L.173 6.765c-.329-.314-.158-.888.283-.95l4.898-.696L7.538.792c.197-.39.73-.39.927 0l2.184 4.327 4.898.696c.441.062.612.636.282.95l-3.522 3.356.83 4.73c.078.443-.36.79-.746.592L8 13.187l-4.389 2.256z" />
                      </svg>
                    } @else {
                      <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <path d="M2.866 14.85c-.078.444.36.791.746.593l4.39-2.256 4.389 2.256c.386.198.824-.149.746-.592l-.83-4.73 3.522-3.356c.33-.314.16-.888-.282-.95l-4.898-.696L8.465.792a.513.513 0 0 0-.927 0L5.354 5.12l-4.898.696c-.441.062-.612.636-.283.95l3.523 3.356-.83 4.73zm4.905-2.767-3.686 1.894.694-3.957a.56.56 0 0 0-.163-.505L1.71 6.745l4.052-.576a.53.53 0 0 0 .393-.288L8 2.223l1.847 3.658a.53.53 0 0 0 .393.288l4.052.575-2.906 2.77a.56.56 0 0 0-.163.506l.694 3.957-3.686-1.894a.5.5 0 0 0-.461 0z" />
                      </svg>
                    }
                  </button>
                </td>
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
