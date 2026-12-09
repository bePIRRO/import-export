import { InjectionToken } from '@angular/core';

/** Repository che ospita il tracker. Il branch `data` contiene lo stato dei giri su GitHub Actions. */
export const OWNER = 'bePIRRO';
export const REPO = 'import-export';
export const MAIN_BRANCH = 'main';
export const DATA_BRANCH = 'data';
export const WORKFLOW_FILE = 'run-tracker.yml';
export const WATCHLIST_PATH = 'watchlist.json';

export const GH_API = `https://api.github.com/repos/${OWNER}/${REPO}`;
export const GH_RAW = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${DATA_BRANCH}`;

/** Pagine di GitHub dove si avvia un giro e si modifica la watchlist (serve il login a GitHub, non un token). */
export const RUN_WORKFLOW_URL = `https://github.com/${OWNER}/${REPO}/actions/workflows/${WORKFLOW_FILE}`;
export const EDIT_WATCHLIST_URL = `https://github.com/${OWNER}/${REPO}/edit/${MAIN_BRANCH}/${WATCHLIST_PATH}`;

/** Siti che il workflow sa scansionare da GitHub (jmty e' escluso: spento di default). */
export const GH_PLATFORMS: Record<string, string> = {
  yahoo: 'Yahoo Auctions',
  paypay: 'PayPayフリマ',
  rakuma: 'Rakuma',
};

/**
 * Indirizzo del Worker Cloudflare che salva la watchlist da GitHub (PUT {WORKER_URL}/watchlist).
 * Vuoto finche' il proprietario non lo pubblica e ci scrive l'indirizzo (senza barra finale).
 */
export const WORKER_URL = '';
export const WORKER_URL_TOKEN = new InjectionToken<string>('WORKER_URL', {
  providedIn: 'root',
  factory: () => WORKER_URL,
});
