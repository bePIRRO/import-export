import { validateWatchlist } from "./validate";

export type Env = { APP_PASSWORD: string; GITHUB_TOKEN: string };

const ALLOWED_ORIGINS = new Set([
  "https://bepirro.github.io",
  "http://localhost:4200",
]);
const MAX_BODY_BYTES = 64 * 1024;
const FILE_URL = "https://api.github.com/repos/bePIRRO/import-export/contents/watchlist.json";

const enc = new TextEncoder();

function cors(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Authorization, Content-Type, If-Match",
    "Access-Control-Allow-Methods": "PUT, OPTIONS",
    Vary: "Origin",
  };
}

function json(status: number, body: unknown, origin: string | null): Response {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (origin) Object.assign(headers, cors(origin));
  return new Response(JSON.stringify(body), { status, headers });
}

// Constant-time compare: hash both sides to fixed length, then XOR all bytes.
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function toBase64(text: string): string {
  const bytes = enc.encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export async function handle(req: Request, env: Env, fetchFn: typeof fetch): Promise<Response> {
  const origin = req.headers.get("Origin");
  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return new Response(JSON.stringify({ error: "Origin not allowed." }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors(origin) });
  }
  const path = new URL(req.url).pathname;
  if (path !== "/watchlist") return json(404, { error: "Not found." }, origin);
  if (req.method !== "PUT") return json(405, { error: "Method not allowed." }, origin);

  // Fail closed: never run with a missing or empty secret.
  if (!env.APP_PASSWORD || !env.GITHUB_TOKEN) {
    return json(500, { error: "Server is not configured." }, origin);
  }

  const auth = req.headers.get("Authorization") ?? "";
  const m = /^Bearer (.+)$/.exec(auth);
  if (!m || !(await safeEqual(m[1], env.APP_PASSWORD))) {
    return json(401, { error: "Wrong or missing password." }, origin);
  }

  const declared = Number(req.headers.get("Content-Length") ?? 0);
  if (declared > MAX_BODY_BYTES) return json(413, { error: "Body too large." }, origin);
  const text = await req.text();
  if (enc.encode(text).length > MAX_BODY_BYTES) return json(413, { error: "Body too large." }, origin);

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return json(400, { error: "Body is not valid JSON." }, origin);
  }
  const problem = validateWatchlist(data);
  if (problem) return json(422, { error: problem }, origin);

  const sha = req.headers.get("If-Match")?.trim() ?? "";
  if (!/^[0-9a-f]{7,64}$/i.test(sha)) return json(400, { error: "Missing or invalid If-Match sha." }, origin);

  const gh = {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "import-export-watchlist-worker",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  let newSha: string | null = null;
  try {
    // The client sends the sha of the file version it edited. GitHub rejects the
    // commit (409) if the file changed since, so a stale editor cannot overwrite it.
    const put = await fetchFn(FILE_URL, {
      method: "PUT",
      headers: { ...gh, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "chore: update watchlist from web app",
        content: toBase64(JSON.stringify(data, null, 1) + "\n"),
        branch: "main",
        sha,
      }),
    });
    if (put.status === 409 || put.status === 422) {
      return json(409, { error: "The file changed on GitHub. Reload and try again." }, origin);
    }
    if (!put.ok) return json(502, { error: `GitHub write failed (${put.status}).` }, origin);
    const written = ((await put.json().catch(() => ({}))) as { content?: { sha?: unknown } }).content?.sha;
    if (typeof written === "string" && written) newSha = written;
  } catch {
    return json(502, { error: "Could not reach GitHub." }, origin);
  }
  return json(200, { ok: true, sha: newSha }, origin);
}
