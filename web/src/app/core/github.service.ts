import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  GH_API,
  GH_PLATFORMS,
  GH_RAW,
  MAIN_BRANCH,
  WATCHLIST_PATH,
  WORKFLOW_FILE,
} from './github.config';
import { GhRun, RunJson, b64decode, toRunStatus } from './github-util';
import { Group, Health, Results, RunStatus } from './models';

/**
 * Modalita' "hosted": legge da GitHub (Actions, branch `data`, contenuto di watchlist.json).
 * Senza token: un giro si avvia dalla pagina di GitHub, la watchlist si salva aprendo una issue che un workflow applica.
 */
@Injectable({ providedIn: 'root' })
export class GithubService {
  private readonly http = inject(HttpClient);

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
    // `t=` evita la copia in cache (l'API risponde con max-age=60): serve il file davvero attuale.
    const f = await this.get<{ content: string }>(
      `${GH_API}/contents/${WATCHLIST_PATH}?ref=${MAIN_BRANCH}&t=${Date.now()}`,
    );
    return JSON.parse(b64decode(f.content)) as Group[];
  }
}
