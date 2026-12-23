/** Repository che ospita il tracker. Il branch `data` contiene lo stato dei giri su GitHub Actions. */
export const OWNER = 'bePIRRO';
export const REPO = 'import-export';
export const MAIN_BRANCH = 'main';
export const DATA_BRANCH = 'data';
export const WORKFLOW_FILE = 'run-tracker.yml';
export const WATCHLIST_PATH = 'watchlist.json';

/**
 * Visibilita' del repository. Mettere 'private' quando il repo diventa privato (checklist in CLAUDE.md,
 * sezione "Making the repo private"): la modalita' GitHub legge raw.githubusercontent.com e api.github.com senza
 * token, che per un repo privato rispondono 404, e GitHub Pages gratuito richiede un repo pubblico. Con 'private'
 * l'app usa solo l'API locale (src/api.py).
 */
export const REPO_VISIBILITY: 'public' | 'private' = 'public';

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
