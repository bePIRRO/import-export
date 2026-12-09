import { Injectable, Signal, computed, signal } from '@angular/core';
import { Row } from '../../core/models';
import { Favorite, favKey, parseFavorites, toFavorite } from './favorites-util';

const STORAGE_KEY = 'favorites';

@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly map = signal<Record<string, Favorite>>(this.load());

  readonly items: Signal<Favorite[]> = computed(() =>
    Object.values(this.map()).sort((a, b) => b.saved.localeCompare(a.saved)),
  );

  has(key: string): boolean {
    return key in this.map();
  }

  toggle(r: Row): void {
    const key = favKey(r);
    if (this.has(key)) this.remove(key);
    else this.update({ ...this.map(), [key]: toFavorite(r, new Date()) });
  }

  remove(key: string): void {
    if (!this.has(key)) return;
    const next = { ...this.map() };
    delete next[key];
    this.update(next);
  }

  private update(next: Record<string, Favorite>): void {
    this.map.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // storage non disponibile o pieno: la lista resta in memoria
    }
  }

  private load(): Record<string, Favorite> {
    try {
      return parseFavorites(localStorage.getItem(STORAGE_KEY));
    } catch {
      return {};
    }
  }
}
