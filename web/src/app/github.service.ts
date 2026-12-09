import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  GH_API,
  GH_PLATFORMS,
  GH_RAW,
  MAIN_BRANCH,
  WATCHLIST_PATH,
  WORKER_URL_TOKEN,
  WORKFLOW_FILE,
} from './github.config';
import { GhRun, RunJson, b64decode, toRunStatus } from './github-util';
import { Group, Health, Results, RunStatus } from './models';

/** Errore del Worker di salvataggio: status 0 = rete, altrimenti lo status HTTP. */
export class WorkerError extends Error {
  constructor(
    readonly status: number,
    message?: string,
  ) {
    super(message ?? `HTTP ${status}`);
    this.name = 'WorkerError';
  }
}

/**
 * Modalita' "hosted": legge da GitHub (Actions, branch `data`, contenuto di watchlist.json).
 * Solo lettura e senza token: per avviare un giro o modificare la watchlist si usano le pagine di GitHub.
 */
@Injectable({ providedIn: 'root' })
export class GithubService {
  private readonly http = inject(HttpClient);
  private readonly workerUrl = inject(WORKER_URL_TOKEN);

  private readonly headers = new HttpHeaders({
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  });

  private get<T>(url: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(url, { headers: this.headers }));
  }

  /** I file del branch `data` si leggono senza intestazioni speciali (niente preflight CORS). */
  private raw<T>(file: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${GH_RAW}/${file}?t=${Date.now()}`));
  }

  /** Controlla la connessione leggendo un file del branch `data`: non consuma le 60 chiamate/ora dell'API. */
  async health(): Promise<Health> {
    await this.raw('results.json');
    return { ok: true, platforms: GH_PLATFORMS };
  }

  results(): Promise<Results> {
    return this.raw<Results>('results.json');
  }

  private async latestRun(): Promise<GhRun | undefined> {
    const r = await this.get<{ workflow_runs: GhRun[] }>(
      `${GH_API}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=1`,
    );
    return r.workflow_runs[0];
  }

  async status(): Promise<RunStatus> {
    const run = await this.latestRun();
    let runJson: RunJson | null = null;
    if (run && run.status === 'completed') {
      try {
        runJson = await this.raw<RunJson>('run.json');
      } catch {
        runJson = null;
      }
    }
    return toRunStatus(run, runJson);
  }

  async watchlist(): Promise<Group[]> {
    const f = await this.get<{ content: string }>(
      `${GH_API}/contents/${WATCHLIST_PATH}?ref=${MAIN_BRANCH}`,
    );
    return JSON.parse(b64decode(f.content)) as Group[];
  }

  /** Salva la watchlist tramite il Worker: la password sta nell'intestazione, il browser non ha mai un token GitHub. */
  async saveWatchlist(groups: Group[], password: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.put(`${this.workerUrl}/watchlist`, groups, {
          headers: new HttpHeaders({ Authorization: `Bearer ${password}` }),
        }),
      );
    } catch (e) {
      if (e instanceof HttpErrorResponse) {
        const text = (e.error as { error?: unknown } | null)?.error;
        throw new WorkerError(e.status, typeof text === 'string' ? text : undefined);
      }
      throw e;
    }
  }
}
