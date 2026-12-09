import { HttpClient } from '@angular/common/http';
import { EnvironmentProviders, Injectable, makeEnvironmentProviders, inject, isDevMode } from '@angular/core';
import { Translation, TranslocoLoader, provideTransloco } from '@jsverse/transloco';

@Injectable({ providedIn: 'root' })
export class HttpLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(lang: string) {
    // Relative URL, so it works under the GitHub Pages base href.
    return this.http.get<Translation>(`i18n/${lang}.json`);
  }
}

export function provideI18n(): EnvironmentProviders {
  return makeEnvironmentProviders(provideTransloco({
    config: {
      availableLangs: ['it'],
      defaultLang: 'it',
      reRenderOnLangChange: true,
      prodMode: !isDevMode(),
    },
    loader: HttpLoader,
  }));
}
