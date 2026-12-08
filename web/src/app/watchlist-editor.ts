import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ApiService } from './api.service';
import { EDIT_WATCHLIST_URL } from './github.config';
import { Group } from './models';
import { Draft, emptyDraft, fromDraft, toDraft, validateDraft } from './watchlist-util';

@Component({
  selector: 'app-watchlist-editor',
  template: `
    <section class="card">
      <h2>Watchlist</h2>
      <p class="hint">
        Ogni gruppo è un cerchio da cercare. Le regole sono espressioni regolari (Python, senza
        distinzione fra maiuscole e minuscole) applicate al titolo. Un elenco per riga.
        @if (api.mode() === 'github') {
          Qui la watchlist è solo da leggere. Per cambiarla modifica <code>watchlist.json</code> su
          GitHub (<a [href]="editUrl" target="_blank" rel="noopener noreferrer"
            >Modifica watchlist.json</a
          >): lo storico di GitHub fa da copia di sicurezza. Il prossimo giro controlla le regole e
          si ferma subito se sono sbagliate.
        } @else {
          Prima di ogni salvataggio il server tiene una copia in <code>watchlist.json.bak</code>.
        }
      </p>
      @if (message()) {
        <p [class]="isError() ? 'error' : 'ok'">{{ message() }}</p>
      }
      <div class="editor">
        <ul class="groups">
          @if (!api.readOnly()) {
            <li><button type="button" class="small" (click)="add()">+ Nuovo gruppo</button></li>
          }
          @for (g of groups(); track $index) {
            <li [class.active]="$index === index()">
              <button type="button" class="link" (click)="select($index)">{{ g.name }}</button>
            </li>
          }
        </ul>

        @if (draft(); as d) {
          <form (submit)="$event.preventDefault(); save()">
            <label
              >Nome
              <input [value]="d.name" (input)="set('name', $event)" [disabled]="api.readOnly()"
            /></label>
            <label
              >Prezzo massimo (¥)
              <input
                [value]="d.maxPrice"
                (input)="set('maxPrice', $event)"
                inputmode="numeric"
                [disabled]="api.readOnly()"
            /></label>
            <label
              >Ricerche inviate al sito (una per riga)
              <textarea
                rows="4"
                [value]="d.queries"
                (input)="set('queries', $event)"
                [disabled]="api.readOnly()"
              ></textarea>
            </label>
            <label
              >Regole "tutte" (must): devono combaciare tutte
              <textarea
                rows="3"
                [value]="d.must"
                (input)="set('must', $event)"
                [disabled]="api.readOnly()"
              ></textarea>
            </label>
            <label
              >Regole "almeno una" (any)
              <textarea
                rows="3"
                [value]="d.any"
                (input)="set('any', $event)"
                [disabled]="api.readOnly()"
              ></textarea>
            </label>
            <label
              >Esclusioni (exclude)
              <textarea
                rows="3"
                [value]="d.exclude"
                (input)="set('exclude', $event)"
                [disabled]="api.readOnly()"
              ></textarea>
            </label>
            @if (!api.readOnly()) {
              <div class="row">
                <button type="submit" class="primary" [disabled]="busy()">Salva</button>
                <button type="button" (click)="select(index())" [disabled]="busy()">
                  Annulla modifiche
                </button>
                @if (index() >= 0) {
                  <button type="button" class="danger" (click)="remove()" [disabled]="busy()">
                    Elimina gruppo
                  </button>
                }
              </div>
            }
          </form>
        } @else {
          <p class="hint">Scegli un gruppo a sinistra.</p>
        }
      </div>
    </section>
  `,
})
export class WatchlistEditor {
  protected readonly api = inject(ApiService);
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

  protected set(field: keyof Draft, e: Event): void {
    const value = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.draft.update((d) => (d ? { ...d, [field]: value } : d));
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (!d || this.api.readOnly()) return;
    const err = validateDraft(d, this.otherNames());
    if (err) return this.say(err, true);
    const next = [...this.groups()];
    const group = fromDraft(d);
    const i = this.index();
    if (i >= 0) next[i] = group;
    else next.push(group);
    await this.push(next, i >= 0 ? i : next.length - 1, `Gruppo "${group.name}" salvato.`);
  }

  protected async remove(): Promise<void> {
    const i = this.index();
    const g = this.groups()[i];
    if (this.api.readOnly() || !g || !window.confirm(`Eliminare il gruppo "${g.name}"?`)) return;
    const next = this.groups().filter((_, k) => k !== i);
    await this.push(next, -2, `Gruppo "${g.name}" eliminato.`);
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
