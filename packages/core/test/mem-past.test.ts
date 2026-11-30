// D710: a corrected memory's past, read from Nowledge Mem's own EVOLVES chain (`nmem graph evolves`,
// the link a correction writes): what it said before, who wrote the original and when, and when the
// correction happened. Only Ducter's person-made corrections count (the reason `m supersede` writes
// for a fix, D652/D708), never Mem's own "enriches" edges; a memory with no such link has no past,
// and an answer Mem didn't give is never invented. Fakes only: no real nmem runs here.
import { describe, expect, test } from "bun:test";
import { CORRECTED_REASON, correctionEdge, createMemPast, pastFrom, readPast } from "../src/mem-past.ts";

const at = (iso: string) => new Date(iso).toISOString();
const correction = {
  older_id: "m_old",
  older_title: "Deploy on Fridays is fine",
  newer_id: "m_new",
  newer_title: "Avoid Friday deploys",
  content_relation: "supersedes",
  reason: CORRECTED_REASON,
  detected_by: "agent",
  created_at: "2026-11-28T10:00:00Z",
};
// Mem's own graph tidying: an edge, but never a person's correction.
const enriches = { older_id: "m_a", older_title: "A note", newer_id: "m_new", newer_title: "Avoid Friday deploys", content_relation: "enriches", reason: '"A note" -> "Avoid Friday deploys" (enriches): "…" -> "…".', created_at: "2026-11-26T10:00:00Z" };

describe("which edge is a past (D710)", () => {
  test("only the person's correction of this memory counts: Mem's own enriches edge is not one", () => {
    expect(correctionEdge({ edges: [enriches, correction] }, "m_new")).toBe(correction);
    expect(correctionEdge({ edges: [enriches] }, "m_new")).toBeUndefined();
    // A correction among another memory's edges (older_id here) is never this memory's past.
    expect(correctionEdge({ edges: [{ ...correction, newer_id: "m_other" }] }, "m_new")).toBeUndefined();
    expect(correctionEdge({ edges: [] }, "m_new")).toBeUndefined();
    expect(correctionEdge({}, "m_new")).toBeUndefined();
    expect(correctionEdge(null, "m_new")).toBeUndefined();
  });

  test("a correction says what it said, who wrote the original and when, and its day; never a past without words and a day", () => {
    expect(pastFrom(correction, { id: "m_old", title: "Deploy on Fridays is fine", source: "codex", created_at: "2026-11-02T08:00:00Z" })).toEqual({
      title: "Deploy on Fridays is fine",
      fixedAt: at("2026-11-28T10:00:00Z"),
      at: at("2026-11-02T08:00:00Z"),
      by: "tool",
      from: "Codex",
    });
    // Mem said what changed but couldn't read the original back: the pair keeps what it has.
    expect(pastFrom(correction, undefined)).toEqual({ title: "Deploy on Fridays is fine", fixedAt: at("2026-11-28T10:00:00Z") });
    expect(pastFrom({ ...correction, older_title: "  " }, {})).toBeUndefined();
    expect(pastFrom({ ...correction, created_at: "not a date" }, {})).toBeUndefined();
    // A source Mem doesn't name: no guessed writer, the rest stands.
    expect(pastFrom(correction, { source: "raft #wg msg 7", created_at: "2026-11-02T08:00:00Z" })?.by).toBeUndefined();
  });

  test("read straight from Mem: the chain first, then the original's own record", async () => {
    const calls: string[][] = [];
    const run = async (args: string[]) => {
      calls.push(args);
      if (args[0] === "graph") return { code: 0, out: JSON.stringify({ edges: [enriches, correction] }), err: "" };
      return { code: 0, out: JSON.stringify({ id: "m_old", title: "Deploy on Fridays is fine", source: "codex", created_at: "2026-11-02T08:00:00Z" }), err: "" };
    };
    const past = await readPast(run, "m_new");
    expect(past).toMatchObject({ title: "Deploy on Fridays is fine", by: "tool", from: "Codex", fixedAt: at("2026-11-28T10:00:00Z") });
    expect(calls[0]).toEqual(["graph", "evolves", "-n", "4", "--", "m_new"]);
    expect(calls[1]).toEqual(["m", "show", "--", "m_old"]);
    // No correction edge: one call, nothing (and no hunt through an answer Mem didn't give).
    const none = await readPast(async (args) => ({ code: 0, out: JSON.stringify(args[0] === "graph" ? { edges: [enriches] } : {}), err: "" }), "m_new");
    expect(none).toBeUndefined();
    // Mem silent, or an unreadable answer: nothing.
    expect(await readPast(async () => undefined, "m_new")).toBeUndefined();
    expect(await readPast(async () => ({ code: 0, out: "not json", err: "" }), "m_new")).toBeUndefined();
  });
});

describe("the page's cache of pasts (D710)", () => {
  test("answers what Mem said, asks in the background once per while, and switches off with the page", async () => {
    let changed = 0;
    let now = Date.parse("2026-11-28T12:00:00Z");
    let on = true;
    const calls: string[] = [];
    const p = createMemPast({
      run: async (args) => {
        calls.push(args.join(" "));
        if (args[0] === "graph") return { code: 0, out: JSON.stringify({ edges: [correction] }), err: "" };
        return { code: 0, out: JSON.stringify({ id: "m_old", title: "Deploy on Fridays is fine", source: "codex", created_at: "2026-11-02T08:00:00Z" }), err: "" };
      },
      on: () => on,
      changed: () => changed++,
      now: () => now,
      ttlMs: 1000,
    });
    expect(p.get("m_new")).toBeUndefined(); // first look: the background read starts
    await Bun.sleep(5);
    expect(p.get("m_new")).toMatchObject({ title: "Deploy on Fridays is fine", from: "Codex" });
    expect(changed).toBeGreaterThan(0);
    const reads = calls.length;
    // Still fresh: no second read of the same memory.
    p.get("m_new");
    await Bun.sleep(5);
    expect(calls.length).toBe(reads);
    // Stale: asked again.
    now += 5000;
    p.get("m_new");
    await Bun.sleep(5);
    expect(calls.length).toBeGreaterThan(reads);
    // Switched off: nothing, and nothing asked.
    on = false;
    const before = calls.length;
    expect(p.get("m_new")).toBeUndefined();
    await Bun.sleep(5);
    expect(calls.length).toBe(before);
    // A safe-shaped id only.
    expect(p.get("../../etc/passwd")).toBeUndefined();
  });
});
