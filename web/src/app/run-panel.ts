import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { RunStatus } from './models';

@Component({
  selector: 'app-run-panel',
  template: `
    <section class="card">
      <h2>Esegui il tracker</h2>
      <p class="hint">
        Un giro completo su 3 siti sono circa 700 richieste. Non ripeterlo più volte di seguito: i
        siti rispondono 429 o 503 e ti bloccano per un po'. Se un sito è bloccato, prova prima con
        "Prova".
      </p>

      <div class="sites">
        @for (k of siteKeys(); track k) {
          <div class="site">
            <label>
              <input
                type="checkbox"
                [checked]="selected().includes(k)"
                (change)="toggle(k)"
                [disabled]="running()"
              />
              {{ api.platforms()[k] }}
            </label>
            <button type="button" class="small" (click)="probe(k)" [disabled]="running()">
              Prova
            </button>
            @if (probes()[k]) {
              <span class="probe">{{ probes()[k] }}</span>
            }
          </div>
        }
      </div>

      <div class="row">
        <label>
          Richieste in parallelo
          <select (change)="setWorkers($event)" [disabled]="running()">
            @for (n of [1, 2, 3, 4]; track n) {
              <option [value]="n" [selected]="workers() === n">{{ n }}</option>
            }
          </select>
        </label>
        <button
          type="button"
          class="primary"
          (click)="start()"
          [disabled]="running() || !selected().length"
        >
          Avvia
        </button>
        <button type="button" (click)="stop()" [disabled]="!running()">Ferma</button>
      </div>

      @if (message()) {
        <p class="error">{{ message() }}</p>
      }

      @if (status(); as s) {
        <div class="status">
          <p>
            Stato: <strong>{{ label(s.state) }}</strong>
            @if (s.started) {
              <span class="hint"> — avviato {{ s.started }}</span>
            }
          </p>
          @if (s.state === 'running' || s.progress.total) {
            <progress [value]="s.progress.done" [max]="s.progress.total || 1"></progress>
            <span class="hint"> {{ s.progress.done }} / {{ s.progress.total }} richieste</span>
          }
          @if (s.log.length) {
            <pre class="log">{{ s.log.slice(-40).join('\\n') }}</pre>
          }
        </div>
      }
    </section>
  `,
})
export class RunPanel implements OnInit, OnDestroy {
  protected readonly api = inject(ApiService);
  protected readonly selected = signal<string[]>(['yahoo', 'paypay', 'rakuma']);
  protected readonly workers = signal(2);
  protected readonly status = signal<RunStatus | null>(null);
  protected readonly message = signal('');
  protected readonly probes = signal<Record<string, string>>({});
  protected readonly running = computed(() => this.status()?.state === 'running');
  protected readonly siteKeys = computed(() => Object.keys(this.api.platforms()));

  private timer?: ReturnType<typeof setInterval>;
  private lastState: string | null = null;

  ngOnInit(): void {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), 2000);
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  protected label(state: string): string {
    return (
      (
        {
          idle: 'fermo',
          running: 'in corso',
          done: 'finito',
          failed: 'fallito',
          stopped: 'fermato',
        } as Record<string, string>
      )[state] ?? state
    );
  }

  protected toggle(site: string): void {
    this.selected.update((s) => (s.includes(site) ? s.filter((x) => x !== site) : [...s, site]));
  }

  protected setWorkers(e: Event): void {
    this.workers.set(Number((e.target as HTMLSelectElement).value));
  }

  protected async refresh(): Promise<void> {
    if (this.api.connected() !== true) return;
    try {
      const s = await this.api.status();
      if (this.lastState === 'running' && s.state !== 'running')
        this.api.resultsVersion.update((v) => v + 1);
      this.lastState = s.state;
      this.status.set(s);
    } catch {
      /* l'API non risponde: ci riprova il controllo successivo */
    }
  }

  protected async start(): Promise<void> {
    this.message.set('');
    try {
      await this.api.run(this.selected(), this.workers());
      await this.refresh();
    } catch (e) {
      this.message.set(this.api.errorMessage(e));
    }
  }

  protected async stop(): Promise<void> {
    try {
      await this.api.stop();
      await this.refresh();
    } catch (e) {
      this.message.set(this.api.errorMessage(e));
    }
  }

  protected async probe(site: string): Promise<void> {
    this.probes.update((p) => ({ ...p, [site]: 'prova in corso...' }));
    try {
      const r = await this.api.probe(site);
      const ok = r.status === 200;
      this.probes.update((p) => ({
        ...p,
        [site]: ok
          ? `OK (HTTP 200, ${r.items} oggetti)`
          : `Problema: ${r.status} - meglio aspettare`,
      }));
    } catch (e) {
      this.probes.update((p) => ({ ...p, [site]: this.api.errorMessage(e) }));
    }
  }
}
