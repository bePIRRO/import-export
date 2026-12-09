import { describe, expect, it } from "vitest";
import { handle, type Env } from "./handler";

const ORIGIN = "https://bepirro.github.io";
const ENV: Env = { APP_PASSWORD: "correct-horse-battery", GITHUB_TOKEN: "ghp_fake" };
const SHA = "0123456789abcdef0123456789abcdef01234567";
const GOOD = [{ name: "A", queries: ["q"], must: ["x"] }];

type Call = { url: string; init?: RequestInit };
function fakeFetch(responses: Array<{ status: number; body?: unknown }>) {
  const calls: Call[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const r = responses.shift() ?? { status: 500 };
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

function put(body: string, headers: Record<string, string> = {}) {
  return new Request("https://w.example/watchlist", {
    method: "PUT",
    body,
    headers: { Origin: ORIGIN, Authorization: `Bearer ${ENV.APP_PASSWORD}`, "If-Match": SHA, ...headers },
  });
}

describe("handle", () => {
  it("rejects a disallowed origin with 403", async () => {
    const { fn, calls } = fakeFetch([]);
    const res = await handle(put(JSON.stringify(GOOD), { Origin: "https://evil.example" }), ENV, fn);
    expect(res.status).toBe(403);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(calls.length).toBe(0);
  });
  it("rejects the 127.0.0.1:4200 origin with 403", async () => {
    const { fn, calls } = fakeFetch([]);
    const res = await handle(put(JSON.stringify(GOOD), { Origin: "http://127.0.0.1:4200" }), ENV, fn);
    expect(res.status).toBe(403);
    expect(calls.length).toBe(0);
  });
  it("rejects a missing origin with 403", async () => {
    const { fn } = fakeFetch([]);
    const req = new Request("https://w.example/watchlist", {
      method: "PUT",
      body: JSON.stringify(GOOD),
      headers: { Authorization: `Bearer ${ENV.APP_PASSWORD}` },
    });
    expect((await handle(req, ENV, fn)).status).toBe(403);
  });
  it("rejects a wrong password with 401 and makes no GitHub call", async () => {
    const { fn, calls } = fakeFetch([]);
    const res = await handle(put(JSON.stringify(GOOD), { Authorization: "Bearer nope" }), ENV, fn);
    expect(res.status).toBe(401);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(calls.length).toBe(0);
  });
  it("rejects a missing authorization header with 401", async () => {
    const { fn } = fakeFetch([]);
    const req = new Request("https://w.example/watchlist", {
      method: "PUT",
      body: JSON.stringify(GOOD),
      headers: { Origin: ORIGIN },
    });
    expect((await handle(req, ENV, fn)).status).toBe(401);
  });
  it("rejects an empty bearer when APP_PASSWORD is empty (fails closed)", async () => {
    const { fn, calls } = fakeFetch([]);
    const res = await handle(
      put(JSON.stringify(GOOD), { Authorization: "Bearer " }),
      { APP_PASSWORD: "", GITHUB_TOKEN: "t" },
      fn,
    );
    expect([401, 500]).toContain(res.status);
    expect(res.status).not.toBe(200);
    expect(calls.length).toBe(0);
  });
  it("fails closed with 500 when a secret is missing", async () => {
    for (const env of [
      { GITHUB_TOKEN: "t" },
      { APP_PASSWORD: "p" },
      { APP_PASSWORD: "", GITHUB_TOKEN: "t" },
      { APP_PASSWORD: "p", GITHUB_TOKEN: "" },
    ]) {
      const { fn, calls } = fakeFetch([]);
      const res = await handle(put(JSON.stringify(GOOD), { Authorization: "Bearer p" }), env as unknown as Env, fn);
      expect(res.status).toBe(500);
      expect(calls.length).toBe(0);
    }
  });
  it("rejects a body over 64 KiB with 413", async () => {
    const { fn, calls } = fakeFetch([]);
    const big = JSON.stringify([{ ...GOOD[0], pad: "x".repeat(70 * 1024) }]);
    const res = await handle(put(big), ENV, fn);
    expect(res.status).toBe(413);
    expect(calls.length).toBe(0);
  });
  it("rejects non-JSON with 400", async () => {
    const { fn } = fakeFetch([]);
    expect((await handle(put("not json"), ENV, fn)).status).toBe(400);
  });
  it("rejects an invalid watchlist with 422 and no GitHub call", async () => {
    const { fn, calls } = fakeFetch([]);
    const res = await handle(put("[]"), ENV, fn);
    expect(res.status).toBe(422);
    expect(typeof (await res.json() as { error: string }).error).toBe("string");
    expect(calls.length).toBe(0);
  });
  it("rejects a missing or malformed If-Match with 400 and no GitHub call", async () => {
    for (const bad of ["", "not a sha!", "abc"]) {
      const { fn, calls } = fakeFetch([]);
      const res = await handle(put(JSON.stringify(GOOD), { "If-Match": bad }), ENV, fn);
      expect(res.status).toBe(400);
      expect(calls.length).toBe(0);
    }
  });
  it("commits with the client's sha, makes one GitHub call, and returns the new sha", async () => {
    const { fn, calls } = fakeFetch([{ status: 200, body: { content: { sha: "new456" } } }]);
    const data = [{ name: "Cerchi è ¥", queries: ["q"], must: ["x"] }];
    const res = await handle(put(JSON.stringify(data)), ENV, fn);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, sha: "new456" });
    expect(calls.length).toBe(1);
    const url = "https://api.github.com/repos/bePIRRO/import-export/contents/watchlist.json";
    expect(calls[0].url).toBe(url);
    expect(calls[0].init?.method).toBe("PUT");
    const sent = JSON.parse(String(calls[0].init?.body));
    expect(sent.sha).toBe(SHA);
    expect(sent.branch).toBe("main");
    expect(sent.message).toBe("chore: update watchlist from web app");
    const decoded = new TextDecoder().decode(Uint8Array.from(atob(sent.content), (c) => c.charCodeAt(0)));
    expect(decoded).toBe(JSON.stringify(data, null, 1) + "\n");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });
  it("maps a GitHub 409 on write to 409", async () => {
    const { fn } = fakeFetch([{ status: 409 }]);
    const res = await handle(put(JSON.stringify(GOOD)), ENV, fn);
    expect(res.status).toBe(409);
    expect(typeof (await res.json() as { error: string }).error).toBe("string");
  });
  it("maps a GitHub 422 on write to 409", async () => {
    const { fn } = fakeFetch([{ status: 422 }]);
    expect((await handle(put(JSON.stringify(GOOD)), ENV, fn)).status).toBe(409);
  });
  it("maps a GitHub 500 to 502", async () => {
    const { fn } = fakeFetch([{ status: 500 }]);
    expect((await handle(put(JSON.stringify(GOOD)), ENV, fn)).status).toBe(502);
    const b = fakeFetch([{ status: 403 }]);
    expect((await handle(put(JSON.stringify(GOOD)), ENV, b.fn)).status).toBe(502);
  });
  it("never echoes secrets in responses", async () => {
    const { fn } = fakeFetch([{ status: 500 }]);
    const res = await handle(put(JSON.stringify(GOOD)), ENV, fn);
    const text = await res.text();
    expect(text).not.toContain(ENV.GITHUB_TOKEN);
    expect(text).not.toContain(ENV.APP_PASSWORD);
  });
  it("answers the OPTIONS preflight for the Pages origin", async () => {
    const { fn } = fakeFetch([]);
    const req = new Request("https://w.example/watchlist", { method: "OPTIONS", headers: { Origin: ORIGIN } });
    const res = await handle(req, ENV, fn);
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(res.headers.get("Access-Control-Allow-Headers")).toBe("Authorization, Content-Type, If-Match");
    expect(res.headers.get("Access-Control-Allow-Methods")).toBe("PUT, OPTIONS");
  });
  it("returns 404/405 for other routes and methods", async () => {
    const { fn } = fakeFetch([]);
    const a = await handle(new Request("https://w.example/other", { method: "PUT", headers: { Origin: ORIGIN } }), ENV, fn);
    expect(a.status).toBe(404);
    const b = await handle(new Request("https://w.example/watchlist", { method: "GET", headers: { Origin: ORIGIN } }), ENV, fn);
    expect(b.status).toBe(405);
  });
});
