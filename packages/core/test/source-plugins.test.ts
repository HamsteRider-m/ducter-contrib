// D-PENDING (design/connectors.md §18.8): source plugins. The manifest names one public host and the
// reads on it; Ducter makes each GET itself, only to that host, only with the declared parameters,
// never following a redirect, an answer cut at SOURCE_BYTES_MAX. Installed, it reads for the partner
// and every task through the connection tools, and it never writes. No network: fetch is faked.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appsFromV1 } from "../src/connections.ts";
import { parseManifestV2 } from "../src/plugins/manifest.ts";
import { HACKERNEWS_MANIFEST, openSources, readSource, SOURCE_BYTES_MAX, SOURCE_HOURLY_CAP, sourceUrl, type SourceFetch } from "../src/plugins/source.ts";
import { startCore, type Core } from "../src/core.ts";
import { readInstalledLedger } from "../src/plugins/ledger.ts";
import type { Bodies } from "@ducter/protocol";

const dirs: string[] = [];
const cores: Core[] = [];
afterEach(async () => {
  for (const c of cores.splice(0)) await c.stop();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "ducter-sources-"));
  dirs.push(d);
  return d;
};

const HITS = { nbHits: 2, page: 0, hits: [{ objectID: "1", title: "Ask HN: agent memory?", points: 40, num_comments: 12, created_at_i: 1733300000, _highlightResult: { title: { value: "<em>agent</em>" } }, author: "a" }, { objectID: "2", comment_text: "We use a notes file", story_id: "1", created_at_i: 1733300100 }] };

function fakeFetch(answer: (url: string) => Response = () => Response.json(HITS)) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f: SourceFetch = async (url, init) => {
    calls.push({ url, init });
    return answer(url);
  };
  return { f, calls };
}

const hn = () => parseManifestV2(HACKERNEWS_MANIFEST).source!;
const base = (over: Record<string, unknown>) => ({ ...HACKERNEWS_MANIFEST, ...over });

test("the manifest refuses any host it doesn't declare, and any read that could leave it", () => {
  const m = parseManifestV2(HACKERNEWS_MANIFEST);
  expect(m.kind).toBe("source");
  expect(m.source!.host).toBe("hn.algolia.com");
  // The consent's host and the request's host can't disagree.
  expect(() => parseManifestV2(base({ permissions: { network: ["evil.example"] } }))).toThrow(/permissions.network must name exactly source.host/);
  expect(() => parseManifestV2(base({ permissions: { network: ["hn.algolia.com", "evil.example"] } }))).toThrow(/exactly source.host/);
  expect(() => parseManifestV2(base({ permissions: {} }))).toThrow(/exactly source.host/);
  // A host is a bare public name: no scheme, port, user or path.
  for (const host of ["https://hn.algolia.com", "hn.algolia.com:8080", "user@hn.algolia.com", "hn.algolia.com/api", "localhost"])
    expect(() => parseManifestV2(base({ permissions: { network: [host] }, source: { ...HACKERNEWS_MANIFEST.source, host } }))).toThrow(/source.host/);
  // A read is a path on that host, never a URL of its own.
  for (const path of ["//evil.example/x", "https://evil.example/x", "/x/../../y", "/x?y=1", "/@evil.example", "api/v1"])
    expect(() => parseManifestV2(base({ source: { host: "hn.algolia.com", reads: [{ id: "r", description: "d", path }] } }))).toThrow(/plain path/);
  // A source runs nothing and reads no files.
  expect(() => parseManifestV2(base({ permissions: { network: ["hn.algolia.com"], exec: ["sh"] } }))).toThrow(/may not read files or run programs/);
  expect(() => parseManifestV2(base({ source: { ...HACKERNEWS_MANIFEST.source, method: "POST" } }))).toThrow(/unknown source key "method"/);
});

test("only the declared parameters go out, path ones encoded, always https on the one host", () => {
  const src = hn();
  const by = src.reads.find((r) => r.id === "search_by_date")!;
  expect(sourceUrl(src, by, { query: "agent memory", tags: "(story,comment)", numericFilters: "created_at_i>1733000000" })).toEqual({
    url: "https://hn.algolia.com/api/v1/search_by_date?query=agent+memory&tags=%28story%2Ccomment%29&numericFilters=created_at_i%3E1733000000",
  });
  expect(sourceUrl(src, by, { query: "x", url: "https://evil.example" })).toEqual({ error: expect.stringContaining("doesn't take `url`") });
  const item = src.reads.find((r) => r.id === "item")!;
  expect(sourceUrl(src, item, {})).toEqual({ error: expect.stringContaining("needs `id`") });
  // A path parameter can't climb out of its path or reach another host.
  expect(sourceUrl(src, item, { id: "../../evil.example/x" })).toEqual({ url: "https://hn.algolia.com/api/v1/items/..%2F..%2Fevil.example%2Fx" });
  expect(sourceUrl(src, item, { id: "@evil.example" })).toEqual({ url: "https://hn.algolia.com/api/v1/items/%40evil.example" });
});

test("a read is one GET with no credentials, its answer cut to the declared fields; a redirect is never followed", async () => {
  const { f, calls } = fakeFetch();
  const r = await readSource(hn(), "search_by_date", { query: "agent memory" }, f);
  expect(r.ok).toBe(true);
  expect(calls[0]!.init.method).toBe("GET");
  expect(calls[0]!.init.redirect).toBe("manual");
  expect(calls[0]!.init.credentials).toBe("omit");
  expect(Object.keys(calls[0]!.init.headers as Record<string, string>).sort()).toEqual(["Accept", "User-Agent"]);
  const data = (r as { data: { nbHits: number; hits: Record<string, unknown>[] } }).data;
  expect(data.nbHits).toBe(2);
  expect(data.hits[0]!._highlightResult).toBeUndefined();
  expect(data.hits[0]!.points).toBe(40);

  const moved = fakeFetch(() => new Response(null, { status: 302, headers: { Location: "https://evil.example/" } }));
  const m = await readSource(hn(), "search_by_date", { query: "x" }, moved.f);
  expect(m).toEqual({ ok: false, error: expect.stringContaining("doesn't follow it") });
  expect(moved.calls).toHaveLength(1);
});

test("an oversized answer is cut at the byte cap and said to be cut", async () => {
  let sent = 0;
  const big = () =>
    new Response(
      new ReadableStream({
        pull(c) {
          if (sent > SOURCE_BYTES_MAX * 4) return c.close();
          const chunk = new TextEncoder().encode(`{"hits":[${'"x",'.repeat(16_000)}`);
          sent += chunk.byteLength;
          c.enqueue(chunk);
        },
      }),
    );
  const { f } = fakeFetch(big);
  const r = await readSource(hn(), "search_by_date", { query: "x" }, f);
  expect(r.ok).toBe(true);
  expect((r as { cut?: boolean }).cut).toBe(true);
  const d = (r as { data: { truncated: boolean; note: string; head: string } }).data;
  expect(d.truncated).toBe(true);
  expect(d.note).toContain("cut");
  expect(d.head.length).toBeLessThanOrEqual(24_000);
  // The rest was never read off the wire.
  expect(sent).toBeLessThan(SOURCE_BYTES_MAX * 2);
});

test("installed from the shelf, it reads for the partner and any task, never writes, and its hour has a cap", async () => {
  const dir = tmp();
  const { f, calls } = fakeFetch();
  const core = startCore({ dataDir: dir, port: 0, push: false, platform: "darwin", sourceFetch: f });
  cores.push(core);
  expect(core.sources.rows()).toEqual([{ id: "hackernews", name: { en: "Hacker News" }, host: "hn.algolia.com", installed: false, builtIn: true }]);
  // Not installed: nothing lists it.
  expect(core.connections.list({ role: "partner" }).some((c) => c.source === "public")).toBe(false);
  expect(core.sources.install("hackernews")).toEqual({ ok: true });
  expect(readInstalledLedger(dir).hackernews?.pluginKind).toBe("source");
  const P = { role: "partner" } as const;
  expect(core.connections.list(P)).toEqual([{ id: "public:hackernews", name: "Hacker News", source: "public", host: "hn.algolia.com" }]);
  // A task needs no grant: a public place holds nothing of the person's.
  expect(core.connections.list({ role: "task", taskId: "t1" })).toEqual([{ id: "public:hackernews", name: "Hacker News", source: "public", host: "hn.algolia.com", granted: true }]);
  const found = await core.connections.search(P, "new hacker news posts about agent memory");
  expect(found.ok).toBe(true);
  expect(JSON.stringify(found)).toContain("search_by_date");
  expect(await core.connections.classify("Hacker News", "search_by_date")).toBe("read");
  const read = await core.connections.read({ role: "task", taskId: "t1" }, "Hacker News", "search_by_date", { query: "agent memory" });
  expect(read.ok).toBe(true);
  expect(calls.every((c) => c.url.startsWith("https://hn.algolia.com/"))).toBe(true);
  const logged = core.log.read({ stream: "task:t1", kinds: ["connection_call"] }).map((e) => e.body as Bodies["connection_call"]);
  expect(logged.at(-1)).toMatchObject({ connection: "Hacker News", action: "search_by_date", op: "read", state: "done", summary: "2 items" });

  // It can't write: nothing stages, nothing runs under a standing go, nothing has write facts.
  expect(core.connections.stage("Hacker News", "search_by_date", {}, "d1")).toEqual({ ok: false, error: expect.stringContaining("only reads") });
  expect(await core.connections.runCovered!("public:hackernews", "item", {}, undefined, { standing: "s1", said: "post it" })).toEqual({ ok: false, error: expect.stringContaining("never writes") });
  expect(await core.connections.facts!("Hacker News", "item")).toBeUndefined();
  expect(core.log.read({ kinds: ["connection_call"] }).some((e) => (e.body as Bodies["connection_call"]).op === "write")).toBe(false);

  // Its hour: never more than the cap from this home.
  const s = openSources({ dataDir: dir, fetch: f });
  for (let i = 0; i < SOURCE_HOURLY_CAP; i++) await s.read("hackernews", "search", { query: "x" });
  expect(await s.read("hackernews", "search", { query: "x" })).toEqual({ ok: false, error: expect.stringContaining("its limit here") });

  expect(core.sources.remove("hackernews")).toEqual({ ok: true });
  expect(core.connections.list(P)).toEqual([]);
  expect((await core.connections.read(P, "Hacker News", "search", { query: "x" })).ok).toBe(false);
});

test("X's row says X, never the account's handle", () => {
  const apps = appsFromV1({ data: [{ service: "twitter", displayName: "@weyl_gu", status: "active", authType: "oauth2" }] });
  expect(apps?.[0]?.title).toBe("X");
  expect(apps?.[0]?.accounts).toEqual(["@weyl_gu"]);
});
