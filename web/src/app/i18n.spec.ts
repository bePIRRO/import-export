import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import it_ from '../../public/i18n/it.json';

const SRC = join(process.cwd(), 'src', 'app');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...sourceFiles(p));
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts')) out.push(p);
  }
  return out;
}

const PATTERNS = [
  /'([a-z][A-Za-z]*(?:\.[A-Za-z0-9_]+)+)'\s*\|\s*transloco/g,
  /\bt\('([^']+)'/g,
  /\btranslate\('([^']+)'/g,
  /\binstant\('([^']+)'/g,
  /\.get\('([a-z][A-Za-z]*(?:\.[A-Za-z0-9_]+)+)'/g,
];

function resolveKey(obj: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);
}

function leaves(obj: unknown, prefix = ''): [string, unknown][] {
  if (obj && typeof obj === 'object') {
    return Object.entries(obj).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
  }
  return [[prefix, obj]];
}

describe('i18n', () => {
  it('every translation key used in source exists in it.json', () => {
    const missing: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      for (const re of PATTERNS) {
        for (const m of text.matchAll(re)) {
          if (typeof resolveKey(it_, m[1]) !== 'string') missing.push(`${file}: ${m[1]}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('every key returned by validateDraft resolves in it.json', () => {
    const text = readFileSync(join(SRC, 'features', 'watchlist', 'watchlist-util.ts'), 'utf8');
    const keys = [...text.matchAll(/return '(watchlist\.error\.[A-Za-z]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThanOrEqual(5);
    for (const k of keys) expect(typeof resolveKey(it_, k), k).toBe('string');
  });

  it('it.json has no empty values', () => {
    const empty = leaves(it_).filter(([, v]) => typeof v !== 'string' || v.trim() === '');
    expect(empty).toEqual([]);
  });
});
