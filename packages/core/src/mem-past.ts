// D710: a corrected memory's past, read from Nowledge Mem's own EVOLVES chain. Every correction
// Ducter writes is a new memory of the same kind that supersedes the old id (`m supersede <old>
// <new>`, D652/D708) with a reason of its own; Mem keeps that link, and `nmem graph evolves <id>`
// returns it among the memory's edges. The past is that link's words: what it said before
// (`older_title`), who wrote the original and when (read back with `m show <older_id>`), and when
// the correction happened (the link's date). Nothing else counts: Mem's own "enriches" edges are
// Mem tidying its graph, never a person's correction. Read-only, with the home's own nmem, at most
// once per TTL per memory, gated like the glance (core.ts); a memory with no correction link has
// no past and the clients say nothing, never an invented one.
import type { MemItemPast } from "@ducter/protocol";
import { aboutSource } from "@ducter/protocol/src/mem-source.ts";
import type { NmemCall } from "./bridge-link.ts";

/** The reason Ducter writes on `m supersede` when the person corrects a memory (D652's replace, D708's fix). */
export const CORRECTED_REASON = "Corrected by the person in Ducter";
/** How many edges of a memory's chain to ask for (a correction is one edge; a few is plenty). */
const EVOLVES_N = 4;
/** As long as the glance keeps its answer (both read on the same page, together). */
const TTL_MS = 2 * 60_000;
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

const iso = (v: unknown): string => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : "");

/** The correction edge inside Mem's answer to `graph evolves <id>`: the one whose newer memory is
 *  `id` and whose reason is a person's correction in Ducter. Anything else is not a past. */
export function correctionEdge(j: unknown, id: string): Record<string, unknown> | undefined {
  const edges = (j && typeof j === "object" && Array.isArray((j as { edges?: unknown }).edges) ? (j as { edges: unknown[] }).edges : undefined) ?? [];
  for (const e of edges) {
    if (!e || typeof e !== "object") continue;
    const x = e as Record<string, unknown>;
    if (x.newer_id !== id) continue;
    if (typeof x.reason !== "string" || !x.reason.includes(CORRECTED_REASON)) continue;
    return x;
  }
  return undefined;
}

/** The past one edge and its older memory's read-back say; undefined when Mem gave no proof of it. */
export function pastFrom(edge: Record<string, unknown>, older: unknown): MemItemPast | undefined {
  const title = typeof edge.older_title === "string" ? edge.older_title.replace(/\s+/g, " ").trim() : "";
  const fixedAt = iso(edge.created_at);
  if (!title || !fixedAt) return undefined; // never a past without its words and its day
  const om = older && typeof older === "object" ? (older as Record<string, unknown>) : undefined;
  const at = iso(om?.created_at);
  // Who wrote the original only when Mem read it back: an absent record names no writer (never "you").
  const who = om ? aboutSource(typeof om.source === "string" ? (om.source as string) : undefined) : undefined;
  return { title, fixedAt, ...(at ? { at } : {}), ...(who ? { by: who.by, ...(who.from ? { from: who.from } : {}) } : {}) };
}

/** Reads one memory's past straight from Mem; undefined when Mem didn't answer or has none. */
export async function readPast(run: NmemCall, id: string): Promise<MemItemPast | undefined> {
  const runArgs = async (args: string[]): Promise<string | undefined> => {
    const r = await run(args);
    return r && r.code === 0 ? r.out : undefined;
  };
  const out = await runArgs(["graph", "evolves", "-n", String(EVOLVES_N), "--", id]);
  if (out === undefined) return undefined;
  let j: unknown;
  try {
    j = JSON.parse(out);
  } catch {
    return undefined;
  }
  const edge = correctionEdge(j, id);
  if (!edge) return undefined;
  const olderId = typeof edge.older_id === "string" && SAFE_ID.test(edge.older_id) ? edge.older_id : "";
  let om: unknown;
  if (olderId) {
    const older = await runArgs(["m", "show", "--", olderId]);
    if (older !== undefined) {
      try {
        om = JSON.parse(older);
      } catch {
        /* the pair shows without the original's details */
      }
    }
  }
  return pastFrom(edge, om);
}

/** D710: the pasts the page knows, cached per memory id like the glance. `get` answers what Mem has
 *  already said and asks in the background for what it hasn't; `read` waits for one memory straight. */
export function createMemPast(opts: { run: NmemCall; on: () => boolean; changed: () => void; now?: () => number; ttlMs?: number }) {
  const now = opts.now ?? Date.now;
  const ttl = opts.ttlMs ?? TTL_MS;
  const cache = new Map<string, MemItemPast | undefined>();
  const seen = new Map<string, number>();
  const pending = new Set<string>();
  let draining: Promise<void> | undefined;
  const read = async (id: string): Promise<void> => {
    if (!SAFE_ID.test(id)) return;
    cache.set(id, await readPast(opts.run, id).catch(() => undefined));
    seen.set(id, now());
  };
  const drain = async (): Promise<void> => {
    while (pending.size) {
      const ids = [...pending];
      pending.clear();
      await Promise.all(ids.map(read));
    }
    opts.changed();
  };
  return {
    /** The cached past for one memory; undefined while Mem hasn't answered. Asks in the background. */
    get(id: string): MemItemPast | undefined {
      if (!opts.on() || !SAFE_ID.test(id)) return undefined;
      const when = seen.get(id);
      if (when === undefined || now() - when >= ttl) {
        pending.add(id);
        if (!draining) draining = drain().finally(() => (draining = undefined));
      }
      return cache.get(id);
    },
    /** One memory's past now, straight from Mem (the glance ends its refresh with these). */
    async read(id: string): Promise<MemItemPast | undefined> {
      if (!opts.on() || !SAFE_ID.test(id)) return undefined;
      await read(id);
      return cache.get(id);
    },
  };
}