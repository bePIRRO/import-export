import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export type Tab = 'run' | 'results' | 'favorites' | 'watchlist';

/** Schede nell'ordine in cui compaiono; l'etichetta e' la chiave `nav.<tab>` di it.json. */
export const TABS: readonly Tab[] = ['run', 'results', 'favorites', 'watchlist'];

@Component({
  selector: 'app-nav',
  imports: [TranslocoPipe],
  templateUrl: './app-nav.html',
  styleUrl: './app-nav.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppNav {
  /** Scheda attiva: si usa con `[(tab)]="..."`. */
  readonly tab = model.required<Tab>();
  protected readonly tabs = TABS;
}
