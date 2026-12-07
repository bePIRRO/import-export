import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Group, Health, ProbeResult, Results, RunStatus } from './models';

export const DEFAULT_API = 'http://127.0.0.1:8765';
const STORAGE_KEY = 'trackerApiUrl';

/** L'API gira solo sul tuo PC: accettiamo solo indirizzi http locali. */
export function isValidApiUrl(url: string): boolean {
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?\/?$/.test(url.trim());
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  readonly baseUrl = signal(this.stored());
  /** null = non ancora controllato. */
  readonly connected = signal<boolean | null>(null);
  readonly platforms = signal<Record<string, string>>({});
  /** Cresce quando un giro finisce: la tabella dei risultati si ricarica. */
  readonly resultsVersion = signal(0);

  private stored(): string {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      return v && isValidApiUrl(v) ? v : DEFAULT_API;
    } catch {
      return DEFAULT_API;
    }
  }

  /** Ritorna un messaggio d'errore, oppure null se l'indirizzo e' stato accettato. */
  setBaseUrl(url: string): string | null {
    if (!isValidApiUrl(url))
      return "L'indirizzo deve essere locale (http://127.0.0.1:PORTA o http://localhost:PORTA).";
    const clean = url.trim().replace(/\/+$/, '');
    this.baseUrl.set(clean);
    try {
      localStorage.setItem(STORAGE_KEY, clean);
    } catch {
      /* archiviazione non disponibile: l'indirizzo vale solo per questa sessione */
    }
    this.connected.set(null);
    return null;
  }

  async checkHealth(): Promise<boolean> {
    try {
      const h = await firstValueFrom(this.http.get<Health>(`${this.baseUrl()}/api/health`));
      this.platforms.set(h.platforms);
      this.connected.set(h.ok);
      return h.ok;
    } catch {
      this.connected.set(false);
      return false;
    }
  }

  status(): Promise<RunStatus> {
    return firstValueFrom(this.http.get<RunStatus>(`${this.baseUrl()}/api/status`));
  }

  results(): Promise<Results> {
    return firstValueFrom(this.http.get<Results>(`${this.baseUrl()}/api/results`));
  }

  run(platforms: string[], workers: number): Promise<unknown> {
    return firstValueFrom(this.http.post(`${this.baseUrl()}/api/run`, { platforms, workers }));
  }

  stop(): Promise<unknown> {
    return firstValueFrom(this.http.post(`${this.baseUrl()}/api/stop`, {}));
  }

  probe(platform: string): Promise<ProbeResult> {
    return firstValueFrom(this.http.post<ProbeResult>(`${this.baseUrl()}/api/probe`, { platform }));
  }

  watchlist(): Promise<Group[]> {
    return firstValueFrom(this.http.get<Group[]>(`${this.baseUrl()}/api/watchlist`));
  }

  putWatchlist(groups: Group[]): Promise<unknown> {
    return firstValueFrom(this.http.put(`${this.baseUrl()}/api/watchlist`, groups));
  }

  /** Testo da mostrare all'utente per un errore di una chiamata. */
  errorMessage(e: unknown): string {
    const err = e as { error?: { error?: string }; status?: number };
    if (err?.error?.error) return err.error.error;
    if (err?.status === 0 || err?.status === undefined) {
      return 'API non raggiungibile: avviala sul tuo PC con "python api.py".';
    }
    return `Errore ${err.status}.`;
  }
}
