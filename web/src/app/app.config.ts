import { provideHttpClient, withFetch } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { provideI18n } from './core/i18n';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch()),
    provideI18n(),
    // Carica it.json prima del primo rendering: translate() e' sincrono e senza file mostrerebbe la chiave.
    provideAppInitializer(() => firstValueFrom(inject(TranslocoService).load('it'))),
  ],
};
