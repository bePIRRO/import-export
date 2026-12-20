import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../core/api.service';
import { sortRows } from '../../results/results-util';
import { favKey } from '../favorites-util';
import { FavoritesService } from '../favorites.service';

@Component({
  selector: 'app-favorites',
  imports: [TranslocoPipe],
  templateUrl: './favorites.html',
  styleUrl: './favorites.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Favorites {
  private readonly api = inject(ApiService);
  protected readonly favs = inject(FavoritesService);

  protected readonly text = signal('');
  /** Chiavi presenti negli ultimi risultati; null se non caricati (nessun badge). */
  private readonly liveKeys = signal<Set<string> | null>(null);

  /** null = ordine predefinito (salvati di recente per primi). */
  private readonly sortKey = signal<'prezzo_jpy' | 'eur' | null>(null);
  private readonly sortDir = signal<1 | -1>(1);

  protected readonly shown = computed(() => {
    const t = this.text().trim().toLowerCase();
    const all = this.favs.items();
    const rows = t
      ? all.filter((f) => `${f.titolo} ${f.gruppo} ${f.sito}`.toLowerCase().includes(t))
      : all;
    const key = this.sortKey();
    return key ? sortRows(rows, key, this.sortDir()) : rows;
  });

  constructor() {
    effect(() => {
      this.api.connected();
      this.api.resultsVersion();
      untracked(() => void this.load());
    });
  }

  protected sortBy(key: 'prezzo_jpy' | 'eur'): void {
    if (this.sortKey() === key) this.sortDir.update((d) => (d === 1 ? -1 : 1));
    else {
      this.sortKey.set(key);
      this.sortDir.set(1);
    }
  }

  protected arrow(key: 'prezzo_jpy' | 'eur'): string {
    return this.sortKey() === key ? (this.sortDir() === 1 ? ' ▲' : ' ▼') : '';
  }

  protected isGone(key: string): boolean {
    const live = this.liveKeys();
    return live !== null && !live.has(key);
  }

  private async load(): Promise<void> {
    if (this.api.connected() !== true) return;
    try {
      const r = await this.api.results();
      // Nessun risultato (file mancante o giro mai fatto) = non caricati: niente badge "non piu' nei risultati".
      this.liveKeys.set(r.rows.length ? new Set(r.rows.map(favKey)) : null);
    } catch {
      this.liveKeys.set(null);
    }
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
}
