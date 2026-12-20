import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { GH_PLATFORMS, REPO_VISIBILITY } from './github.config';
import { GithubService } from './github.service';
import { Group, Health, ProbeResult, Results, RunStatus } from './models';

export const DEFAULT_API = 'http://127.0.0.1:8765';
const STORAGE_KEY = 'trackerApiUrl';
const MODE_KEY = 'trackerMode';

/** Falso quando il repo e' privato: la modalita' GitHub (letture senza token) non puo' funzionare. */
export const GITHUB_MODE_AVAILABLE = new InjectionToken<boolean>('githubModeAvailable', {
  providedIn: 'root',
  factory: () => REPO_VISIBILITY === 'public',
});

/** local = api.py sul tuo PC; github = tracker che gira su GitHub Actions. */
export type Mode = 'local' | 'github';

declare const ngDevMode: boolean | undefined;

/**
 * Solo con `ng serve` (porta 4200, mai nella build di produzione): se l'API locale non risponde, l'app mostra dati
 * finti (core/mock-data.ts, generato da mock/export_web_mock.py) invece di restare vuota.
 */
export const DEV_MOCK = new InjectionToken<boolean>('DEV_MOCK', {
  providedIn: 'root',
  factory: () =>
    typeof ngDevMode !== 'undefined' && !!ngDevMode && typeof location !== 'undefined' && location.port === '4200',
});

/** L'import sta dietro `ngDevMode`: la build di produzione lo elimina e i dati finti non finiscono nel sito pubblicato. */
function loadMock(): Promise<typeof import('./mock-data')> {
  if (typeof ngDevMode !== 'undefined' && ngDevMode) return import('./mock-data');
  return Promise.reject(new Error('dati finti non disponibili'));
}

/** Un'azione che con i dati finti non si puo' fare (avviare un giro, provare un sito): il testo e' gia' tradotto. */
export class MockModeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MockModeError';
  }
}

/** L'API gira solo sul tuo PC: accettiamo solo indirizzi http locali. */
export function isValidApiUrl(url: string): boolean {
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?\/?$/.test(url.trim());
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  protected readonly gh = inject(GithubService);
  private readonly i18n = inject(TranslocoService);
  private readonly devMock = inject(DEV_MOCK);
  private readonly githubAvailable = inject(GITHUB_MODE_AVAILABLE);
  /** Vero quando l'API locale non risponde e si mostrano i dati finti (solo `ng serve`). */
  readonly mockActive = signal(false);
  private mockGroups: Group[] | null = null;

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
    if (!this.githubAvailable) return 'local';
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
    if (mode === 'github' && !this.githubAvailable) mode = 'local';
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
      this.mockActive.set(false);
      this.connected.set(h.ok);
      return h.ok;
    } catch {
      if (this.mode() === 'local' && this.devMock) {
        this.mockActive.set(true);
        this.platforms.set(GH_PLATFORMS);
        this.connected.set(true);
        return true;
      }
      this.connected.set(false);
      return false;
    }
  }

  private mockOnly(): never {
    throw new MockModeError(this.i18n.translate('errors.mockMode'));
  }

  // Niente `async` sulle letture: un livello di promesse in piu' sposta il momento in cui la vista si aggiorna.
  status(): Promise<RunStatus> {
    if (this.mockActive()) {
      return Promise.resolve({ state: 'idle', platforms: [], workers: 0, started: null, finished: null, exit_code: null, progress: { done: 0, total: 0 }, log: [] });
    }
    if (this.mode() === 'github') return this.gh.status();
    return firstValueFrom(this.http.get<RunStatus>(`${this.baseUrl()}/api/status`));
  }

  results(): Promise<Results> {
    if (this.mockActive()) return loadMock().then((m) => m.MOCK_RESULTS);
    if (this.mode() === 'github') return this.gh.results();
    return firstValueFrom(this.http.get<Results>(`${this.baseUrl()}/api/results`));
  }

  run(platforms: string[], workers: number): Promise<unknown> {
    if (this.mockActive()) this.mockOnly();
    return firstValueFrom(this.http.post(`${this.baseUrl()}/api/run`, { platforms, workers }));
  }

  stop(): Promise<unknown> {
    if (this.mockActive()) this.mockOnly();
    return firstValueFrom(this.http.post(`${this.baseUrl()}/api/stop`, {}));
  }

  probe(platform: string): Promise<ProbeResult> {
    if (this.mockActive()) this.mockOnly();
    return firstValueFrom(this.http.post<ProbeResult>(`${this.baseUrl()}/api/probe`, { platform }));
  }

  watchlist(): Promise<Group[]> {
    if (this.mockActive()) {
      return loadMock().then((m) => {
        this.mockGroups ??= structuredClone(m.MOCK_GROUPS);
        return structuredClone(this.mockGroups);
      });
    }
    if (this.mode() === 'github') return this.gh.watchlist();
    return firstValueFrom(this.http.get<Group[]>(`${this.baseUrl()}/api/watchlist`));
  }

  /** Solo API locale: in modalita' GitHub il salvataggio e' una issue (vedi watchlistIssueUrl). */
  putWatchlist(groups: Group[]): Promise<unknown> {
    if (this.mockActive()) {
      this.mockGroups = structuredClone(groups); // solo in memoria: sparisce con la pagina
      return Promise.resolve({ ok: true });
    }
    return firstValueFrom(this.http.put(`${this.baseUrl()}/api/watchlist`, groups));
  }

  /** Testo da mostrare all'utente per un errore di una chiamata. */
  errorMessage(e: unknown): string {
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.translate(key, params);
    if (e instanceof MockModeError) return e.message;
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
