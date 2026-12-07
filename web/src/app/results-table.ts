import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ApiService } from './api.service';
import { Row } from './models';
import { Filter, SortKey, View, filterRows, groupNames, pageOf, sortRows } from './results-util';

const PAGE_SIZE = 100;

@Component({
  selector: 'app-results-table',
  template: `
    <section class="card">
      <h2>Risultati</h2>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <div class="row filters">
        <select (change)="view.set(sel($event, 'coerenti'))">
          <option value="coerenti" [selected]="view() === 'coerenti'">
            Coerenti con un gruppo
          </option>
          <option value="verificare" [selected]="view() === 'verificare'">Da verificare</option>
          <option value="tutti" [selected]="view() === 'tutti'">Tutti</option>
        </select>
        <select (change)="site.set(sel($event, ''))">
          <option value="">Tutti i siti</option>
          @for (s of sites(); track s) {
            <option [value]="s" [selected]="site() === s">{{ s }}</option>
          }
        </select>
        <select (change)="group.set(sel($event, ''))">
          <option value="">Tutti i cerchi</option>
          @for (g of groups(); track g) {
            <option [value]="g" [selected]="group() === g">{{ g }}</option>
          }
        </select>
        <input
          type="search"
          placeholder="Filtra per testo (es. 17インチ, 114.3)"
          [value]="text()"
          (input)="text.set(val($event))"
        />
        <label
          ><input type="checkbox" [checked]="onlyNew()" (change)="onlyNew.set(!onlyNew())" /> Solo
          nuovi</label
        >
        <button type="button" (click)="reload()" [disabled]="loading()">Ricarica</button>
      </div>

      <p class="hint">
        {{ filtered().length }} risultati ({{ newCount() }} nuovi)
        @if (updated()) {
          — file aggiornato {{ updated() }}
        }
      </p>

      <table>
        <thead>
          <tr>
            <th (click)="sortBy('nuovo')">Nuovo{{ arrow('nuovo') }}</th>
            <th (click)="sortBy('sito')">Sito{{ arrow('sito') }}</th>
            <th (click)="sortBy('gruppo')">Cerchio{{ arrow('gruppo') }}</th>
            <th (click)="sortBy('titolo')">Titolo{{ arrow('titolo') }}</th>
            <th class="num" (click)="sortBy('prezzo_jpy')">Prezzo ¥{{ arrow('prezzo_jpy') }}</th>
            <th class="num" (click)="sortBy('eur')">≈ €{{ arrow('eur') }}</th>
            <th>Verif.</th>
            @if (view() === 'verificare') {
              <th>Trovato cercando</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of page().items; track r.url) {
            <tr [class.new]="r.nuovo">
              <td class="n">{{ r.nuovo ? 'NUOVO' : '' }}</td>
              <td>{{ r.sito }}</td>
              <td>{{ r.gruppo || '—' }}</td>
              <td>
                <a [href]="r.url" target="_blank" rel="noopener noreferrer">{{
                  r.titolo || r.url
                }}</a>
              </td>
              <td class="num">{{ r.prezzo_jpy ?? '' }}</td>
              <td class="num">{{ r.eur ?? '' }}</td>
              <td class="c">{{ tick(r) }}</td>
              @if (view() === 'verificare') {
                <td>{{ r.trovato_con.join(', ') }}</td>
              }
            </tr>
          } @empty {
            <tr>
              <td colspan="8" class="hint">Nessun risultato.</td>
            </tr>
          }
        </tbody>
      </table>

      <div class="row pager">
        <button type="button" (click)="go(page().page - 1)" [disabled]="page().page === 0">
          ‹ Prec.
        </button>
        <span>Pagina {{ page().page + 1 }} di {{ page().pages }}</span>
        <button
          type="button"
          (click)="go(page().page + 1)"
          [disabled]="page().page >= page().pages - 1"
        >
          Succ. ›
        </button>
      </div>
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

  protected tick(r: Row): string {
    return r.verifica === 'uguale' ? '✔' : r.verifica === 'DIVERSO' ? '≠' : '';
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected sel<T extends string>(e: Event, _fallback: T): T {
    return (e.target as HTMLSelectElement).value as T;
  }
}
