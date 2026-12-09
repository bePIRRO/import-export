import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoService, TranslocoPipe } from '@jsverse/transloco';
import { ApiService } from '../../core/api.service';
import { EDIT_WATCHLIST_URL } from '../../core/github.config';
import { Group } from '../../core/models';
import { Draft, emptyDraft, fromDraft, toDraft, validateDraft } from './watchlist-util';

@Component({
  selector: 'app-watchlist-editor',
  imports: [TranslocoPipe],
  template: `
    <section class="card mb-3">
      <div class="card-body">
        <h2 class="h5 card-title">{{ 'watchlist.title' | transloco }}</h2>
        <p class="text-body-secondary small">
          {{ 'watchlist.hint' | transloco }}
          @if (api.mode() === 'github') {
            @if (api.watchlistEditable()) {
              {{ 'watchlist.hostedHint' | transloco }}
            } @else {
              {{ 'watchlist.readOnlyHint' | transloco }}<a
                [href]="editUrl"
                target="_blank"
                rel="noopener noreferrer"
                >{{ 'watchlist.editLink' | transloco }}</a
              >{{ 'watchlist.readOnlyHintEnd' | transloco }}
            }
          } @else {
            {{ 'watchlist.localHint' | transloco }}
          }
        </p>
        @if (api.mode() === 'github' && api.watchlistEditable()) {
          <div class="row g-2 align-items-end mb-3">
            <div class="col-12 col-md-6">
              <label class="form-label" for="wl-password">{{
                'watchlist.password.label' | transloco
              }}</label>
              <input
                id="wl-password"
                type="password"
                class="form-control"
                autocomplete="current-password"
                [value]="api.watchlistPassword()"
                (input)="setPassword($event)"
                [placeholder]="'watchlist.password.placeholder' | transloco"
              />
            </div>
            <div class="col-auto">
              <button type="button" class="btn btn-outline-secondary" (click)="api.forgetPassword()">
                {{ 'watchlist.password.forget' | transloco }}
              </button>
            </div>
          </div>
        }
        @if (message()) {
          <div
            role="alert"
            class="alert py-2"
            [class.alert-danger]="isError()"
            [class.alert-success]="!isError()"
          >
            {{ message() }}
          </div>
        }
        <div class="row g-3">
          <div class="col-12 col-md-4 col-lg-3">
            @if (api.watchlistEditable()) {
              <button
                type="button"
                class="btn btn-outline-primary btn-sm mb-2 new-group"
                (click)="add()"
              >
                {{ 'watchlist.new' | transloco }}
              </button>
            }
            <div class="list-group groups-list">
              @for (g of groups(); track $index) {
                <button
                  type="button"
                  class="list-group-item list-group-item-action"
                  [class.active]="$index === index()"
                  (click)="select($index)"
                >
                  {{ g.name }}
                </button>
              }
            </div>
          </div>
          <div class="col-12 col-md-8 col-lg-9">
            @if (draft(); as d) {
              <form class="d-flex flex-column gap-3" (submit)="$event.preventDefault(); save()">
                <div>
                  <label class="form-label" for="wl-name">{{
                    'watchlist.field.name' | transloco
                  }}</label>
                  <input
                    id="wl-name"
                    class="form-control"
                    [value]="d.name"
                    (input)="set('name', $event)"
                    [disabled]="!api.watchlistEditable()"
                  />
                </div>
                <div>
                  <label class="form-label" for="wl-price">{{
                    'watchlist.field.maxPrice' | transloco
                  }}</label>
                  <input
                    id="wl-price"
                    class="form-control"
                    [value]="d.maxPrice"
                    (input)="set('maxPrice', $event)"
                    inputmode="numeric"
                    [disabled]="!api.watchlistEditable()"
                  />
                </div>
                <div>
                  <label class="form-label" for="wl-queries">{{
                    'watchlist.field.queries' | transloco
                  }}</label>
                  <textarea
                    id="wl-queries"
                    class="form-control font-monospace"
                    rows="4"
                    [value]="d.queries"
                    (input)="set('queries', $event)"
                    [disabled]="!api.watchlistEditable()"
                  ></textarea>
                </div>
                <div>
                  <label class="form-label" for="wl-must">{{
                    'watchlist.field.must' | transloco
                  }}</label>
                  <textarea
                    id="wl-must"
                    class="form-control font-monospace"
                    rows="3"
                    [value]="d.must"
                    (input)="set('must', $event)"
                    [disabled]="!api.watchlistEditable()"
                  ></textarea>
                </div>
                <div>
                  <label class="form-label" for="wl-any">{{
                    'watchlist.field.any' | transloco
                  }}</label>
                  <textarea
                    id="wl-any"
                    class="form-control font-monospace"
                    rows="3"
                    [value]="d.any"
                    (input)="set('any', $event)"
                    [disabled]="!api.watchlistEditable()"
                  ></textarea>
                </div>
                <div>
                  <label class="form-label" for="wl-exclude">{{
                    'watchlist.field.exclude' | transloco
                  }}</label>
                  <textarea
                    id="wl-exclude"
                    class="form-control font-monospace"
                    rows="3"
                    [value]="d.exclude"
                    (input)="set('exclude', $event)"
                    [disabled]="!api.watchlistEditable()"
                  ></textarea>
                </div>
                @if (api.watchlistEditable()) {
                  <div class="d-flex flex-wrap gap-2">
                    <button type="submit" class="btn btn-primary" [disabled]="busy()">
                      {{ 'watchlist.save' | transloco }}
                    </button>
                    <button
                      type="button"
                      class="btn btn-outline-secondary"
                      (click)="select(index())"
                      [disabled]="busy()"
                    >
                      {{ 'watchlist.cancel' | transloco }}
                    </button>
                    @if (index() >= 0) {
                      <button
                        type="button"
                        class="btn btn-outline-danger"
                        (click)="remove()"
                        [disabled]="busy()"
                      >
                        {{ 'watchlist.delete' | transloco }}
                      </button>
                    }
                  </div>
                }
              </form>
            } @else {
              <p class="text-body-secondary small">{{ 'watchlist.pick' | transloco }}</p>
            }
          </div>
        </div>
      </div>
    </section>
  `,
})
export class WatchlistEditor {
  protected readonly api = inject(ApiService);
  private readonly i18n = inject(TranslocoService);
  protected readonly editUrl = EDIT_WATCHLIST_URL;

  protected readonly groups = signal<Group[]>([]);
  protected readonly index = signal(-1); // -1 = gruppo nuovo, non ancora salvato
  protected readonly draft = signal<Draft | null>(null);
  protected readonly message = signal('');
  protected readonly isError = signal(false);
  protected readonly busy = signal(false);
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

  private say(text: string, error = false): void {
    this.message.set(text);
    this.isError.set(error);
  }

  protected select(i: number): void {
    this.index.set(i);
    this.draft.set(i >= 0 ? toDraft(this.groups()[i]) : emptyDraft());
  }

  protected add(): void {
    this.select(-1);
  }

  protected setPassword(e: Event): void {
    this.api.setPassword((e.target as HTMLInputElement).value);
  }

  protected set(field: keyof Draft, e: Event): void {
    const value = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.draft.update((d) => (d ? { ...d, [field]: value } : d));
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (!d || !this.api.watchlistEditable()) return;
    const err = validateDraft(d, this.otherNames());
    if (err) return this.say(this.i18n.translate(err), true);
    const next = [...this.groups()];
    const group = fromDraft(d);
    const i = this.index();
    if (i >= 0) next[i] = group;
    else next.push(group);
    await this.push(next, i >= 0 ? i : next.length - 1, this.i18n.translate('watchlist.saved', { name: group.name }));
  }

  protected async remove(): Promise<void> {
    const i = this.index();
    const g = this.groups()[i];
    if (
      !this.api.watchlistEditable() ||
      !g ||
      !window.confirm(this.i18n.translate('watchlist.confirmDelete', { name: g.name }))
    )
      return;
    const next = this.groups().filter((_, k) => k !== i);
    await this.push(next, -2, this.i18n.translate('watchlist.deleted', { name: g.name }));
  }

  private async push(next: Group[], selectAfter: number, okText: string): Promise<void> {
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
