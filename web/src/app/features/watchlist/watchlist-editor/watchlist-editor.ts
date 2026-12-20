import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoService, TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../../core/api.service';
import { EDIT_WATCHLIST_URL } from '../../../core/github.config';
import { Group } from '../../../core/models';
import {
  Draft,
  WatchlistOp,
  deleteOp,
  duplicateDraft,
  emptyDraft,
  filterGroups,
  fromDraft,
  moveGroup,
  reorderOp,
  testRules,
  toDraft,
  upsertOp,
  validateDraft,
  watchlistIssueUrl,
} from '../watchlist-util';

@Component({
  selector: 'app-watchlist-editor',
  imports: [TranslocoPipe],
  templateUrl: './watchlist-editor.html',
  styleUrl: './watchlist-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WatchlistEditor {
  protected readonly api = inject(ApiService);
  private readonly i18n = inject(TranslocoService);

  protected readonly groups = signal<Group[]>([]);
  protected readonly index = signal(-1); // -1 = gruppo nuovo, non ancora salvato
  protected readonly draft = signal<Draft | null>(null);
  protected readonly message = signal('');
  protected readonly isError = signal(false);
  protected readonly busy = signal(false);
  /** Aperta la issue su GitHub: in attesa che il workflow applichi la modifica. */
  protected readonly waiting = signal(false);
  protected readonly query = signal('');
  protected readonly testTitle = signal('');
  protected readonly visible = computed(() => filterGroups(this.groups(), this.query()));
  protected readonly testResult = computed(() => {
    const d = this.draft();
    const title = this.testTitle().trim();
    return d && title ? testRules(d, title) : null;
  });
  private readonly otherNames = computed(() =>
    this.groups()
      .map((g) => g.name)
      .filter((_, i) => i !== this.index()),
  );

  constructor() {
    // carica quando ci si connette e quando si cambia modalita' (locale <-> GitHub)
    effect(() => {
      this.api.mode();
      if (this.api.connected() === true) {
        untracked(() => {
          this.index.set(-1);
          this.draft.set(null);
          this.waiting.set(false);
          void this.load();
        });
      }
    });
  }

  private async load(): Promise<void> {
    if (this.api.connected() === false) return;
    try {
      this.groups.set(await this.api.watchlist());
      this.say('');
    } catch (e) {
      this.say(this.api.errorMessage(e), true);
    }
  }

  /** Dopo aver inviato la issue: rilegge watchlist.json (una chiamata, niente polling). */
  protected async reload(): Promise<void> {
    this.index.set(-1);
    this.draft.set(null);
    this.waiting.set(false);
    await this.load();
  }

  private say(text: string, error = false): void {
    this.message.set(text);
    this.isError.set(error);
    if (text === '' || error) this.waiting.set(false);
  }

  protected select(i: number): void {
    this.index.set(i);
    this.draft.set(i >= 0 ? toDraft(this.groups()[i]) : emptyDraft());
  }

  protected add(): void {
    this.select(-1);
  }

  protected duplicate(): void {
    const g = this.groups()[this.index()];
    if (!g) return;
    this.index.set(-1);
    this.draft.set(duplicateDraft(g, this.groups().map((x) => x.name)));
  }

  protected setQuery(e: Event): void {
    this.query.set((e.target as HTMLInputElement).value);
  }

  protected setTestTitle(e: Event): void {
    this.testTitle.set((e.target as HTMLInputElement).value);
  }

  protected set(field: keyof Draft, e: Event): void {
    const value = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.draft.update((d) => (d ? { ...d, [field]: value } : d));
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    const err = validateDraft(d, this.otherNames());
    if (err) return this.say(this.i18n.translate(err), true);
    const next = [...this.groups()];
    const group = fromDraft(d);
    const i = this.index();
    if (i >= 0) next[i] = group;
    else next.push(group);
    await this.commit(
      upsertOp(i >= 0 ? this.groups()[i] : null, group),
      next,
      i >= 0 ? i : next.length - 1,
      this.i18n.translate('watchlist.saved', { name: group.name }),
    );
  }

  protected async remove(): Promise<void> {
    const i = this.index();
    const g = this.groups()[i];
    if (!g || !window.confirm(this.i18n.translate('watchlist.confirmDelete', { name: g.name })))
      return;
    const next = this.groups().filter((_, k) => k !== i);
    await this.commit(deleteOp(g), next, -2, this.i18n.translate('watchlist.deleted', { name: g.name }));
  }

  protected async move(delta: number): Promise<void> {
    const i = this.index();
    const next = moveGroup(this.groups(), i, delta);
    if (i < 0 || next.every((g, k) => g === this.groups()[k])) return;
    await this.commit(reorderOp(next), next, i + delta, this.i18n.translate('watchlist.moved'));
  }

  /**
   * Locale: scrive subito watchlist.json tramite api.py. GitHub: apre la issue gia' compilata e aspetta che
   * l'utente la invii (il workflow apply-watchlist.yml fa il resto).
   */
  private async commit(op: WatchlistOp, next: Group[], selectAfter: number, okText: string): Promise<void> {
    if (this.api.mode() === 'github') {
      const url = watchlistIssueUrl(op);
      if (!url) {
        // Gruppo troppo grande per un link: si ripiega sulla pagina di modifica di watchlist.json.
        window.open(EDIT_WATCHLIST_URL, '_blank', 'noopener,noreferrer');
        return this.say(this.i18n.translate('watchlist.error.tooLong'), true);
      }
      window.open(url, '_blank', 'noopener,noreferrer');
      this.say(this.i18n.translate('watchlist.issueOpened'));
      this.waiting.set(true);
      return;
    }
    this.busy.set(true);
    try {
      await this.api.putWatchlist(next);
      this.groups.set(next);
      if (selectAfter === -2) {
        this.index.set(-1);
        this.draft.set(null);
      } else this.select(selectAfter);
      this.say(okText);
    } catch (e) {
      this.say(this.api.errorMessage(e), true);
    } finally {
      this.busy.set(false);
    }
  }
}
