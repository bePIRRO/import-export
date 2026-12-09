import { EnvironmentProviders, Injectable, makeEnvironmentProviders } from '@angular/core';
import { Translation, TranslocoLoader, provideTransloco } from '@jsverse/transloco';
import { of } from 'rxjs';
import it from '../../public/i18n/it.json';

@Injectable({ providedIn: 'root' })
export class StaticLoader implements TranslocoLoader {
  getTranslation() {
    return of(it as Translation);
  }
}

export function provideTestI18n(): EnvironmentProviders {
  return makeEnvironmentProviders(provideTransloco({
    config: { availableLangs: ['it'], defaultLang: 'it', prodMode: true },
    loader: StaticLoader,
  }));
}
