// A real digest writer shared by every attempt of a rules run (D-PENDING): the week's digests are
// written once per run by the model and replayed to every scenario and arm that seeds the same
// week, so the arms differ only in their seed, not in a fresh draw of the writer. Each round is a
// fresh draw. A part the cache has not seen (a cut made of the probe's own turns) goes to the model.
//
// Two scenarios of the same week can number its lines differently (other events may come first),
// so the key and the stored digest name a line by its place in the channel (c<n>), never by seq,
// and the key leaves out each line's clock time.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { LogStore } from "../../../protocol/src/internal.ts";
import { writerPrompt, type DigestWriter, type WriterInput } from "../../src/spine/writer.ts";

export interface SharedStats {
  calls: number;
  hits: number;
}

const SEQ_KEYS = new Set(["from", "to", "at"]);
const SEQ_REF = /(?<![\w/#])#(\d+)\b/g;

function ordinals(log: Pick<LogStore, "read">): { toOrd: Map<number, number>; toSeq: Map<number, number> } {
  const toOrd = new Map<number, number>();
  const toSeq = new Map<number, number>();
  let from = 1;
  let n = 0;
  for (;;) {
    const page = log.read({ stream: "channel", fromSeq: from, limit: 1000 });
    for (const e of page) {
      toOrd.set(e.seq, n);
      toSeq.set(n, e.seq);
      n++;
    }
    if (page.length < 1000) break;
    from = page[page.length - 1]!.seq + 1;
  }
  return { toOrd, toSeq };
}

const normText = (s: string, toOrd: Map<number, number>) => s.replace(SEQ_REF, (m, d: string) => (toOrd.has(Number(d)) ? `#c${toOrd.get(Number(d))}` : m));
const denormText = (s: string, toSeq: Map<number, number>) => s.replace(/#c(\d+)\b/g, (m, d: string) => (toSeq.has(Number(d)) ? `#${toSeq.get(Number(d))}` : m));

function walk(v: unknown, key: string | undefined, f: { seq: (x: unknown) => unknown; text: (s: string) => string }): unknown {
  if (Array.isArray(v)) return v.map((x) => walk(x, undefined, f));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k, f)]));
  if (key && SEQ_KEYS.has(key)) return f.seq(v);
  return typeof v === "string" ? f.text(v) : v;
}

/** The writer's JSON with every line reference made relative (c<n>); null when it isn't JSON. */
function normalize(raw: string, toOrd: Map<number, number>): string | null {
  const a = raw.indexOf("{");
  const b = raw.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    const j = JSON.parse(raw.slice(a, b + 1));
    return JSON.stringify(
      walk(j, undefined, {
        seq: (x) => {
          const n = typeof x === "string" ? Number(x.replace(/^#/, "")) : Number(x);
          return Number.isInteger(n) && toOrd.has(n) ? `c${toOrd.get(n)}` : x;
        },
        text: (s) => normText(s, toOrd),
      }),
    );
  } catch {
    return null;
  }
}

function denormalize(stored: string, toSeq: Map<number, number>): string {
  return JSON.stringify(
    walk(JSON.parse(stored), undefined, {
      seq: (x) => (typeof x === "string" && /^c\d+$/.test(x) && toSeq.has(Number(x.slice(1))) ? toSeq.get(Number(x.slice(1))) : x),
      text: (s) => denormText(s, toSeq),
    }),
  );
}

export interface SharedCache {
  entries: Map<string, Promise<string | null>>;
  stats: SharedStats;
  file?: string;
}

/** One cache per run; `file` carries it from one arm's process to the next. */
export function sharedCache(file?: string): SharedCache {
  const entries = new Map<string, Promise<string | null>>();
  if (file && existsSync(file)) for (const [k, v] of Object.entries(JSON.parse(readFileSync(file, "utf8")) as Record<string, string>)) entries.set(k, Promise.resolve(v));
  return { entries, stats: { calls: 0, hits: 0 }, ...(file ? { file } : {}) };
}

async function persist(c: SharedCache): Promise<void> {
  if (!c.file) return;
  const out: Record<string, string> = {};
  for (const [k, p] of c.entries) {
    const v = await p;
    if (v) out[k] = v;
  }
  writeFileSync(c.file, JSON.stringify(out));
}

/** `real` behind the cache, for one scenario's Log. */
export function sharedWriter(real: DigestWriter, log: Pick<LogStore, "read">, cache: SharedCache): DigestWriter {
  return {
    get name() {
      return real.name;
    },
    async write(input: WriterInput) {
      const { toOrd, toSeq } = ordinals(log);
      // Lines carry their clock time (hh:mm), which differs between attempts seeded minutes apart.
      const key = normText(writerPrompt(input), toOrd).replace(/\b\d{1,2}:\d{2}\b/g, "hh:mm");
      const had = cache.entries.get(key);
      if (had) {
        const v = await had;
        if (v) {
          cache.stats.hits++;
          return denormalize(v, toSeq);
        }
      }
      cache.stats.calls++;
      let raw = "";
      const p = (async () => {
        raw = await real.write(input);
        return normalize(raw, toOrd);
      })();
      cache.entries.set(key, p.catch(() => null));
      try {
        await p;
      } catch (e) {
        cache.entries.delete(key);
        throw e;
      }
      await persist(cache);
      return raw;
    },
  };
}
