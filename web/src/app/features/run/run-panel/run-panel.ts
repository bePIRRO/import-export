import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ApiService } from '../../../core/api.service';
import { RUN_WORKFLOW_URL } from '../../../core/github.config';
import { RunStatus } from '../../../core/models';

@Component({
  selector: 'app-run-panel',
  imports: [TranslocoPipe],
  templateUrl: './run-panel.html',
  styleUrl: './run-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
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
