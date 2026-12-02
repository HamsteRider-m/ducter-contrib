// D-PENDING (research/private/259 item 1): the partner's Bridge follows Mem's own answer, never the
// backend's name. Mem's inbox `coverage` decides one reader or one per Space; a refused `--wait`,
// `--watch` or `follow` falls back once and is remembered for that nmem; read receipts are taken where
// Mem says `receipt_available`. A 0.10.127-shaped Local host gets the wide reader, the wait, the watch,
// follow and receipts; a 0.10.126-shaped one keeps a reader per Space and the minute timer; Cloud is
// as it was. Fakes only (the fake nmem's Local shapes are INFERRED until the live check): nothing here
// reaches Mem.
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createNmemBridge, createPartner, type BridgeClient } from "../src/index.ts";
import type { BridgeResult } from "../src/bridge.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-bridge-coverage-test-"));
const PERSONAL = "personal-m-weyl";
const TEAM = "ws-team";

type M = { id: string; from: string; to: string; body: string; space?: string; in_reply_to?: string; read_at?: string };

/** The partner `ducter` in Only me and in a team Space (one Context each, as core keeps them), the person's terminal agent and a teammate's. */
function world(env0: Record<string, string>) {
  const dir = tmp();
  const bin = join(dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\nexec bun ${resolve(import.meta.dir, "../eval/fake-bridge-nmem.ts")} "$@"\n`);
  chmodSync(bin, 0o755);
  const state = join(dir, "state.json");
  const log = join(dir, "argv.log");
  const who = (agent: string, display: string, member: string, memberId: string, space: string) => ({ agent, display_name: display, member, member_id: memberId, description: `${display} in ${space}`, space });
  writeFileSync(
    state,
    JSON.stringify({
      seq: 30,
      spaces: [
        { id: PERSONAL, label: "Only me", kind: "personal" },
        { id: TEAM, label: "dev team", kind: "team" },
      ],
      identities: {
        ducter: who("ducter", "Ducter", "Weyl", "m-weyl", PERSONAL),
        "ducter-in-team": who("ducter", "Ducter", "Weyl", "m-weyl", TEAM),
        terminal: who("ag-term-7f3a", "terminal-claude", "Weyl", "m-weyl", PERSONAL),
        reviewer: who("ag-rev-11c2", "reviewer", "Alex", "m-alex", TEAM),
      },
      messages: [],
    }),
  );
  const env = { PATH: process.env.PATH ?? "", NMEM_FAKE_BRIDGE_STATE: state, NMEM_FAKE_ARGV_LOG: log, NMEM_FAKE_REQUEST_ID: "1", NMEM_FAKE_FOLLOW: "1", ...env0 } as Record<string, string>;
  const places = [
    { context: "ducter", spaceId: PERSONAL, spaceLabel: "Only me", kind: "personal" },
    { context: "ducter-in-team", spaceId: TEAM, spaceLabel: "dev team", kind: "team" },
  ];
  const bridge = () => createNmemBridge({ context: "ducter", places, bin, env, retryDelaysMs: [0, 0] });
  const add = (m: M) => {
    const s = JSON.parse(readFileSync(state, "utf8"));
    s.messages.push({ op: `op-${m.id}`, created_at: new Date().toISOString(), ...m });
    writeFileSync(state, JSON.stringify(s));
  };
  const calls = () => readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as string[]);
  /** The bridge calls of one verb (help excluded), with the Context each went with. */
  const verbs = (verb: string) =>
    calls()
      .filter((a) => a[3] === "bridge" && a[4] === verb && !a.includes("--help"))
      .map((a) => ({ ctx: a[2]!, args: a.slice(5) }));
  return { bridge, add, calls, verbs };
}

const LOCAL_127 = { NMEM_FAKE_BACKEND: "local", NMEM_FAKE_VERSION: "0.10.127" };
const LOCAL_126 = { NMEM_FAKE_BACKEND: "local", NMEM_FAKE_VERSION: "0.10.126" };

describe("a 0.10.127 Local host: Mem says one reader covers every Space", () => {
  test("one inbox read with the home's Context finds mail in both Spaces; the team Context isn't asked", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Should I push fix-linux-ci now?" });
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    const b = w.bridge();
    const r = await b.check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.messages.map((m) => m.messageId).sort()).toEqual(["m-own", "m-team"]);
    expect(r.messages.find((m) => m.messageId === "m-team")).toMatchObject({ space: TEAM, shared: true, from: "reviewer (dev team)" });
    expect(r.messages.find((m) => m.messageId === "m-own")).toMatchObject({ space: PERSONAL, mine: true });
    expect(r.receives?.map((x) => x.id).sort()).toEqual([PERSONAL, TEAM].sort());
    const inboxes = w.verbs("inbox");
    expect(inboxes.map((c) => c.ctx)).toEqual(["ducter"]);
    // The next check: still one reader, and an `open` that names its own narrower scope never narrows it.
    w.add({ id: "m-team2", from: "reviewer", to: "ducter-in-team", body: "And the macOS job?", space: TEAM });
    const r2 = await b.check(new Set(["m-own", "m-team"]));
    expect(r2.ok && r2.messages.map((m) => m.messageId)).toEqual(["m-team2"]);
    expect(w.verbs("inbox").map((c) => c.ctx)).toEqual(["ducter", "ducter"]);
    expect(b.waitContexts!()).toEqual(["ducter"]);
  }, 30_000);

  test("wait, watch and follow are offered, as on Cloud", async () => {
    const w = world(LOCAL_127);
    const b = w.bridge();
    expect((await b.check(new Set())).ok).toBe(true);
    expect(await b.canWait!()).toBe(true);
    expect(await b.canWatch!()).toBe(true);
    expect(await b.canFollow!()).toBe(true);
    // The wait holds with the home's Context and comes back with what arrived.
    setTimeout(() => w.add({ id: "m-late", from: "terminal", to: "ducter", body: "Done with the release notes." }), 300);
    const got = await b.waitInbox!(5, "ducter");
    expect(got).toMatchObject({ ok: true });
    expect(got.ok && got.ids).toContain("m-late");
    expect(w.verbs("inbox").at(-1)).toEqual({ ctx: "ducter", args: ["--wait", "5"] });
  }, 30_000);

  test("a reply in the team Space goes with the team's own Context (Mem's Local rule); follow reads it in that Space", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    const b = w.bridge();
    const r = await b.check(new Set());
    expect(r.ok).toBe(true);
    const sent = await b.reply("m-team", "Green since this morning's run.", TEAM);
    expect(sent).toMatchObject({ ok: true });
    const reply = w.verbs("reply")[0]!;
    expect(reply.ctx).toBe("ducter-in-team");
    expect(reply.args).toContain("--request-id");
    // A send in the team Space asks its question there; follow reads its answer with the same Context.
    const asked = await b.send("ct-reviewer", "Which runner is flaky?", TEAM);
    expect(asked).toMatchObject({ ok: true });
    const f = await b.follow!(asked.ok ? asked.operation! : "", TEAM);
    expect(f).toMatchObject({ ok: true });
    expect(w.verbs("follow")[0]!.ctx).toBe("ducter-in-team");
  }, 30_000);

  test("read receipts are said where Mem says it has one", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-out-read", from: "ducter", to: "terminal", body: "Push it.", read_at: new Date().toISOString() });
    w.add({ id: "m-out-new", from: "ducter", to: "terminal", body: "And tag it." });
    const r = await w.bridge().check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.receipts?.["m-out-read"]).toMatchObject({ state: "read", count: 1, total: 1 });
    expect(r.receipts?.["m-out-new"]).toMatchObject({ state: "unread", count: 0 });
    expect(r.reads).toMatchObject({ "m-out-read": true, "m-out-new": false });
  }, 30_000);
});

describe("a 0.10.126 Local host: Mem says one Context reads one Space", () => {
  test("each Space is read with its own Context, and no receipt is said", async () => {
    const w = world(LOCAL_126);
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Should I push fix-linux-ci now?" });
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    w.add({ id: "m-out", from: "ducter", to: "terminal", body: "Push it.", read_at: new Date().toISOString() });
    const b = w.bridge();
    const r = await b.check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.messages.map((m) => m.messageId).sort()).toEqual(["m-own", "m-team"]);
    expect(w.verbs("inbox").map((c) => c.ctx)).toEqual(["ducter", "ducter-in-team"]);
    expect(r.receipts).toBeUndefined();
    expect(r.reads).toBeUndefined();
    expect(b.waitContexts!()).toEqual(["ducter", "ducter-in-team"]);
  }, 30_000);

  test("a refused wait, watch and follow fall back once and are remembered for this nmem", async () => {
    const w = world(LOCAL_126);
    const b = w.bridge();
    expect((await b.check(new Set())).ok).toBe(true);
    // The CLI's help lists them (one CLI for both backends); the host is asked once.
    expect(await b.canWait!()).toBe(true);
    const waited = await b.waitInbox!(5, "ducter");
    expect(waited).toMatchObject({ ok: false });
    expect(await b.canWait!()).toBe(false);

    expect(await b.canWatch!()).toBe(true);
    const watch = b.watchInbox!(() => {}, "ducter");
    expect(await watch.ended).toMatchObject({ ok: false });
    expect(await b.canWatch!()).toBe(false);

    expect(await b.canFollow!()).toBe(true);
    expect(await b.follow!("op-x", PERSONAL)).toMatchObject({ ok: false });
    expect(await b.canFollow!()).toBe(false);

    // Each was tried exactly once; the partner's minute timer carries arrivals from here.
    expect(w.verbs("inbox").filter((c) => c.args.includes("--wait"))).toHaveLength(1);
    expect(w.verbs("follow")).toHaveLength(1);
  }, 30_000);

  test("a moment's trouble is not a refusal: a failed wait is asked again", async () => {
    const w = world({ NMEM_FAKE_VERSION: "0.10.127", NMEM_FAKE_INBOX_WAIT: "error" });
    const b = w.bridge();
    expect((await b.check(new Set())).ok).toBe(true);
    expect(await b.waitInbox!(5, "ducter")).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await b.canWait!()).toBe(true);
  }, 30_000);
});

describe("Cloud: as it was", () => {
  test("one wide identity inbox with the home's Context, wait and watch offered, no request id on a send", async () => {
    const w = world({ NMEM_FAKE_VERSION: "0.10.127" });
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Should I push fix-linux-ci now?" });
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    const b = w.bridge();
    const r = await b.check(new Set());
    expect(r.ok && r.messages.map((m) => m.messageId).sort()).toEqual(["m-own", "m-team"]);
    expect(w.verbs("inbox").map((c) => c.ctx)).toEqual(["ducter"]);
    expect(await b.canWait!()).toBe(true);
    expect(await b.canWatch!()).toBe(true);
    expect(b.waitContexts!()).toEqual(["ducter"]);
    expect(await b.send("ct-terminal", "Push it.")).toMatchObject({ ok: true });
    expect(w.verbs("send")[0]!.args).not.toContain("--request-id");
  }, 30_000);
});

/** Timers on the fake clock (bridge-0121.test.ts's): advance() fires each due timer in order. */
function fakeTimers(clock: FakeClock) {
  const list = new Map<number, { at: number; fn: () => void }>();
  let id = 0;
  let settle: () => Promise<void> = async () => {};
  return {
    setTimeout: (fn: () => void, ms: number): unknown => (list.set(++id, { at: clock.t + Math.max(0, ms), fn }), id),
    clearTimeout: (h: unknown) => void list.delete(h as number),
    onSettle(fn: () => Promise<void>) {
      settle = fn;
    },
    async advance(ms: number) {
      const target = clock.t + ms;
      for (;;) {
        let due: [number, { at: number; fn: () => void }] | undefined;
        for (const e of list) if (e[1].at <= target && (!due || e[1].at < due[1].at)) due = e;
        if (!due) break;
        list.delete(due[0]);
        clock.t = Math.max(clock.t, due[1].at);
        due[1].fn();
        await settle();
      }
      clock.t = target;
      await settle();
    },
  };
}

describe("the partner: a refused watch hands over to the wait at once", () => {
  test("no backoff retries of a watch Mem said it can't do; the wait starts in the same moment", async () => {
    const clock = new FakeClock();
    const timers = fakeTimers(clock);
    const fc = fakeCore(clock, tmp());
    const fr = fakeRunner(async (_i, s) => s.end());
    fr.bindCards(fc.cards);
    let watchRefused = false;
    let watches = 0;
    let waits = 0;
    let endWatch!: (r: BridgeResult<{}>) => void;
    const bridge: BridgeClient = {
      async check() {
        return { ok: true, messages: [] };
      },
      async reply() {
        return { ok: true, messageId: "bm-r" };
      },
      canWait: async () => true,
      waitInbox: () => (waits++, new Promise(() => {})),
      canWatch: async () => !watchRefused,
      watchInbox() {
        watches++;
        const ended = new Promise<BridgeResult<{}>>((res) => (endWatch = res));
        return { stop() {}, ended };
      },
    };
    const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: (e: unknown) => console.error(e), memory: fakeMemory([]).memory, bridge, bridgeStartMark: false, bridgeRecoverMs: 0, timers });
    timers.onSettle(async () => {
      for (let i = 0; i < 6; i++) await Bun.sleep(1);
      await partner.idle();
    });
    await timers.advance(0);
    expect(watches).toBe(1);
    expect(waits).toBe(0);
    // Mem refuses the watch (the client remembers it for this nmem): the wait takes over now.
    watchRefused = true;
    endWatch({ ok: false, reason: "refused", message: "inbox --watch is not supported by this Local Bridge server yet." });
    await timers.advance(0);
    expect(waits).toBe(1);
    await timers.advance(60_000);
    expect(watches).toBe(1);
    await partner.close();
  });
});
