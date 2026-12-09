import { Component, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../core/api.service';
import { RUN_WORKFLOW_URL } from '../../core/github.config';
import { RunStatus } from '../../core/models';

@Component({
  selector: 'app-run-panel',
  imports: [TranslocoPipe],
  template: `
    <section class="card mb-3">
      <div class="card-body">
        <h2 class="h5 card-title">{{ 'run.title' | transloco }}</h2>
        @if (api.mode() === 'github') {
          <p class="text-body-secondary small">{{ 'run.hintGithub' | transloco }}</p>
        } @else {
          <p class="text-body-secondary small">{{ 'run.hintLocal' | transloco }}</p>
        }

        @if (!api.readOnly()) {
          <div class="d-flex flex-column gap-2 mb-3">
            @for (k of siteKeys(); track k) {
              <div class="d-flex flex-wrap align-items-center gap-2">
                <div class="form-check mb-0">
                  <input
                    class="form-check-input"
                    type="checkbox"
                    [id]="'site-' + k"
                    [checked]="selected().includes(k)"
                    (change)="toggle(k)"
                    [disabled]="running()"
                  />
                  <label class="form-check-label" [for]="'site-' + k">{{
                    api.platforms()[k]
                  }}</label>
                </div>
                @if (api.probeSupported()) {
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    (click)="probe(k)"
                    [disabled]="running()"
                  >
                    {{ 'run.probe.button' | transloco }}
                  </button>
                }
                @if (probes()[k]) {
                  <span class="text-body-secondary small">{{ probes()[k] }}</span>
                }
              </div>
            }
          </div>

          <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
            <label class="d-flex align-items-center gap-2 mb-0">
              {{ 'run.workers' | transloco }}
              <select
                class="form-select form-select-sm w-auto"
                (change)="setWorkers($event)"
                [disabled]="running()"
              >
                @for (n of [1, 2, 3, 4]; track n) {
                  <option [value]="n" [selected]="workers() === n">{{ n }}</option>
                }
              </select>
            </label>
            <button
              type="button"
              class="btn btn-primary"
              (click)="start()"
              [disabled]="running() || !selected().length"
            >
              {{ 'run.start' | transloco }}
            </button>
            <button
              type="button"
              class="btn btn-outline-secondary"
              (click)="stop()"
              [disabled]="!running()"
            >
              {{ 'run.stop' | transloco }}
            </button>
          </div>
        } @else {
          <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
            <a
              class="btn btn-primary"
              [href]="runUrl"
              target="_blank"
              rel="noopener noreferrer"
              >{{ 'run.runNow' | transloco }}</a
            >
            <button type="button" class="btn btn-outline-secondary" (click)="refresh()">
              {{ 'run.refresh' | transloco }}
            </button>
          </div>
        }

        @if (message()) {
          <p class="error text-danger fw-bold">{{ message() }}</p>
        }
        @if (info()) {
          <p class="ok text-success fw-bold">{{ info() }}</p>
        }

        @if (status(); as s) {
          <div>
            <p class="mb-2">
              {{ 'run.statusLabel' | transloco }} <strong>{{ label(s.state) }}</strong>
              @if (s.started) {
                <span class="text-body-secondary small">
                  {{ 'run.started' | transloco: { started: s.started } }}</span
                >
              }
              @if (s.run_url) {
                <a [href]="s.run_url" target="_blank" rel="noopener noreferrer">{{
                  'run.viewOnGithub' | transloco
                }}</a>
              }
            </p>
            @if (s.state === 'running' || s.progress.total) {
              <div class="d-flex align-items-center gap-2 mb-2">
                <div
                  class="progress flex-grow-1"
                  role="progressbar"
                  [attr.aria-valuenow]="s.progress.done"
                  aria-valuemin="0"
                  [attr.aria-valuemax]="s.progress.total || 1"
                >
                  <div
                    class="progress-bar"
                    [style.width.%]="(100 * s.progress.done) / (s.progress.total || 1)"
                  ></div>
                </div>
                <span class="text-body-secondary small text-nowrap">
                  {{ s.progress.done }} / {{ s.progress.total }} {{ 'run.requests' | transloco }}
                </span>
              </div>
            }
            @if (s.log.length) {
              <pre class="bg-body-tertiary text-body border rounded p-2 small overflow-auto mb-0">{{
                s.log.slice(-40).join('
')
              }}</pre>
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class RunPanel implements OnDestroy {
  protected readonly api = inject(ApiService);
  private readonly i18n = inject(TranslocoService);
  protected readonly selected = signal<string[]>(['yahoo', 'paypay', 'rakuma']);
  protected readonly workers = signal(2);
  protected readonly status = signal<RunStatus | null>(null);
  protected readonly message = signal('');
  protected readonly info = signal('');
  protected readonly probes = signal<Record<string, string>>({});
  protected readonly running = computed(() => this.status()?.state === 'running');
  protected readonly siteKeys = computed(() => Object.keys(this.api.platforms()));

  protected readonly runUrl = RUN_WORKFLOW_URL;

  private readonly timer: ReturnType<typeof setInterval>;
  private lastState: string | null = null;

  constructor() {
    // legge lo stato appena ci si connette (o si cambia modalita')
    effect(() => {
      this.api.mode();
      if (this.api.connected() === true) untracked(() => void this.refresh());
    });
    this.timer = setInterval(() => void this.tick(), 2000);
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  /** API locale: ogni 2 secondi. GitHub: mai da solo (senza token il limite e' 60 chiamate/ora): solo con "Aggiorna stato". */
  private async tick(): Promise<void> {
    if (this.api.mode() === 'local') return this.refresh();
  }

  protected label(state: string): string {
    const key = `run.state.${state}`;
    const text = this.i18n.translate(key);
    return text === key ? state : text;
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
      if (this.api.mode() === 'github') this.message.set('');
    } catch (e) {
      // locale: l'API non risponde, ci riprova il controllo successivo. GitHub: nessun controllo
      // automatico, quindi l'errore (per esempio il limite di chiamate) va mostrato subito.
      if (this.api.mode() === 'github') this.message.set(this.api.errorMessage(e));
    }
  }

  protected async start(): Promise<void> {
    this.message.set('');
    this.info.set('');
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
    this.probes.update((p) => ({ ...p, [site]: this.i18n.translate('run.probe.running') }));
    try {
      const r = await this.api.probe(site);
      const ok = r.status === 200;
      this.probes.update((p) => ({
        ...p,
        [site]: ok
          ? this.i18n.translate('run.probe.ok', { items: r.items })
          : this.i18n.translate('run.probe.problem', { status: r.status }),
      }));
    } catch (e) {
      this.probes.update((p) => ({ ...p, [site]: this.api.errorMessage(e) }));
    }
  }
}
