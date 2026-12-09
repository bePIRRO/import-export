import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from './api.service';
import { favKey } from './favorites-util';
import { FavoritesService } from './favorites.service';

@Component({
  selector: 'app-favorites',
  imports: [TranslocoPipe],
  template: `
    <section>
      <h2 class="h5">{{ 'favorites.title' | transloco }}</h2>
      <p class="text-body-secondary small">{{ 'favorites.note' | transloco }}</p>
      <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
        <input
          class="form-control form-control-sm w-auto flex-grow-1"
          type="search"
          [placeholder]="'favorites.filterPlaceholder' | transloco"
          [value]="text()"
          (input)="text.set(val($event))"
        />
        <span class="text-body-secondary small">{{
          'favorites.count' | transloco: { count: shown().length }
        }}</span>
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle">
          <thead>
            <tr>
              <th>{{ 'favorites.col.site' | transloco }}</th>
              <th>{{ 'favorites.col.group' | transloco }}</th>
              <th>{{ 'favorites.col.title' | transloco }}</th>
              <th class="text-end">{{ 'favorites.col.priceJpy' | transloco }}</th>
              <th class="text-end">{{ 'favorites.col.priceEur' | transloco }}</th>
              <th>{{ 'favorites.col.saved' | transloco }}</th>
              <th class="text-end">
                <span class="visually-hidden">{{ 'favorites.col.actions' | transloco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (f of shown(); track f.key) {
              <tr>
                <td>{{ f.sito }}</td>
                <td>{{ f.gruppo || '—' }}</td>
                <td>
                  <a [href]="f.url" target="_blank" rel="noopener noreferrer">{{
                    f.titolo || f.url
                  }}</a>
                  @if (isGone(f.key)) {
                    <span class="badge text-bg-warning ms-2">{{ 'favorites.gone' | transloco }}</span>
                  }
                </td>
                <td class="text-end">{{ f.prezzo_jpy ?? '' }}</td>
                <td class="text-end">{{ f.eur ?? '' }}</td>
                <td>{{ f.saved.slice(0, 10) }}</td>
                <td class="text-end text-nowrap">
                  <a
                    class="btn btn-sm btn-outline-primary me-1"
                    [href]="f.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    >{{ 'favorites.open' | transloco }}</a
                  >
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-danger"
                    (click)="favs.remove(f.key)"
                  >
                    {{ 'favorites.remove' | transloco }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="text-body-secondary">{{ 'favorites.empty' | transloco }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class Favorites {
  private readonly api = inject(ApiService);
  protected readonly favs = inject(FavoritesService);

  protected readonly text = signal('');
  /** Chiavi presenti negli ultimi risultati; null se non caricati (nessun badge). */
  private readonly liveKeys = signal<Set<string> | null>(null);

  protected readonly shown = computed(() => {
    const t = this.text().trim().toLowerCase();
    const all = this.favs.items();
    return t
      ? all.filter((f) => `${f.titolo} ${f.gruppo} ${f.sito}`.toLowerCase().includes(t))
      : all;
  });

  constructor() {
    effect(() => {
      this.api.connected();
      this.api.resultsVersion();
      untracked(() => void this.load());
    });
  }

  protected isGone(key: string): boolean {
    const live = this.liveKeys();
    return live !== null && !live.has(key);
  }

  private async load(): Promise<void> {
    if (this.api.connected() !== true) return;
    try {
      const r = await this.api.results();
      this.liveKeys.set(new Set(r.rows.map(favKey)));
    } catch {
      this.liveKeys.set(null);
    }
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
}
