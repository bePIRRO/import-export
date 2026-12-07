/** Repository che ospita il tracker. Il branch `data` contiene lo stato dei giri su GitHub Actions. */
export const OWNER = 'bePIRRO';
export const REPO = 'import-export';
export const MAIN_BRANCH = 'main';
export const DATA_BRANCH = 'data';
export const WORKFLOW_FILE = 'run-tracker.yml';
export const WATCHLIST_PATH = 'watchlist.json';

export const GH_API = `https://api.github.com/repos/${OWNER}/${REPO}`;
export const GH_RAW = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${DATA_BRANCH}`;

/** Siti che il workflow sa scansionare da GitHub (jmty e' escluso: spento di default). */
export const GH_PLATFORMS: Record<string, string> = {
  yahoo: 'Yahoo Auctions',
  paypay: 'PayPayフリマ',
  rakuma: 'Rakuma',
};
