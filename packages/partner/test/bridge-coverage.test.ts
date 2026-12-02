// D-PENDING (research/private/259 item 1, revised after the live check of §5 on scratch 0.10.126 and
// 0.10.127 Local servers): the partner's Bridge follows what Mem's answers really say. On Local each
// Space keeps its own reader (a 0.10.127 CLI names the Space: `bridge --space-id <id> inbox`), because
// the unscoped `authorized_spaces` read missed another Space's mail; receipts come from the Local
// outbox's `read_receipt`; a wait Mem didn't hold (`wait_applied: false`) is handed back to the timer;
// a watch line is a whole page; `follow` answers without bodies; 0.10.126's plain-text refusals are
// remembered per nmem; a reply from another Space's Context is refused, not unknown; a sender is named
// by Mem's own `sender_card`; an invalidated Context show doesn't make an own message shared. Cloud is
// as it was. Fakes only (shapes recorded from the live check): nothing here reaches Mem.
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createNmemBridge, createPartner, type BridgeClient } from "../src/index.ts";
import { mailboxError, transient, receiptOf, type BridgeResult } from "../src/bridge.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-bridge-coverage-test-"));
const HOME_SPACE = "default";
const TEAM = "ws-team";

type M = { id: string; from: string; to: string; body: string; space?: string; in_reply_to?: string; read_at?: string };

/**
 * A self-hosted Local Mem: the partner `ducter` in its own place and (unless `one`) a team Space, one
 * Context each as core keeps them; the person's terminal agent and a teammate's.
 */
function world(env0: Record<string, string>, o: { one?: boolean } = {}) {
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
        { id: HOME_SPACE, label: "Only me", kind: "personal" },
        { id: TEAM, label: "dev team", kind: "team" },
      ],
      identities: {
        ducter: who("ducter", "Ducter", "Weyl", "m-weyl", HOME_SPACE),
        "ducter-in-team": who("ducter", "Ducter", "Weyl", "m-weyl", TEAM),
        terminal: who("ag-term-7f3a", "terminal-claude", "Weyl", "m-weyl", HOME_SPACE),
        reviewer: who("ag-rev-11c2", "reviewer", "Alex", "m-alex", TEAM),
      },
      messages: [],
    }),
  );
  const env = { PATH: process.env.PATH ?? "", NMEM_FAKE_BRIDGE_STATE: state, NMEM_FAKE_ARGV_LOG: log, NMEM_FAKE_REQUEST_ID: "1", NMEM_FAKE_FOLLOW: "1", NMEM_FAKE_MODE: "remote", NMEM_FAKE_API_URL: "https://mem.example.com/remote-api", ...env0 } as Record<string, string>;
  const places = [{ context: "ducter", spaceId: HOME_SPACE, spaceLabel: "Only me" }, ...(o.one ? [] : [{ context: "ducter-in-team", spaceId: TEAM, spaceLabel: "dev team", kind: "team" }])];
  const bridge = () => createNmemBridge({ context: "ducter", places, bin, env, retryDelaysMs: [0, 0] });
  const add = (m: M) => {
    const s = JSON.parse(readFileSync(state, "utf8"));
    s.messages.push({ op: `op-${m.id}`, created_at: new Date().toISOString(), ...m });
    writeFileSync(state, JSON.stringify(s));
  };
  const calls = () => readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as string[]);
  /** The bridge calls of one verb (help excluded): the Context each went with and the rest of the argv. */
  const verbs = (verb: string) =>
    calls()
      .filter((a) => a[3] === "bridge" && !a.includes("--help"))
      .map((a) => {
        const args = a.slice(4);
        let i = 0;
        while (args[i] === "--space-id" || args[i] === "--resolved-space-id") i += 2;
        return { ctx: a[2]!, verb: args[i], args };
      })
      .filter((c) => c.verb === verb)
      .map(({ ctx, args }) => ({ ctx, args }));
  return { bridge, add, calls, verbs, state };
}

const LOCAL_127 = { NMEM_FAKE_BACKEND: "local", NMEM_FAKE_VERSION: "0.10.127" };
const LOCAL_126 = { NMEM_FAKE_BACKEND: "local", NMEM_FAKE_VERSION: "0.10.126" };
const inboxReads = (w: ReturnType<typeof world>) => w.verbs("inbox").filter((c) => !c.args.includes("--wait") && !c.args.includes("--watch"));

describe("a 0.10.127 CLI on a Local server: each Space keeps its own reader, the Space named", () => {
  test("both Spaces read with their own Context and `--space-id`; mail waiting in the team Space is found", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Should I push fix-linux-ci now?" });
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    const b = w.bridge();
    const r = await b.check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.messages.map((m) => m.messageId).sort()).toEqual(["m-own", "m-team"]);
    expect(r.messages.find((m) => m.messageId === "m-team")).toMatchObject({ space: TEAM, shared: true, from: "reviewer (dev team)" });
    expect(r.receives?.map((x) => x.id).sort()).toEqual([HOME_SPACE, TEAM].sort());
    expect(inboxReads(w)).toEqual([
      { ctx: "ducter", args: ["--space-id", HOME_SPACE, "inbox"] },
      { ctx: "ducter-in-team", args: ["--space-id", TEAM, "inbox"] },
    ]);
    expect(b.waitContexts!()).toEqual(["ducter", "ducter-in-team"]);
  }, 30_000);

  test("a sender is named by Mem's own sender_card, with no contacts lookup", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Done with the release notes." });
    const r = await w.bridge().check(new Set());
    expect(r.ok && r.messages[0]).toMatchObject({ agent: "terminal-claude", mine: true });
    expect(w.verbs("contacts")).toHaveLength(0);
    expect(JSON.stringify(r)).not.toContain("ag-term-7f3a");
  }, 30_000);

  test("an invalidated Context show (as right after a connect): an own message is mine and not shared", async () => {
    const w = world({ ...LOCAL_127, NMEM_FAKE_CONTEXT_INVALIDATED: "ducter" });
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Which branch should I cut 0.1.147 from?" });
    const r = await w.bridge().check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.messages[0]).toMatchObject({ messageId: "m-own", mine: true });
    expect(r.messages[0]!.shared).toBeUndefined();
  }, 30_000);

  test("read receipts come from the Local outbox's read_receipt; an unconfirmed one says nothing", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-out-read", from: "ducter", to: "terminal", body: "Push it.", read_at: new Date().toISOString() });
    w.add({ id: "m-out-new", from: "ducter", to: "terminal", body: "And tag it." });
    const r = await w.bridge().check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.receipts?.["m-out-read"]).toMatchObject({ state: "read", count: 1, total: 1 });
    expect(r.receipts?.["m-out-new"]).toBeUndefined();
    expect(receiptOf({ message: "x", read_receipt: { state: "opened", recipients: 3, opened: 2, last_read_at_us: 1796180218000000 } })).toEqual({ state: "partly", count: 2, total: 3, at: 1796180218000 });
    expect(receiptOf({ message: "x", read_receipt: { state: "unconfirmed", recipients: 1, opened: 0, last_read_at_us: null } })).toBeUndefined();
    expect(receiptOf({ message: "x", read_receipt: "recorded" })).toBeUndefined();
  }, 30_000);

  test("the Local outbox says it is whole with has_more: false and next_cursor: null", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-out", from: "ducter", to: "terminal", body: "Push it." });
    const r = await w.bridge().outbox!([HOME_SPACE]);
    expect(r).toMatchObject({ ok: true, complete: true });
  }, 30_000);

  test("a reply goes with its Space's Context; from another Space's Context Mem's 404 reads refused, not unknown", async () => {
    const w = world(LOCAL_127);
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    const b = w.bridge();
    expect((await b.check(new Set())).ok).toBe(true);
    expect(await b.reply("m-team", "Green since this morning's run.", TEAM)).toMatchObject({ ok: true });
    expect(w.verbs("reply")[0]!.ctx).toBe("ducter-in-team");
    // The home's Context (no Space given): Mem's `mailbox_message_unavailable`, 404, not retryable.
    expect(await b.reply("m-team", "Again, from the wrong place.")).toMatchObject({ ok: false, reason: "refused" });
    const e = mailboxError(JSON.stringify({ error_code: "mailbox_message_unavailable", detail: "The mailbox message is unavailable.", retryable: false, http_status: 404 }));
    expect(transient(e)).toBe(false);
    expect(transient(mailboxError(JSON.stringify({ error_code: "mailbox_request_conflict", request_id: "r", state: "outcome_unknown" })))).toBe(false);
  }, 30_000);

  test("follow's real answer has no bodies: nothing is adopted, the inbox carries the reply", async () => {
    const w = world(LOCAL_127);
    const b = w.bridge();
    const asked = await b.send("ct-terminal", "Which runner is flaky?");
    expect(asked).toMatchObject({ ok: true });
    const s = JSON.parse(readFileSync(w.state, "utf8"));
    const sent = s.messages.find((m: any) => m.body === "Which runner is flaky?");
    w.add({ id: "m-ans", from: "terminal", to: "ducter", body: "macos-14, twice today.", in_reply_to: sent.id });
    expect(await b.canFollow!()).toBe(true);
    const f = await b.follow!(asked.ok ? asked.operation! : "");
    expect(f).toMatchObject({ ok: true, adopted: false, messages: [] });
    const r = await b.check(new Set());
    expect(r.ok && r.messages.map((m) => m.messageId)).toEqual(["m-ans"]);
  }, 30_000);

  test("several Spaces: no wait or watch (the unscoped watch would miss the other Space); one Space: offered", async () => {
    const two = world(LOCAL_127).bridge();
    expect((await two.check(new Set())).ok).toBe(true);
    expect(await two.canWait!()).toBe(false);
    expect(await two.canWatch!()).toBe(false);
    const w = world(LOCAL_127, { one: true });
    const one = w.bridge();
    expect((await one.check(new Set())).ok).toBe(true);
    expect(await one.canWait!()).toBe(true);
    expect(await one.canWatch!()).toBe(true);
  }, 30_000);

  test("a wait Mem didn't hold (`wait_applied: false`, old mail still pending) comes back as held: false, unscoped", async () => {
    const w = world(LOCAL_127, { one: true });
    w.add({ id: "m-old", from: "terminal", to: "ducter", body: "An old note, opened long ago." });
    const b = w.bridge();
    expect((await b.check(new Set())).ok).toBe(true);
    const t0 = Date.now();
    const got = await b.waitInbox!(5, "ducter");
    expect(got).toMatchObject({ ok: true, held: false, ids: ["m-old"] });
    expect(Date.now() - t0).toBeLessThan(4_000);
    expect(w.verbs("inbox").at(-1)).toEqual({ ctx: "ducter", args: ["inbox", "--wait", "5"] });
  }, 30_000);

  test("a watch line is a whole page: the first sets what's there, a changed page is a change, the same page is not", async () => {
    const w = world(LOCAL_127, { one: true });
    w.add({ id: "m-old", from: "terminal", to: "ducter", body: "Already here." });
    const b = w.bridge();
    let changes = 0;
    const watch = b.watchInbox!(() => changes++, "ducter");
    await Bun.sleep(1_200);
    expect(changes).toBe(0);
    w.add({ id: "m-new", from: "terminal", to: "ducter", body: "New one." });
    for (let i = 0; i < 40 && !changes; i++) await Bun.sleep(50);
    expect(changes).toBe(1);
    watch.stop();
    expect(await watch.ended).toEqual({ ok: true });
  }, 30_000);
});

describe("a 0.10.126 CLI on a Local server: the selected-Space page and Mem's plain-text refusals", () => {
  test("each Space read with its own Context, plain `inbox`; no receipt is said", async () => {
    const w = world(LOCAL_126);
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Should I push fix-linux-ci now?" });
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    w.add({ id: "m-out", from: "ducter", to: "terminal", body: "Push it.", read_at: new Date().toISOString() });
    const b = w.bridge();
    const r = await b.check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.messages.map((m) => m.messageId).sort()).toEqual(["m-own", "m-team"]);
    expect(inboxReads(w)).toEqual([
      { ctx: "ducter", args: ["inbox"] },
      { ctx: "ducter-in-team", args: ["inbox"] },
    ]);
    expect(r.receipts).toBeUndefined();
    expect(r.reads).toBeUndefined();
  }, 30_000);

  test("a refused wait, watch and follow (plain text, exit 1) are each tried once and remembered", async () => {
    const w = world(LOCAL_126, { one: true });
    const b = w.bridge();
    expect((await b.check(new Set())).ok).toBe(true);
    expect(await b.canWait!()).toBe(true);
    expect(await b.waitInbox!(5, "ducter")).toMatchObject({ ok: false });
    expect(await b.canWait!()).toBe(false);
    expect(await b.canWatch!()).toBe(true);
    const watch = b.watchInbox!(() => {}, "ducter");
    expect(await watch.ended).toMatchObject({ ok: false });
    expect(await b.canWatch!()).toBe(false);
    expect(await b.canFollow!()).toBe(true);
    expect(await b.follow!("op-x", HOME_SPACE)).toMatchObject({ ok: false });
    expect(await b.canFollow!()).toBe(false);
    expect(w.verbs("inbox").filter((c) => c.args.includes("--wait"))).toHaveLength(1);
    expect(w.verbs("follow")).toHaveLength(1);
  }, 30_000);

  test("a moment's trouble is not a refusal: a failed wait is asked again", async () => {
    const w = world({ NMEM_FAKE_VERSION: "0.10.127", NMEM_FAKE_INBOX_WAIT: "error", NMEM_FAKE_MODE: "remote" });
    const b = w.bridge();
    expect((await b.check(new Set())).ok).toBe(true);
    expect(await b.waitInbox!(5, "ducter")).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await b.canWait!()).toBe(true);
  }, 30_000);
});

describe("Cloud: as it was", () => {
  test("one wide identity inbox with the home's Context, wait and watch offered, no request id on a send", async () => {
    const w = world({ NMEM_FAKE_VERSION: "0.10.127", NMEM_FAKE_API_URL: "https://cloud.nowledge.co/remote-api" });
    w.add({ id: "m-own", from: "terminal", to: "ducter", body: "Should I push fix-linux-ci now?" });
    w.add({ id: "m-team", from: "reviewer", to: "ducter-in-team", body: "Is the HawDB bench on main still red?", space: TEAM });
    const b = w.bridge();
    const r = await b.check(new Set());
    expect(r.ok && r.messages.map((m) => m.messageId).sort()).toEqual(["m-own", "m-team"]);
    expect(inboxReads(w).map((c) => c.ctx)).toEqual(["ducter"]);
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

describe("the partner: a wait Mem didn't hold hands back to the timer, never a loop", () => {
  test("held: false with nothing new: one wait, then the minute checks", async () => {
    const clock = new FakeClock();
    const timers = fakeTimers(clock);
    const fc = fakeCore(clock, tmp());
    const fr = fakeRunner(async (_i, s) => s.end());
    fr.bindCards(fc.cards);
    let waits = 0;
    let checks = 0;
    const bridge: BridgeClient = {
      async check() {
        checks++;
        return { ok: true, messages: [] };
      },
      async reply() {
        return { ok: true, messageId: "bm-r" };
      },
      canWait: async () => true,
      waitInbox: async () => (waits++, { ok: true, ids: [], held: false as const }),
      canWatch: async () => false,
    };
    const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: (e: unknown) => console.error(e), memory: fakeMemory([]).memory, bridge, bridgeStartMark: false, bridgeRecoverMs: 0, timers });
    timers.onSettle(async () => {
      for (let i = 0; i < 6; i++) await Bun.sleep(1);
      await partner.idle();
    });
    await timers.advance(0);
    await timers.advance(3 * 60_000);
    expect(waits).toBe(1);
    expect(checks).toBeGreaterThanOrEqual(3); // the minute timer carries arrivals
    await partner.close();
  });
});
