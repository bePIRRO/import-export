import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { AppNav, Tab } from './app-nav';
import { provideTestI18n } from '../../testing';

describe('AppNav', () => {
  async function render(tab: Tab = 'run') {
    TestBed.configureTestingModule({ providers: [provideTestI18n()] });
    await firstValueFrom(TestBed.inject(TranslocoService).load('it'));
    const fixture = TestBed.createComponent(AppNav);
    fixture.componentRef.setInput('tab', tab);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const buttons = () => [...el.querySelectorAll('nav.nav-pills button')] as HTMLButtonElement[];
    return { fixture, el, buttons };
  }

  it('shows the four translated tabs in order', async () => {
    const { buttons } = await render();
    expect(buttons().map((b) => b.textContent?.trim())).toEqual([
      'Esegui',
      'Risultati',
      'Preferiti',
      'Watchlist',
    ]);
  });

  it('marks only the current tab active', async () => {
    const { buttons } = await render('favorites');
    expect(buttons().map((b) => b.classList.contains('active'))).toEqual([false, false, true, false]);
    expect(buttons()[2].getAttribute('aria-current')).toBe('page');
    expect(buttons()[0].hasAttribute('aria-current')).toBe(false);
  });

  it('clicking a tab updates the two-way bound value', async () => {
    const { fixture, buttons } = await render();
    buttons()[3].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.tab()).toBe('watchlist');
    expect(buttons()[3].classList.contains('active')).toBe(true);
  });
});
