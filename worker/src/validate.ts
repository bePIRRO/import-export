// Mirrors api.validate_watchlist (api.py) except that regexes are not compiled:
// the real regex check happens in the GitHub Actions run workflow.
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

export function validateWatchlist(data: unknown): string | null {
  if (!Array.isArray(data) || data.length === 0) {
    return "The watchlist must be a non-empty list of groups.";
  }
  const names = new Set<string>();
  for (let i = 0; i < data.length; i++) {
    const g = data[i];
    let where = `Group ${i + 1}`;
    if (!isObj(g)) return `${where}: must be an object.`;
    const name = g.name;
    if (!isText(name)) return `${where}: 'name' is required.`;
    where = `Group '${name}'`;
    if (names.has(name)) return `${where}: duplicate name.`;
    names.add(name);
    const qs = g.queries;
    if (!Array.isArray(qs) || qs.length === 0 || !qs.every(isText)) {
      return `${where}: 'queries' must be a non-empty list of strings.`;
    }
    const mp = g.max_price_jpy;
    if (mp !== undefined && mp !== null && (typeof mp !== "number" || !Number.isInteger(mp) || mp <= 0)) {
      return `${where}: 'max_price_jpy' must be a positive integer.`;
    }
    for (const field of ["must", "any", "exclude"]) {
      const v = field in g ? g[field] : [];
      if (!Array.isArray(v) || !v.every((x) => typeof x === "string" && x !== "")) {
        return `${where}: '${field}' must be a list of strings.`;
      }
    }
    const must = g.must as unknown[] | undefined;
    const any = g.any as unknown[] | undefined;
    if (!(must && must.length) && !(any && any.length)) {
      return `${where}: at least one rule in 'must' or 'any' is required.`;
    }
  }
  return null;
}
