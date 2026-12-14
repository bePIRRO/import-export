import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { GithubService } from './github.service';
import { Group, Health, ProbeResult, Results, RunStatus } from './models';

export const DEFAULT_API = 'http://127.0.0.1:8765';
const STORAGE_KEY = 'trackerApiUrl';
const MODE_KEY = 'trackerMode';

/** local = api.py sul tuo PC; github = tracker che gira su GitHub Actions. */
export type Mode = 'local' | 'github';

/** L'API gira solo sul tuo PC: accettiamo solo indirizzi http locali. */
export function isValidApiUrl(url: string): boolean {
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?\/?$/.test(url.trim());
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  protected readonly gh = inject(GithubService);
  private readonly i18n = inject(TranslocoService);

  readonly mode = signal<Mode>(this.storedMode());
  /** In modalita' GitHub l'app e' di sola lettura: avviare un giro e modificare la watchlist si fa su github.com. */
  readonly readOnly = computed(() => this.mode() === 'github');
  /** "Prova" (una richiesta a un sito) esiste solo con l'API locale. */
  readonly probeSupported = computed(() => this.mode() === 'local');
  readonly baseUrl = signal(this.stored());
  /** null = non ancora controllato. */
  readonly connected = signal<boolean | null>(null);
  readonly platforms = signal<Record<string, string>>({});
  /** Cresce quando un giro finisce: la tabella dei risultati si ricarica. */
  readonly resultsVersion = signal(0);

  /** Sul sito github.io si parte in modalita' GitHub, in locale (ng serve) con l'API locale. */
  private storedMode(): Mode {
    try {
      const v = localStorage.getItem(MODE_KEY);
      if (v === 'local' || v === 'github') return v;
    } catch {
      /* archiviazione non disponibile */
    }
    return typeof location !== 'undefined' && location.hostname.endsWith('github.io')
      ? 'github'
      : 'local';
  }

  setMode(mode: Mode): void {
    this.mode.set(mode);
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* il modo vale solo per questa sessione */
    }
    this.connected.set(null);
  }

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
    if (!isValidApiUrl(url)) return this.i18n.translate('errors.localUrl');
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
      const h =
        this.mode() === 'github'
          ? await this.gh.health()
          : await firstValueFrom(this.http.get<Health>(`${this.baseUrl()}/api/health`));
      this.platforms.set(h.platforms);
      this.connected.set(h.ok);
      return h.ok;
    } catch {
      this.connected.set(false);
      return false;
    }
  }

  status(): Promise<RunStatus> {
    if (this.mode() === 'github') return this.gh.status();
    return firstValueFrom(this.http.get<RunStatus>(`${this.baseUrl()}/api/status`));
  }

  results(): Promise<Results> {
    if (this.mode() === 'github') return this.gh.results();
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
    if (this.mode() === 'github') return this.gh.watchlist();
    return firstValueFrom(this.http.get<Group[]>(`${this.baseUrl()}/api/watchlist`));
  }

  /** Solo API locale: in modalita' GitHub il salvataggio e' una issue (vedi watchlistIssueUrl). */
  putWatchlist(groups: Group[]): Promise<unknown> {
    return firstValueFrom(this.http.put(`${this.baseUrl()}/api/watchlist`, groups));
  }

  /** Testo da mostrare all'utente per un errore di una chiamata. */
  errorMessage(e: unknown): string {
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.translate(key, params);
    if (e instanceof Error) return t('errors.unexpected');
    const err = e as { error?: { error?: string; message?: string }; status?: number };
    if (err?.error?.error) return err.error.error;
    if (this.mode() === 'github') {
      if (
        err?.status === 401 ||
        err?.status === 403 ||
        err?.status === 404 ||
        err?.status === 429
      ) {
        return t('errors.githubRateLimit');
      }
      if (err?.error?.message) return t('errors.github', { message: err.error.message });
      if (err?.status === 0 || err?.status === undefined) return t('errors.githubUnreachable');
      return t('errors.http', { status: err.status });
    }
    if (err?.status === 0 || err?.status === undefined) return t('errors.apiUnreachable');
    return t('errors.http', { status: err.status });
  }
}
