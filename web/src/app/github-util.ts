import { RunStatus } from './models';

/** Base64 che regge i caratteri non ASCII (giapponese, accenti). */
export function b64encode(text: string): string {
  let bin = '';
  new TextEncoder().encode(text).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

export function b64decode(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Parte della risposta di GET /actions/workflows/.../runs che ci serve. */
export interface GhRun {
  id: number;
  status: string;
  conclusion: string | null;
  run_started_at: string | null;
  updated_at: string | null;
  html_url: string;
}

/** run.json scritto da export_results.py nel branch `data`. */
export interface RunJson {
  run_id: string | null;
  exit_code: number;
  finished: string;
  log: string[];
}

export function toRunStatus(run: GhRun | undefined, runJson: RunJson | null): RunStatus {
  const base: RunStatus = {
    state: 'idle',
    platforms: [],
    workers: 0,
    started: null,
    finished: null,
    exit_code: null,
    progress: { done: 0, total: 0 },
    log: [],
    run_url: null,
  };
  if (!run) return base;
  const completed = run.status === 'completed';
  const state = !completed
    ? 'running'
    : run.conclusion === 'success'
      ? 'done'
      : run.conclusion === 'cancelled'
        ? 'stopped'
        : 'failed';
  const mine = !!runJson && String(runJson.run_id) === String(run.id);
  return {
    ...base,
    state,
    started: run.run_started_at,
    finished: completed ? run.updated_at : null,
    exit_code: mine ? runJson!.exit_code : null,
    log: mine ? runJson!.log : [],
    run_url: run.html_url,
  };
}
