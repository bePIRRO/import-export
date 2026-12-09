/** Tipi che rispecchiano le risposte dell'API locale (api.py). */

export interface Row {
  nuovo: boolean;
  coerente: boolean;
  sito: string;
  gruppo: string;
  titolo: string;
  prezzo_jpy: number | null;
  eur: number | null;
  url: string;
  trovato_con: string[];
  verifica?: string;
}

export interface Results {
  rows: Row[];
  updated: string | null;
}

export type RunState = 'idle' | 'running' | 'done' | 'failed' | 'stopped';

export interface RunStatus {
  state: RunState;
  platforms: string[];
  workers: number;
  started: string | null;
  finished: string | null;
  exit_code: number | null;
  progress: { done: number; total: number };
  log: string[];
  /** Solo in modalita' GitHub: pagina del giro su github.com. */
  run_url?: string | null;
}

export interface Group {
  name: string;
  queries: string[];
  max_price_jpy?: number;
  must?: string[];
  any?: string[];
  exclude?: string[];
}

export interface Health {
  ok: boolean;
  platforms: Record<string, string>;
}

export interface ProbeResult {
  platform: string;
  status: number | string;
  items: number;
}
