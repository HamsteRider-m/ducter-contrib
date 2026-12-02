// issue 284: several "Only me" places, none marked, with Mem itself saying the choice is the person's
// (`nmem --json bridge setup` exits 0 with `state: "selection_needed"` and the places as
// `candidates[]`, none with `write_default`/`recommended`). Before D705 the link read that as
// no_space ("make a place in Mem"), which was false and stayed false however many places the
// person made. Now the state is pick_space: the places are listed, the person picks one in
// Settings, the home remembers the pick (bridge-space-pick.json), and the connect still runs only
// on their go, with that exact place. A remembered pick gone from the list asks again — never a
// guess. The rig runs nmem 0.10.126 (mem#11743's Local Bridge CLI): on a self-hosted Local server
// the older 0.10.125 would read `local_needs_update` instead (bridge-link-284-local.test.ts).
// All over a fake nmem: nothing reaches Mem.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BRIDGE_CONNECTION_FILE, BRIDGE_SPACE_PICK_FILE, createBridgeLink, pickCandidates, type NmemCall } from "../src/bridge-link.ts";
import { tempDir } from "./helpers.ts";

setDefaultTimeout(30_000);

/** The self-hosted remote shape the issue 284 reporter saw (nmem 0.10.125): mode remote, backend local, a non-cloud api_url. */
const SELF_HOSTED = { status: "healthy", mode: "remote", backend: "local", api_url: "https://mem.example.com/remote-api" };

// Realistic places: Mem's own default name twice (a person who made two and left both as "Only
// me"), and one they named; the facts are what tell them apart (counts, a last write).
const only1 = (extra: Record<string, unknown> = {}) => ({ id: "p1", label: "Only me", kind: "personal", readers: 1, write_default: false, memory_count: 1284, updated_at: "2026-11-27T09:12:00Z", ...extra });
const only2 = (extra: Record<string, unknown> = {}) => ({ id: "p2", label: "Only me", kind: "personal", readers: 1, write_default: false, memory_count: 37, updated_at: "2026-11-29T13:40:00Z", ...extra });
const notes = (extra: Record<string, unknown> = {}) => ({ id: "p3", label: "Notes", kind: "personal", readers: 1, write_default: false, updated_at: "2026-11-26T18:00:00Z", ...extra });
/** Mem's own passive answer when it lists the places and picks none. */
const selecting = (candidates: object[], state = "selection_needed") => ({ state, detail: "Choose the exact Space for Bridge. No identity, credential or mailbox was created.", next: "Choose one of candidates.", candidates, note: "Name the Space explicitly by its id." });

/** One link over a shared data folder; `setupNow` is what passive `bridge setup` answers at this
 * moment, `contextNow` what the read-only `context` bundle answers (its write target, D755). */
function rig(dataDir: string, setupNow: () => object, contextNow: () => object = () => ({})): { link: ReturnType<typeof createBridgeLink>; calls: string[][] } {
  const calls: string[][] = [];
  let made: { connection_id: string; agent_id: string; state: string; client_label: string } | undefined;
  const run: NmemCall = async (args) => {
    calls.push(args);
    const a = args.join(" ");
    if (args[0] === "--version") return { code: 0, out: "nmem 0.10.126", err: "" };
    if (a === "bridge connections --help") return { code: 0, out: "", err: "" };
    if (args[0] === "status") return { code: 0, out: JSON.stringify(SELF_HOSTED), err: "" };
    if (a === "bridge setup") return { code: 0, out: JSON.stringify(setupNow()), err: "" };
    if (a.startsWith("context")) return { code: 0, out: JSON.stringify(contextNow()), err: "" };
    if (a === "bridge inbox --help") return { code: 0, out: "List incoming identity mail across currently authorized Spaces", err: "" };
    if (a === "bridge connections list --help") return { code: 0, out: "Options:\n      --include-activity", err: "" };
    if (a.startsWith("bridge connections list")) return { code: 0, out: JSON.stringify({ schema_version: 2, connections: made ? [made] : [], next_connection_id: null, activity_available: true }), err: "" };
    if (a.startsWith("bridge connections connect")) {
      const space = args[args.indexOf("--space-id") + 1];
      const agent = args[args.indexOf("--agent-id") + 1];
      const ctx = args[args.indexOf("--context") + 1];
      made = { connection_id: "c-1", agent_id: agent, state: "active", client_label: ctx };
      return { code: 0, out: JSON.stringify({ state: "connected", agent_context: ctx, connection: made, selection: { scope: { space_id: space }, address: { agent_id: agent } } }), err: "" };
    }
    if (a.startsWith("bridge connections revoke")) {
      const id = args[args.indexOf("revoke") + 1];
      if (made && made.connection_id === id) made = { ...made, state: "revoked" };
      return { code: 0, out: JSON.stringify({ connection: made ?? { connection_id: id, state: "revoked" } }), err: "" };
    }
    if (a.startsWith("--agent-context") && a.includes("bridge setup")) return { code: 0, out: JSON.stringify({ state: "enable_needed", endpoint: { address: { agent_id: "ducter" } } }), err: "" };
    return { code: 0, out: "{}", err: "" };
  };
  return { link: createBridgeLink({ dataDir, identity: () => "ducter", home: () => "hel", run, env: { PATH: "" } }), calls };
}

/** The only calls that would write to Mem: the connect and revoke of a connection. */
const writes = (calls: string[][]) => calls.filter((c) => !c.includes("--help") && c.includes("connections") && (c.includes("connect") || c.includes("revoke")));

let dirs: (() => void)[] = [];
afterEach(async () => {
  for (const c of dirs) c();
  dirs = [];
});
function freshDir() {
  const t = tempDir();
  dirs.push(t.cleanup);
  const data = join(t.dir, "data");
  mkdirSync(data);
  return data;
}

describe("issue 284: several personal places, none marked — pick_space, never no_space", () => {
  test("three places, none marked: the row asks with all three; no Mem write, no connection, no pick yet", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1(), only2(), notes()]));
    const v = await r.link.view();
    expect(v).toMatchObject({
      state: "pick_space",
      identity: "ducter",
      where: "server",
      server: { host: "mem.example.com", page: "https://mem.example.com/app" },
    });
    // The places by their exact ids and current labels, in Mem's order; no single `space` is claimed.
    expect(v!.space).toBeUndefined();
    expect(v!.candidates).toEqual([
      { id: "p1", label: "Only me", fact: { kind: "memories", n: 1284 } },
      { id: "p2", label: "Only me", fact: { kind: "memories", n: 37 } },
      { id: "p3", label: "Notes", fact: { kind: "lastWritten", at: "2026-11-26T18:00:00Z" } },
    ]);
    // Nothing was written to Mem (the one connect is only on the person's go), and nothing was remembered yet.
    expect(writes(r.calls)).toEqual([]);
    expect(existsSync(join(data, BRIDGE_CONNECTION_FILE))).toBe(false);
    expect(existsSync(join(data, BRIDGE_SPACE_PICK_FILE))).toBe(false);
    // A connect with no pick does nothing: it never guesses a place.
    await r.link.connect();
    expect(writes(r.calls)).toEqual([]);
  });

  test("the person picks one: it is remembered for this home and the connect uses that exact place, on the tap", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1(), only2(), notes()]));
    await r.link.view();
    await r.link.pickSpace("p3");
    // The pick is a local write; still no Mem write.
    expect(writes(r.calls)).toEqual([]);
    expect(JSON.parse(readFileSync(join(data, BRIDGE_SPACE_PICK_FILE), "utf8")).spaceId).toBe("p3");
    // The row moves on to ready with the picked place: 接上 is the one action left.
    expect(await r.link.view()).toMatchObject({ state: "ready", space: { id: "p3", label: "Notes" } });
    // The go: exactly one connect, with the picked place (and its own context).
    await r.link.connect();
    const w = writes(r.calls);
    expect(w.length).toBe(1);
    expect(w[0]!.slice(w[0]!.indexOf("connect"))).toEqual(["connect", "--space-id", "p3", "--agent-id", "ducter", "--context", "ducter-on-hel"]);
    expect(await r.link.view()).toMatchObject({ state: "connected", space: { id: "p3", label: "Notes" } });
  });

  test("a remembered pick that is gone from the list falls back to asking; the others are never guessed", async () => {
    const data = freshDir();
    let now = selecting([only1(), only2(), notes()]);
    const first = rig(data, () => now);
    await first.link.view();
    await first.link.pickSpace("p2");
    expect(JSON.parse(readFileSync(join(data, BRIDGE_SPACE_PICK_FILE), "utf8")).spaceId).toBe("p2");
    // p2 is gone from Mem now (a restart): p1 and p3 remain, none marked. Asking again, never p1/p3 on its own.
    now = selecting([only1(), notes()]);
    const second = rig(data, () => now);
    const v = await second.link.view();
    expect(v).toMatchObject({ state: "pick_space" });
    expect(v!.candidates).toEqual([
      { id: "p1", label: "Only me", fact: { kind: "memories", n: 1284 } },
      { id: "p3", label: "Notes", fact: { kind: "lastWritten", at: "2026-11-26T18:00:00Z" } },
    ]);
    await second.link.connect();
    expect(writes(second.calls)).toEqual([]);
  });

  test("a pick still listed wins over a later mark Mem adds (the person's choice, not a default)", async () => {
    const data = freshDir();
    let now = selecting([only1(), only2(), notes()]);
    const first = rig(data, () => now);
    await first.link.view();
    await first.link.pickSpace("p2");
    // Mem now marks p1 write_default; the person's explicit pick is still p2.
    now = selecting([only1({ write_default: true }), only2(), notes()]);
    const second = rig(data, () => now);
    expect(await second.link.view()).toMatchObject({ state: "ready", space: { id: "p2", label: "Only me" } });
  });

  test("Mem's own selection_needed with one marked place is still ready (D691's mark unchanged)", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1({ write_default: true }), only2(), notes()]));
    expect(await r.link.view()).toMatchObject({ state: "ready", space: { id: "p1", label: "Only me" } });
    expect(r.calls.some((c) => c.includes("connect"))).toBe(false);
  });

  test("several places but Mem does not say a choice is needed: no_space, never pick_space (never a guess)", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1(), only2(), notes()], "ready"));
    expect(await r.link.view()).toMatchObject({ state: "no_space" });
    await r.link.pickSpace("p2");
    expect(existsSync(join(data, BRIDGE_SPACE_PICK_FILE))).toBe(false);
  });

  test("no personal place at all is still no_space (the make-one line stays true)", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([{ id: "team", label: "dev team", kind: "team", readers: 7, write_default: false }]));
    expect(await r.link.view()).toMatchObject({ state: "no_space" });
  });

  test("facts: a description or a count tells same-named places apart; equal lines fall back to the ids", async () => {
    const data = freshDir();
    const r = rig(data, () =>
      selecting([
        { id: "personal-4e742092-837d-4438-a2b3-55ada58d8e65", label: "Only me", kind: "personal", readers: 1, write_default: false, description: "Work notes and decisions, only me" },
        { id: "personal-9c1f0a3b-2d4e-4f5a-8b6c-7d8e9f0a1b2c", label: "Only me", kind: "personal", readers: 1, write_default: false },
        { id: "personal-2f8e6d1a-4b6c-4d7e-8f90-a1b2c3d4e5f6", label: "Only me", kind: "personal", readers: 1, write_default: false },
      ]),
    );
    const v = await r.link.view();
    expect(v!.candidates).toEqual([
      { id: "personal-4e742092-837d-4438-a2b3-55ada58d8e65", label: "Only me", fact: { kind: "description", text: "Work notes and decisions, only me" } },
      { id: "personal-9c1f0a3b-2d4e-4f5a-8b6c-7d8e9f0a1b2c", label: "Only me", fact: { kind: "id", text: "9c1f0a3b" } },
      { id: "personal-2f8e6d1a-4b6c-4d7e-8f90-a1b2c3d4e5f6", label: "Only me", fact: { kind: "id", text: "2f8e6d1a" } },
    ]);
  });

  test("D755: Mem's own write target (personal) is the place among three unmarked ones; no pick, the list rides for 换个地方", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1(), only2(), notes()]), () => ({ active_space: { write_target: { space_id: "p2", reason: "personal_zone" } } }));
    const v = await r.link.view();
    expect(v).toMatchObject({ state: "ready", space: { id: "p2", label: "Only me" }, placeWhy: "mem_target" });
    expect(v!.candidates).toEqual([
      { id: "p1", label: "Only me", fact: { kind: "memories", n: 1284 } },
      { id: "p2", label: "Only me", fact: { kind: "memories", n: 37 } },
      { id: "p3", label: "Notes", fact: { kind: "lastWritten", at: "2026-11-26T18:00:00Z" } },
    ]);
    // Never a write and nothing remembered: Mem's own answer is the default.
    expect(writes(r.calls)).toEqual([]);
    expect(existsSync(join(data, BRIDGE_CONNECTION_FILE))).toBe(false);
    expect(existsSync(join(data, BRIDGE_SPACE_PICK_FILE))).toBe(false);
  });

  test("D755: a write target that names a shared Space (hel's key_write_space) is never the anchor: still asks", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1(), only2(), notes()]), () => ({ active_space: { write_target: { space_id: "all", reason: "key_write_space" } } }));
    expect(await r.link.view()).toMatchObject({ state: "pick_space" });
    expect(existsSync(join(data, BRIDGE_SPACE_PICK_FILE))).toBe(false);
  });

  test("D755: a write_default mark is the place without a pick, and a recommended mark after it", async () => {
    const data = freshDir();
    const byDefault = rig(data, () => selecting([only1(), only2({ write_default: true }), notes()]));
    expect(await byDefault.link.view()).toMatchObject({ state: "ready", space: { id: "p2", label: "Only me" }, placeWhy: "mem_default" });
    const byRecommended = rig(data, () => selecting([only1({ recommended: true }), only2(), notes()]));
    expect(await byRecommended.link.view()).toMatchObject({ state: "ready", space: { id: "p1", label: "Only me" }, placeWhy: "recommended" });
  });

  test("D755: picking another place while connected moves the connection (revoke, then connect the pick)", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1(), only2(), notes()]), () => ({ active_space: { write_target: { space_id: "p2", reason: "personal_zone" } } }));
    // Connected in p2 on the person's go.
    await r.link.view();
    await r.link.connect();
    expect(writes(r.calls).map((c) => c[c.indexOf("connect") + 2])).toEqual(["p2"]);
    // 换个地方: the tap is the go; the old connection ends and the new place is named.
    await r.link.pickSpace("p3");
    const w = writes(r.calls);
    expect(w.map((c) => c.includes("revoke") ? "revoke" : c[c.indexOf("connect") + 2])).toEqual(["p2", "revoke", "p3"]);
    expect(await r.link.view()).toMatchObject({ state: "connected", space: { id: "p3", label: "Notes" } });
  });

  test("D755: a remembered pick wins over Mem's own write target (the person's choice, not a default)", async () => {
    const data = freshDir();
    const r = rig(data, () => selecting([only1(), only2(), notes()]));
    await r.link.view();
    await r.link.pickSpace("p3");
    expect(await r.link.view()).toMatchObject({ state: "ready", space: { id: "p3", label: "Notes" }, placeWhy: "picked" });
  });

  test("pickCandidates: readers alone, counts and a last write each become the one real fact", () => {
    const list = [
      { id: "a", label: "Only me", kind: "personal", readers: 1 },
      { id: "b", label: "Notes", kind: "personal", readers: 1, description: "Work notes" },
      { id: "c", label: "Home", kind: "personal", readers: 1, memoryCount: 12 },
      { id: "d", label: "Journal", kind: "personal", readers: 1, lastWritten: "2026-11-20T08:00:00Z" },
      { id: "e", label: "Shared", kind: "team", readers: 7 },
    ];
    expect(pickCandidates(list)).toEqual([
      { id: "a", label: "Only me", fact: { kind: "readers", n: 1 } },
      { id: "b", label: "Notes", fact: { kind: "description", text: "Work notes" } },
      { id: "c", label: "Home", fact: { kind: "memories", n: 12 } },
      { id: "d", label: "Journal", fact: { kind: "lastWritten", at: "2026-11-20T08:00:00Z" } },
      { id: "e", label: "Shared", fact: { kind: "readers", n: 7 } },
    ]);
    // Two identical names and the same line: the ids, cut short, are the last resort and differ.
    const same = pickCandidates([{ id: "personal-aaaaaa11-0000-0000-0000-000000000000", label: "Only me" }, { id: "personal-bbbbbb22-0000-0000-0000-000000000000", label: "Only me" }]);
    expect(same.map((c) => c.fact)).toEqual([{ kind: "id", text: "aaaaaa11" }, { kind: "id", text: "bbbbbb22" }]);
  });
});