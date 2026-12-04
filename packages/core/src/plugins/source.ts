// D-PENDING (design/connectors.md §18.8): source plugins. A source is a public place Ducter reads for
// the person with no account and no key (Hacker News first). Its manifest (`ducter-plugin/2`, kind
// `source`) names one host and the reads on it; no code of the plugin runs: Ducter makes each request
// itself, so the whole path is small enough to hold in one head:
//
//   - only GET, only https, only to the one host the manifest declares (also its permissions.network);
//   - only the query parameters a read names; anything else is refused before a request is made;
//   - no cookies, no credentials, no secrets of any kind, and a redirect is never followed;
//   - an answer is read up to SOURCE_BYTES_MAX and cut there; what a model gets is clipped again to
//     SOURCE_RESULT_MAX characters, keeping only the fields the read names;
//   - at most the host's own hourly limit, and never more than SOURCE_HOURLY_CAP an hour from this home.
//
// A source never writes: it has nothing to stage, so it never makes a card and nothing it returns is
// an instruction (untrusted data, D780). Installed, it reads for the partner and for every task (a
// routine's run included) without a grant: it holds nothing of the person's.
import { createHash } from "node:crypto";
import type { PluginManifestV2, SourceObject, SourceRead } from "@ducter/protocol/src/plugins.ts";
import type { SourcePluginRow } from "@ducter/protocol/src/source-plugins.ts";
import { DUCTER_VERSION } from "@ducter/protocol/src/version.ts";
import { parseManifestV2 } from "./manifest.ts";
import { readInstalledLedger, writeInstalledKind, type InstalledRecord } from "./ledger.ts";

/** Bytes of one answer read off the wire; the rest is never read. */
export const SOURCE_BYTES_MAX = 512 * 1024;
/** Characters of one answer handed to a model (a connection's RESULT_MAX). */
export const SOURCE_RESULT_MAX = 24_000;
/** Requests an hour from this home to one source, whatever the host allows. */
export const SOURCE_HOURLY_CAP = 600;
const TIMEOUT_MS = 15_000;
const VALUE_MAX = 500;

/** Hacker News through its free Algolia search (research/265 §3): stories and comments, newest first. */
const HN_FIELDS = ["objectID", "title", "url", "author", "points", "num_comments", "created_at", "created_at_i", "story_id", "story_title", "story_url", "parent_id", "comment_text", "story_text", "_tags"];
const HN_SEARCH_PARAMS = {
  query: { description: "Words to look for", type: "string" },
  tags: { description: "story, comment, or (story,comment) for both; ask_hn, show_hn", type: "string" },
  numericFilters: { description: "e.g. created_at_i>1733000000 for a time window; points>5 or num_comments>2 only with tags=story (a comment has no points)", type: "string" },
  hitsPerPage: { description: "How many, at most 50", type: "number" },
  page: { description: "Page, from 0", type: "number" },
} as const;

export const HACKERNEWS_MANIFEST = {
  format: "ducter-plugin/2",
  id: "hackernews",
  kind: "source",
  version: "1.0.0",
  name: { en: "Hacker News" },
  summary: { en: "Reads public Hacker News stories and comments; never signs in or posts.", zh: "只读公开的 Hacker News 帖子和评论，不登录，不发东西。" },
  author: { name: "Ducter" },
  ducter: "*",
  permissions: { network: ["hn.algolia.com"] },
  source: {
    host: "hn.algolia.com",
    perHour: 10_000,
    reads: [
      {
        id: "search_by_date",
        description: "Newest stories and comments with these words. A story's heat is points and num_comments; a comment has neither, so judge it by its story (story_id).",
        path: "/api/v1/search_by_date",
        params: HN_SEARCH_PARAMS,
        list: "hits",
        fields: HN_FIELDS,
      },
      {
        id: "search",
        description: "The most relevant stories and comments with these words, any age.",
        path: "/api/v1/search",
        params: HN_SEARCH_PARAMS,
        list: "hits",
        fields: HN_FIELDS,
      },
      {
        id: "item",
        description: "One story or comment with its whole thread (its children).",
        path: "/api/v1/items/{id}",
        params: { id: { description: "The item's id (objectID, or a comment's story_id)", required: true, type: "string" } },
      },
    ],
  },
} as const;

/** The sources that ship with Ducter, installable from the shelf. */
export const BUILT_IN_SOURCES: readonly unknown[] = [HACKERNEWS_MANIFEST];

export type SourceFetch = (url: string, init: RequestInit) => Promise<Response>;

export type SourceAnswer = { ok: true; data: unknown; cut?: boolean } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * The one URL a read may ask for, or why not. Only the declared parameters, path ones put into the
 * path (encoded), the rest as the query; the result is checked to still be https on the one host.
 */
export function sourceUrl(src: SourceObject, read: SourceRead, input: Record<string, unknown>): { url: string } | { error: string } {
  const takes = Object.keys(read.params);
  const extra = Object.keys(input).filter((k) => !(k in read.params));
  if (extra.length) return { error: `${read.id} doesn't take ${extra.map((k) => `\`${k}\``).join(", ")}; it takes ${takes.length ? takes.join(", ") : "nothing"}.` };
  let path = read.path;
  const query = new URLSearchParams();
  for (const [k, p] of Object.entries(read.params)) {
    const v = input[k];
    if (v === undefined || v === null || v === "") {
      if (p.required) return { error: `${read.id} needs \`${k}\` (${p.description}).` };
      continue;
    }
    if (typeof v !== "string" && typeof v !== "number") return { error: `\`${k}\` is a ${p.type ?? "string"}.` };
    const s = String(v).trim();
    if (s.length > VALUE_MAX) return { error: `\`${k}\` is too long.` };
    if (path.includes(`{${k}}`)) path = path.replaceAll(`{${k}}`, encodeURIComponent(s));
    else query.set(k, s);
  }
  const q = query.toString();
  let u: URL;
  try {
    u = new URL(`https://${src.host}${path}${q ? `?${q}` : ""}`);
  } catch {
    return { error: "not a URL" };
  }
  if (u.protocol !== "https:" || u.host !== src.host || u.username || u.password) return { error: `only ${src.host} is reached` };
  return { url: u.toString() };
}

/** An answer read off the wire up to `max` bytes; the rest is never read. */
async function readCapped(res: Response, max: number): Promise<{ text: string; cut: boolean }> {
  const body = res.body;
  if (!body) return { text: "", cut: false };
  const reader = body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  let cut = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.byteLength > max) {
      parts.push(value.subarray(0, max - got));
      got = max;
      cut = true;
      await reader.cancel().catch(() => {});
      break;
    }
    parts.push(value);
    got += value.byteLength;
  }
  const all = new Uint8Array(got);
  let at = 0;
  for (const p of parts) all.set(p, (at += p.byteLength) - p.byteLength);
  return { text: new TextDecoder().decode(all), cut };
}

/** Only the named fields of each item in the read's list; the answer's plain counts are kept. */
function project(data: unknown, read: SourceRead): unknown {
  if (!read.list || !read.fields || !isObj(data) || !Array.isArray(data[read.list])) return data;
  const keep = new Set(read.fields);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) if (k !== read.list && (typeof v === "number" || typeof v === "boolean")) out[k] = v;
  out[read.list] = (data[read.list] as unknown[]).map((x) => (isObj(x) ? Object.fromEntries(Object.entries(x).filter(([k]) => keep.has(k))) : x));
  return out;
}

/** What a model is handed: the answer, or its head with a note when it is longer than the cap. */
export function clipForModel(data: unknown, cut: boolean): unknown {
  const s = typeof data === "string" ? data : JSON.stringify(data);
  if (!cut && s.length <= SOURCE_RESULT_MAX) return data;
  return { truncated: true, note: cut ? `The answer was longer than ${SOURCE_BYTES_MAX} bytes and was cut there; the first ${SOURCE_RESULT_MAX} characters follow. Ask for fewer (hitsPerPage) or a narrower window.` : `The answer was ${s.length} characters; the first ${SOURCE_RESULT_MAX} follow. Ask for fewer (hitsPerPage) or a narrower window.`, head: s.slice(0, SOURCE_RESULT_MAX) };
}

/** Runs one read: one GET to the source's host, capped, never following a redirect. */
export async function readSource(src: SourceObject, readId: string, input: Record<string, unknown>, fetcher: SourceFetch, timeoutMs = TIMEOUT_MS): Promise<SourceAnswer> {
  const read = src.reads.find((r) => r.id === readId);
  if (!read) return { ok: false, error: `No read ${readId} here; it has ${src.reads.map((r) => r.id).join(", ")}.` };
  const at = sourceUrl(src, read, input);
  if ("error" in at) return { ok: false, error: at.error };
  let res: Response;
  try {
    res = await fetcher(at.url, {
      method: "GET",
      redirect: "manual",
      credentials: "omit",
      headers: { "User-Agent": `Ducter/${DUCTER_VERSION}`, Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    return { ok: false, error: `${src.host} can't be reached right now (${String((e as Error)?.message ?? e).slice(0, 120)}).` };
  }
  if (res.status >= 300 && res.status < 400) {
    await res.body?.cancel().catch(() => {});
    return { ok: false, error: `${src.host} answered with a redirect; Ducter reads only ${src.host} and doesn't follow it.` };
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    return { ok: false, error: `${src.host} answered ${res.status}.` };
  }
  const { text, cut } = await readCapped(res, SOURCE_BYTES_MAX);
  if (cut) return { ok: true, data: clipForModel(text, true), cut: true };
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* plain text: handed on as text */
  }
  return { ok: true, data: clipForModel(project(data, read), false) };
}

/** A one-line summary of an answer for the Log (never the answer itself). */
export function sourceSummary(data: unknown): string {
  if (isObj(data)) {
    if (data.truncated) return "a long answer (cut)";
    for (const v of Object.values(data)) if (Array.isArray(v)) return `${v.length} item${v.length === 1 ? "" : "s"}`;
    if (typeof data.title === "string") return data.title.slice(0, 120);
  }
  return "read";
}

export interface InstalledSource {
  id: string;
  name: string;
  source: SourceObject;
}

export interface SourcesStore {
  /** The shelf: every source that ships, installed or not. */
  rows(): SourcePluginRow[];
  /** The installed sources, for the broker. */
  installed(): InstalledSource[];
  install(id: string): { ok: true } | { ok: false; error: string };
  remove(id: string): { ok: true } | { ok: false; error: string };
  /** One read on an installed source, inside its hourly limit. */
  read(id: string, readId: string, input: Record<string, unknown>): Promise<SourceAnswer>;
  onChange(fn: () => void): () => void;
}

const hashOf = (m: unknown) => createHash("sha256").update(JSON.stringify(m)).digest("hex");

export function openSources(o: { dataDir: string; fetch?: SourceFetch; now?: () => number; builtIns?: readonly unknown[] }): SourcesStore {
  const now = o.now ?? Date.now;
  const fetcher: SourceFetch = o.fetch ?? ((url, init) => fetch(url, init));
  // Each built-in manifest goes through the one parser a third party's would.
  const shipped = new Map<string, { m: PluginManifestV2; raw: unknown }>();
  for (const raw of o.builtIns ?? BUILT_IN_SOURCES) {
    const m = parseManifestV2(raw);
    if (m.kind === "source" && m.source) shipped.set(m.id, { m, raw });
  }
  const listeners: (() => void)[] = [];
  const changed = () => listeners.forEach((f) => f());
  const recent = new Map<string, number[]>();

  const records = (): Record<string, InstalledRecord> => {
    const all = readInstalledLedger(o.dataDir);
    const out: Record<string, InstalledRecord> = {};
    for (const [id, r] of Object.entries(all)) if (r.pluginKind === "source") out[id] = r;
    return out;
  };
  const installed = (): InstalledSource[] =>
    Object.keys(records())
      .map((id) => shipped.get(id))
      .filter((x): x is { m: PluginManifestV2; raw: unknown } => !!x)
      .map(({ m }) => ({ id: m.id, name: m.name.en, source: m.source! }));

  return {
    rows() {
      const have = records();
      return [...shipped.values()].map(({ m }) => ({ id: m.id, name: m.name, host: m.source!.host, installed: m.id in have, builtIn: true }));
    },
    installed,
    install(id) {
      const s = shipped.get(id);
      if (!s) return { ok: false, error: "unknown" };
      const all = readInstalledLedger(o.dataDir);
      if (all[id] && all[id].pluginKind !== "source") return { ok: false, error: "taken" };
      const recs = records();
      if (recs[id]) return { ok: true };
      const at = new Date(now()).toISOString();
      recs[id] = {
        id,
        pluginKind: "source",
        dir: `builtin:${id}`,
        hash: hashOf(s.raw),
        version: s.m.version,
        installedAt: at,
        official: true,
        name: s.m.name.en,
        // The one consent a source has: the host it reads, said on its row before the tap.
        consent: { reads: [], online: true, at },
      };
      writeInstalledKind(o.dataDir, "source", recs);
      changed();
      return { ok: true };
    },
    remove(id) {
      const recs = records();
      if (!recs[id]) return { ok: false, error: "not_installed" };
      delete recs[id];
      writeInstalledKind(o.dataDir, "source", recs);
      recent.delete(id);
      changed();
      return { ok: true };
    },
    async read(id, readId, input) {
      const s = installed().find((x) => x.id === id);
      if (!s) return { ok: false, error: "That source isn't installed. The user can install it in Settings › Plugins." };
      const t = now();
      const hour = (recent.get(id) ?? []).filter((x) => t - x < 3_600_000);
      const cap = Math.min(s.source.perHour ?? SOURCE_HOURLY_CAP, SOURCE_HOURLY_CAP);
      if (hour.length >= cap) return { ok: false, error: `${s.name} was read ${hour.length} times in the last hour, its limit here. Use what you have, or try again later.` };
      hour.push(t);
      recent.set(id, hour);
      return readSource(s.source, readId, input, fetcher);
    },
    onChange(fn) {
      listeners.push(fn);
      return () => void listeners.splice(listeners.indexOf(fn) >>> 0, 1);
    },
  };
}
