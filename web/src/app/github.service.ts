import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  GH_API,
  GH_PLATFORMS,
  GH_RAW,
  MAIN_BRANCH,
  WATCHLIST_PATH,
  WORKFLOW_FILE,
} from './github.config';
import { GhRun, RunJson, b64decode, b64encode, toRunStatus } from './github-util';
import { Group, Health, Results, RunStatus } from './models';

const TOKEN_KEY = 'githubToken';

/** Errore con la stessa forma di quelli dell'API locale, cosi' errorMessage() li mostra uguali. */
const needToken = () => ({
  error: { error: 'Serve il token GitHub: incollalo nel campo in alto.' },
  status: 401,
});

/** Modalita' "hosted": parla con GitHub (Actions, branch `data`, contenuto di watchlist.json). */
@Injectable({ providedIn: 'root' })
export class GithubService {
  private readonly http = inject(HttpClient);

  readonly token = signal(this.storedToken());

  private storedToken(): string {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? '';
    } catch {
      return '';
    }
  }

  setToken(value: string): void {
    const t = value.trim();
    this.token.set(t);
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* archiviazione non disponibile: il token vale solo per questa sessione */
    }
  }

  private headers(): HttpHeaders {
    let h = new HttpHeaders({
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    });
    if (this.token()) h = h.set('Authorization', `Bearer ${this.token()}`);
    return h;
  }

  private get<T>(url: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(url, { headers: this.headers() }));
  }

  /** I file del branch `data` si leggono senza token e senza intestazioni speciali (niente preflight CORS). */
  private raw<T>(file: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${GH_RAW}/${file}?t=${Date.now()}`));
  }

  async health(): Promise<Health> {
    await this.get(GH_API);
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

  async run(platforms: string[], workers: number): Promise<unknown> {
    if (!this.token()) throw needToken();
    return firstValueFrom(
      this.http.post(
        `${GH_API}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
        { ref: MAIN_BRANCH, inputs: { platforms: platforms.join(','), workers: String(workers) } },
        { headers: this.headers() },
      ),
    );
  }

  async stop(): Promise<unknown> {
    if (!this.token()) throw needToken();
    const run = await this.latestRun();
    if (!run || run.status === 'completed') return null;
    return firstValueFrom(
      this.http.post(`${GH_API}/actions/runs/${run.id}/cancel`, {}, { headers: this.headers() }),
    );
  }

  private contents(): Promise<{ content: string; sha: string }> {
    return this.get(`${GH_API}/contents/${WATCHLIST_PATH}?ref=${MAIN_BRANCH}`);
  }

  async watchlist(): Promise<Group[]> {
    const f = await this.contents();
    return JSON.parse(b64decode(f.content)) as Group[];
  }

  /** Salva facendo un commit su main (serve il token con permesso Contents read/write). */
  async putWatchlist(groups: Group[]): Promise<unknown> {
    if (!this.token()) throw needToken();
    const current = await this.contents(); // sha aggiornato: GitHub rifiuta il commit se il file e' cambiato
    return firstValueFrom(
      this.http.put(
        `${GH_API}/contents/${WATCHLIST_PATH}`,
        {
          message: 'watchlist: modifica dalla web app',
          content: b64encode(JSON.stringify(groups, null, 1) + '\n'),
          sha: current.sha,
          branch: MAIN_BRANCH,
        },
        { headers: this.headers() },
      ),
    );
  }
}
