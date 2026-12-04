// D-PENDING: the partner's conversation, findable from the person's other AI tools, opt-in. Each
// closed part's frozen digest goes to Mem as one thread under the persona, only with the switch on,
// only parts that closed after it, never a part with someone else's words, never anything key-shaped,
// once per part. Real SQLite Log and spine store; fake Mem (and a fake nmem binary for the round trip).
import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { openLog, type SqliteLog } from "../../core/src/log.ts";
import { openPushStore } from "../../core/src/push.ts";
import { openSettings } from "../../core/src/settings.ts";
import { createNmemClient } from "../src/memory.ts";
import type { SegmentDigest } from "../src/spine/digest.ts";
import { createToMem, keyShaped, othersWords, threadOf } from "../src/spine/to-mem.ts";
import { createPartner } from "../src/index.ts";
import { memorySpineStore } from "../src/spine/spine.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner, type Script } from "./fakes.ts";

let dirs: string[] = [];
const closers: (() => void)[] = [];
afterEach(() => {
  closers.splice(0).forEach((c) => c());
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});
const tmp = (p: string) => {
  const d = mkdtempSync(join(tmpdir(), p));
  dirs.push(d);
  return d;
};

/** A frozen part as the spine writes it: the release plan talked through on 2026-12-02. */
function digest(id: string, from: number, to: number, over: Partial<SegmentDigest> = {}): SegmentDigest {
  return {
    v: 1,
    id,
    from,
    to,
    t0: "2026-12-02T09:10:00.000Z",
    t1: "2026-12-02T09:40:00.000Z",
    srcTokens: 2400,
    writer: "sonnet",
    toc: [{ from, to, gist: "0.1.164 发布计划：先合 #395，周五发", keys: ["0.1.164", "#395", "周五", "rc/0.1.164"] }],
    decisions: [{ id: "D-1", text: "0.1.164 周五发，先合 #395", why: "HTML 预览要赶在周会前", at: from + 1 }],
    superseded: [{ old: "周四发", new: "周五发", at: from + 2 }],
    anchors: [{ at: from, quote: "发布放周五吧，#395 先合" }],
    opened: [{ id: "O-1", who: "me", text: "周五早上提醒发版", at: to }],
    closed: [],
    windows: [],
    narrative: "Talked through the 0.1.164 release: #395 merges first, the release moves to Friday.",
    ...over,
  };
}

function world(o: { from?: () => number | undefined; down?: "unreachable" | "signed_out" } = {}) {
  const dir = tmp("ducter-to-mem-");
  let t = Date.parse("2026-12-02T09:00:00Z");
  const log: SqliteLog = openLog({ path: join(dir, "ducter.db"), persona: "default", clock: { now: () => t } });
  closers.push(() => log.close?.());
  const user = (text: string, extra: Partial<Bodies["user_msg"]> = {}) => ((t += 60_000), log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text, ...extra } }));
  const ai = (text: string) => ((t += 30_000), log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text } }));
  const mem = fakeMemory([], o.down ? { down: o.down } : {});
  let on: number | undefined = 0;
  const toMem = createToMem({ log, store: log.spine, memory: () => mem.memory, from: o.from ?? (() => on), persona: () => ({ id: "default", name: "Pebble" }) });
  const freeze = (d: SegmentDigest) => log.spine.freeze({ id: d.id, kind: "segment", fromSeq: d.from, toSeq: d.to, body: d });
  return { log, user, ai, mem, toMem, freeze, setOn: (v: number | undefined) => (on = v) };
}

describe("a closed part goes to Mem", () => {
  test("switch on: exactly one thread, with provenance, no key-shaped text; the same part again writes nothing", async () => {
    const w = world();
    const a = w.user("发布放周五吧，#395 先合");
    w.ai("好，周五发 0.1.164，#395 先合。");
    const b = w.ai("周五早上我提醒你。");
    w.freeze(digest("S0001", a.seq, b.seq));
    await w.toMem.sweep();
    expect(w.mem.savedThreads.length).toBe(1);
    const th = w.mem.savedThreads[0]!;
    expect(th.id).toMatch(/^ducter-default-S0001-[0-9a-f]{12}$/);
    expect(th.title).toBe("Pebble: 0.1.164 发布计划：先合 #395，周五发");
    expect(th.messages).toHaveLength(1);
    const body = th.messages[0]!.content;
    // The summary, never the chat's lines: the partner's own words are not in it.
    expect(body).not.toContain("周五早上我提醒你。");
    expect(body).toContain("0.1.164 周五发，先合 #395");
    expect(body).toContain("> 发布放周五吧，#395 先合");
    // Provenance: the persona, the part and its Log range.
    expect(body).toContain(`From Ducter: persona default, part S0001, Log #${a.seq} to #${b.seq}.`);
    expect(keyShaped(body)).toBe(false);
    expect(w.log.spine.memSettled!().get("S0001")).toBe(`sent:${th.id}`);
    // Again, and again after a restart-like fresh sweeper over the same store: nothing more.
    await w.toMem.sweep();
    await createToMem({ log: w.log, store: w.log.spine, memory: () => w.mem.memory, from: () => 0, persona: () => ({ id: "default", name: "Pebble" }) }).sweep();
    expect(w.mem.savedThreads.length).toBe(1);
  });

  test("switch off, or memory off (the partner's from() is undefined): nothing is written or settled", async () => {
    const w = world();
    const a = w.user("发布放周五吧");
    w.freeze(digest("S0001", a.seq, w.ai("好").seq));
    w.setOn(undefined);
    await w.toMem.sweep();
    expect(w.mem.savedThreads).toEqual([]);
    expect(w.log.spine.memSettled!().size).toBe(0);
  });

  test("no backfill: a part that closed before the switch was turned on stays here; the next one goes", async () => {
    const w = world();
    const a = w.user("上周的事");
    const b = w.ai("好");
    w.freeze(digest("S0001", a.seq, b.seq));
    w.setOn(b.seq); // turned on now: S0001 closed at or before it
    const c = w.user("发布放周五吧，#395 先合");
    const d = w.ai("好");
    w.freeze(digest("S0002", c.seq, d.seq));
    await w.toMem.sweep();
    expect(w.mem.savedThreads.map((t) => t.messages[0]!.content.match(/part (S\d+)/)![1])).toEqual(["S0002"]);
  });

  test("anything key-shaped in the summary: the part stays here, said as secret", async () => {
    const w = world();
    const a = w.user("token 是 sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWx0123456789");
    w.freeze(digest("S0001", a.seq, w.ai("收到").seq, { anchors: [{ at: a.seq, quote: "token 是 sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWx0123456789" }] }));
    await w.toMem.sweep();
    expect(w.mem.savedThreads).toEqual([]);
    expect(w.log.spine.memSettled!().get("S0001")).toBe("secret");
  });

  test("Mem out of reach: nothing settled, and the next sweep sends it", async () => {
    const dir = tmp("ducter-to-mem-down-");
    const log = openLog({ path: join(dir, "ducter.db"), persona: "default" });
    closers.push(() => log.close?.());
    const a = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "发布放周五吧" } });
    log.spine.freeze({ id: "S0001", kind: "segment", fromSeq: a.seq, toSeq: a.seq, body: digest("S0001", a.seq, a.seq) });
    const down = fakeMemory([], { down: "unreachable" });
    const up = fakeMemory();
    let mem = down;
    const tm = createToMem({ log, store: log.spine, memory: () => mem.memory, from: () => 0, persona: () => ({ id: "default", name: "Pebble" }) });
    await tm.sweep();
    expect(log.spine.memSettled!().size).toBe(0);
    mem = up;
    await tm.sweep();
    expect(up.savedThreads.length).toBe(1);
  });
});

describe("chat apps: a part with someone else's words stays here whole", () => {
  test("a Slack thread, a forwarded message, something shared in: the part is kept here; a one-to-one Telegram part goes", async () => {
    const w = world();
    const cases: [string, Partial<Bodies["user_msg"]>][] = [
      ["slack thread", { via: "slack", thread: { app: "slack", said: [{ who: "other", name: "Alice", text: "Can we ship Thursday instead?" }] } }],
      ["forwarded", { via: "wechat", forwarded: { from: "Bob" } }],
      ["shared", { via: "share", shared: { at: 4, app: "Safari" } as Bodies["user_msg"]["shared"] }],
    ];
    let n = 0;
    for (const [what, extra] of cases) {
      const a = w.user(`看看这个 (${what})`, extra);
      w.freeze(digest(`S000${++n}`, a.seq, w.ai("好").seq));
    }
    const t = w.user("发布放周五吧，#395 先合", { via: "telegram" });
    w.freeze(digest(`S000${++n}`, t.seq, w.ai("好").seq));
    await w.toMem.sweep();
    const settled = w.log.spine.memSettled!();
    expect([settled.get("S0001"), settled.get("S0002"), settled.get("S0003")]).toEqual(["others", "others", "others"]);
    expect(w.mem.savedThreads.length).toBe(1);
    expect(w.mem.savedThreads[0]!.messages[0]!.content).toContain("part S0004");
  });

  test("othersWords reads only typed facts", () => {
    const e = (body: Partial<Bodies["user_msg"]>) => ({ seq: 1, ts: "", persona: "p", stream: "channel", origin: "user", kind: "user_msg", body: { text: "x", ...body } }) as never;
    expect(othersWords([e({ via: "telegram" })])).toBe(false);
    expect(othersWords([e({ via: "imessage" })])).toBe(false);
    expect(othersWords([e({ forwarded: {} })])).toBe(true);
    expect(othersWords([e({ thread: { app: "slack" } })])).toBe(true);
  });
});

describe("the partner wires it to the switch", () => {
  function partnerWith(settings: Record<string, unknown>, from: number | undefined, script: Script = async (_i, s) => s.end()) {
    const clock = new FakeClock();
    const fc = fakeCore(clock, tmp("ducter-to-mem-p-"));
    const offers: number[] = [];
    const core = { ...fc.core, settings: { get: () => settings, setForgetter() {}, setMemState() {}, memTalkFrom: () => from, offerMemTalk: (seq: number) => offers.push(seq) } as any };
    const fr = fakeRunner(script);
    fr.bindCards(fc.cards);
    const mem = fakeMemory([{ id: "m_cc", title: "HawDB release: bump Cargo.toml and CHANGELOG.md together", content: "Before tagging…", date: "2026-11-15", kind: "procedure", source: "claude-code" }]);
    const store = memorySpineStore();
    const partner = createPartner(core, fr.runner, { now: clock.now, persistState: false, onError: () => {}, memory: mem.memory, spine: { store, writer: { name: "none", write: async () => "{}" }, pokeMs: 0 } });
    closers.push(() => void partner.close());
    const a = fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "发布放周五吧" } });
    store.freeze({ id: "S0001", kind: "segment", fromSeq: a.seq, toSeq: a.seq, body: digest("S0001", a.seq, a.seq) });
    return { fc, partner, mem, store, offers };
  }

  test("memory off: nothing goes, whatever the switch", async () => {
    const p = partnerWith({ memory: false, memTalk: true }, 0);
    await p.partner.toMem!.sweep();
    expect(p.mem.savedThreads).toEqual([]);
  });

  test("memory on, switch off: nothing goes", async () => {
    const p = partnerWith({ memory: true }, undefined);
    await p.partner.toMem!.sweep();
    expect(p.mem.savedThreads).toEqual([]);
  });

  test("memory on, switch on: the part goes once", async () => {
    const p = partnerWith({ memory: true, memTalk: true }, 0);
    await p.partner.toMem!.sweep();
    await p.partner.toMem!.sweep();
    expect(p.mem.savedThreads.length).toBe(1);
  });

  test("the first 想起了 from another AI tool places the offer under it; the person's own memory doesn't", async () => {
    const p = partnerWith({ memory: true }, undefined, async (_i, s) => {
      await p.fc.callTool("memory_search", { query: "HawDB release CHANGELOG" });
      s.say("Bump Cargo.toml and add the CHANGELOG entry in the same commit. [[m1]]");
      s.end();
    });
    const u = p.fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "Cutting a HawDB release today; anything first?" } });
    p.partner.onTrigger(u);
    await p.partner.idle();
    const rec = p.fc.events.find((e) => e.kind === "memory_recalled")!;
    expect((rec.body as Bodies["memory_recalled"]).by).toBe("tool");
    expect(p.offers).toEqual([rec.seq]);
  });
});

describe("the switch and its one offer (core settings)", () => {
  function open(pinned = false) {
    const dir = tmp("ducter-to-mem-s-");
    const log = openLog({ path: join(dir, "log.db"), persona: "p" });
    closers.push(() => log.close?.());
    const s = openSettings({ dataDir: dir, log, push: openPushStore(dir), persona: { name: "Pebble", identity: "" }, memoryPinnedOff: pinned });
    return { s, log, dir };
  }

  test("off by default; on keeps the Log head as its start; off stops it", () => {
    const { s, log } = open();
    expect(s.get().memTalk).toBeUndefined();
    expect(s.memTalkFrom!()).toBeUndefined();
    log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "hi" } });
    s.set({ memTalk: true });
    expect(s.get().memTalk).toBe(true);
    expect(s.memTalkFrom!()).toBe(log.head());
    s.set({ memory: false });
    expect(s.memTalkFrom!()).toBeUndefined(); // memory off sends nothing
    s.set({ memory: true, memTalk: false });
    expect(s.memTalkFrom!()).toBeUndefined();
  });

  test("the offer goes under the first other-tool 想起了 only, survives a restart, and never comes back after a no", () => {
    const { s, log, dir } = open();
    s.offerMemTalk!(41);
    s.offerMemTalk!(57); // a later one never moves it
    expect(s.get().memTalkOffer).toBe(41);
    const again = openSettings({ dataDir: dir, log, push: openPushStore(dir), persona: { name: "Pebble", identity: "" } });
    expect(again.get().memTalkOffer).toBe(41);
    again.set({ memTalkDecline: true });
    expect(again.get().memTalkOffer).toBeUndefined();
    again.offerMemTalk!(90);
    expect(again.get().memTalkOffer).toBeUndefined();
    // Turning it on and off later never brings the offer back either.
    again.set({ memTalk: true });
    again.set({ memTalk: false });
    again.offerMemTalk!(91);
    expect(again.get().memTalkOffer).toBeUndefined();
  });

  test("answered by turning it on (from the line or Settings): settled for good", () => {
    const { s } = open();
    s.offerMemTalk!(41);
    s.set({ memTalk: true });
    expect(s.get().memTalkOffer).toBeUndefined();
    s.set({ memTalk: false });
    s.offerMemTalk!(60);
    expect(s.get().memTalkOffer).toBeUndefined();
  });

  test("memory off or held off: no offer is placed", () => {
    const { s } = open();
    s.set({ memory: false });
    s.offerMemTalk!(41);
    s.set({ memory: true });
    expect(s.get().memTalkOffer).toBeUndefined();
    s.offerMemTalk!(42);
    expect(s.get().memTalkOffer).toBe(42);
    const held = open(true).s;
    held.offerMemTalk!(41);
    expect(held.get().memTalkOffer).toBeUndefined();
  });
});

describe("a fake-Mem round trip", () => {
  test("the thread nmem took is found by `t search`; the partner's own recall never shows it as another tool's", async () => {
    const dir = tmp("ducter-to-mem-nmem-");
    const bin = join(dir, "nmem");
    writeFileSync(bin, `#!/bin/sh\nexec "${process.execPath}" "${join(import.meta.dir, "fake-threads-nmem.ts")}" "$@"\n`);
    chmodSync(bin, 0o755);
    const state = join(dir, "threads.json");
    const argvLog = join(dir, "argv.log");
    const env = { PATH: process.env.PATH ?? "", HOME: dir, NMEM_FAKE_THREADS: state, NMEM_FAKE_ARGV_LOG: argvLog };
    const client = createNmemClient({ bin, env, identity: () => ({ agentId: "pebble-ducter" }) });
    const th = threadOf(digest("S0001", 3, 9), { persona: "default", name: "Pebble" });
    const r = await client.saveThread!(th);
    expect(r).toEqual({ ok: true, id: th.id });
    // Again: Mem keeps one thread under that id.
    await client.saveThread!(th);
    const args = (await Bun.file(argvLog).text()).trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(args[0]).toEqual(expect.arrayContaining(["t", "import", "-s", "ducter", `--id=${th.id}`, `--idempotency-key=${th.id}`, "--agent-id", "pebble-ducter"]));
    // Another tool searching (Claude Code's own `nmem t search`): it is there, said by its source.
    const p = Bun.spawnSync([bin, "--json", "t", "search", "-n", "5", "--", "0.1.164 周五"], { env });
    const found = JSON.parse(p.stdout.toString()).threads;
    expect(found.length).toBe(1);
    expect(found[0]).toMatchObject({ thread_id: th.id, source: "ducter", title: "Pebble: 0.1.164 发布计划：先合 #395，周五发" });
    // The partner's own thread search skips Ducter's own (its conversation is the Log).
    const own = await client.threads!("0.1.164 周五", 3);
    expect(own).toEqual({ ok: true, threads: [] });
  });
});
