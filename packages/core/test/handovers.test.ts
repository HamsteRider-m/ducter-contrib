// D-PENDING: 交给 Ducter / Hand it to Ducter. A conversation the person runs by hand in their own
// Claude Code hands itself to Ducter (`ducter take`, or a Go on 等你在那边退出就接上); the computer
// it runs on sees its process end; the home carries it on there once, with its own hand-over as
// the task's brief and first checkpoint, says one line in the conversation, and shows the wait on
// Tasks meanwhile (a day at most, then one quiet line). Synthetic sessions and fake processes only.
import { afterEach, expect, test } from "bun:test";
import { appendFileSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, TaskCard } from "@ducter/protocol";
import type { Runner, WorkerLinks } from "@ducter/protocol/src/internal.ts";
import { startCore } from "../src/core.ts";
import { compactionOf } from "../src/local-agents/agents.ts";
import { createLocalAgents } from "../src/local-agents/index.ts";
import { lastRecord } from "../src/local-agents/read.ts";
import { cleanHandover, createHandovers, handoversDir, handoverState, HANDOVER_WAIT_MS, readHandovers, writeHandover } from "../src/handovers.ts";
import { createWorkerRecords } from "../src/worker-records.ts";
import { openLog } from "../src/log.ts";
import { writeSession } from "./fixtures-agents.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const ID = "7c1b2e44-0b5e-4c2e-9a77-2f3d1c0e9a11";
const PID = 48_123;
const NOW = Date.now();

/** A lead session in Claude Code's record shape, compacted twice, with a sessions/<pid>.json while its process runs. */
function lead(home: string, folder: string) {
  const file = writeSession(home, { agent: "claude-code", id: ID, cwd: folder, branch: "main", model: "claude-opus-5", title: "Ducter lead", turns: [["Lead the hand-over feature", "On it."]], startedAt: new Date(NOW - 3 * 86_400_000), updatedAt: new Date(NOW - 60_000) });
  const base = { cwd: folder, sessionId: ID, version: "2.1.335", gitBranch: "main", isSidechain: false };
  const summary = (n: number) => ({ parentUuid: `b${n}`, ...base, type: "user", isCompactSummary: true, isVisibleInTranscriptOnly: true, message: { role: "user", content: `This session is being continued from a previous conversation that ran out of context. The conversation is summarized below:\nSummary ${n}: the D-PENDING hand-over is designed; next, the worker watch.` }, uuid: `s${n}`, timestamp: new Date(NOW - (3 - n) * 3600_000).toISOString() });
  for (const n of [1, 2]) {
    appendFileSync(file, `${JSON.stringify({ parentUuid: null, logicalParentUuid: `x${n}`, ...base, type: "system", subtype: "compact_boundary", compactMetadata: { trigger: "auto", preTokens: 190_000 }, uuid: `b${n}`, timestamp: new Date(NOW - (3 - n) * 3600_000).toISOString() })}\n`);
    appendFileSync(file, `${JSON.stringify(summary(n))}\n`);
    appendFileSync(file, `${JSON.stringify({ parentUuid: `s${n}`, ...base, type: "user", message: { role: "user", content: `after compaction ${n}: carry on` }, uuid: `u${n}`, timestamp: new Date(NOW - (3 - n) * 3600_000 + 1000).toISOString() })}\n`);
  }
  const sessions = join(home, ".claude", "sessions");
  mkdirSync(sessions, { recursive: true });
  writeFileSync(join(sessions, `${PID}.json`), JSON.stringify({ pid: PID, sessionId: ID, cwd: folder, status: "busy" }));
  return file;
}

function boot(o: { largeBytes?: number } = {}) {
  const t = tempDir();
  const home = join(t.dir, "home");
  const data = join(t.dir, "data");
  const folder = join(home, "dev", "ducter");
  mkdirSync(folder, { recursive: true });
  const file = lead(home, folder);
  const live = new Set([PID]);
  const reader = createLocalAgents({ home, env: {}, alive: (p) => live.has(p) });
  const core = startCore({ dataDir: data, port: 0, batchMs: 5, localAgents: reader, ...(o.largeBytes ? { outsideLargeBytes: o.largeBytes } : {}), deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [], kind: async () => "laptop" } });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const opened: Parameters<Runner["openTask"]>[0][] = [];
  let n = 0;
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      opened.push(input);
      await Bun.sleep(5); // a carry-on takes a moment: a second look meanwhile must not open another
      const taskId = `ho${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: input.project ?? "", place: input.place ?? { kind: "none" }, harness: input.harness ?? "claude-code", brief: input.brief, ...(input.adopt ? { outside: { agent: input.adopt.agent, sessionId: input.adopt.sessionId, startedAt: input.adopt.startedAt } } : {}) } });
      return core.tasks.get(taskId)!;
    },
    send: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  return { core, data, home, folder, file, live, reader, opened };
}

const handed = (b: ReturnType<typeof boot>, extra: Partial<Parameters<typeof cleanHandover>[0]> = {}) => {
  const h = cleanHandover({ agent: "claude-code", sessionId: ID, cwd: b.folder, pid: PID, note: "Doing: the hand-over feature.\nStopped: two background agents.\nNext: the worker watch.", by: "terminal", ...extra }, Date.now());
  if (typeof h === "string") throw new Error(h);
  writeHandover(b.data, h);
  return h;
};
const channel = (b: ReturnType<typeof boot>) => b.core.log.read({ stream: "channel", limit: 1000 });

test("its own newest compaction summary is read backwards from the end, never the whole file", () => {
  const b = boot();
  const c = compactionOf("claude-code", b.file, statSync(b.file).size);
  expect(c?.text).toContain("Summary 2:");
  expect(c?.text).not.toContain("Summary 1:");
  // Across chunk edges: a chunk far smaller than one record still finds it whole.
  const r = lastRecord(b.file, statSync(b.file).size, (x) => x.isCompactSummary === true, 1 << 20, 64);
  expect(String((r?.message as { content: string }).content)).toContain("Summary 2:");
  // The summary is never taken for the person's last words.
  expect(b.reader.summary("claude-code", ID)?.lastPrompt).toBe("after compaction 2: carry on");
  expect(b.reader.history("claude-code", ID).some((x) => x.text.includes("Summary"))).toBe(false);
});

test("the computer it runs on tells waiting, closed, moved on and ran out", () => {
  const b = boot();
  const h = handed(b);
  const now = Date.now();
  expect(handoverState(h, b.reader, now)).toBe("waiting");
  // /clear or /resume in the same terminal: that process has another conversation open now.
  writeFileSync(join(b.home, ".claude", "sessions", `${PID}.json`), JSON.stringify({ pid: PID, sessionId: "another-session-0001" }));
  expect(handoverState(h, b.reader, now)).toBe("closed");
  writeFileSync(join(b.home, ".claude", "sessions", `${PID}.json`), JSON.stringify({ pid: PID, sessionId: ID }));
  b.live.clear();
  expect(handoverState(h, b.reader, now)).toBe("closed");
  expect(handoverState(h, b.reader, now + HANDOVER_WAIT_MS + 1)).toBe("expired");
});

test("handed over on the home: waits on Tasks, then is carried on once, with its note as brief and first checkpoint, said in one line", async () => {
  const b = boot();
  handed(b, { ongoing: "Every 30 min: look at CI on the open PRs" });
  await b.core.handovers.lookNow();
  expect(b.opened).toHaveLength(0);
  const wait = b.core.tasks.onHand().waiters.find((w) => w.waiterId.startsWith("handover:"));
  expect(wait).toMatchObject({ state: "armed" });
  expect(wait!.reason).toContain("Claude Code");
  expect(wait!.reason).toContain(b.folder); // the test home is not the home folder: no ~
  expect(Date.parse(wait!.until!) - Date.now()).toBeGreaterThan(HANDOVER_WAIT_MS - 60_000);

  // /exit: the process ends. Two looks at once carry it on once.
  b.live.clear();
  await Promise.all([b.core.handovers.lookNow(), b.core.handovers.lookNow()]);
  expect(b.opened).toHaveLength(1);
  const o = b.opened[0]!;
  expect(o.place).toEqual({ kind: "folder", device: "local", path: b.folder });
  expect(o.brief.startsWith("Doing: the hand-over feature.")).toBe(true);
  expect(o.adopt).toMatchObject({ agent: "claude-code", sessionId: ID, note: expect.stringContaining("Next: the worker watch."), ongoing: "Every 30 min: look at CI on the open PRs", summary: expect.stringContaining("Summary 2:") });
  expect(o.adopt!.fresh).toBeUndefined();
  // The file is gone there; the record says which task; Tasks no longer waits.
  expect(readHandovers(b.data)).toEqual([]);
  expect(b.core.handovers.list()[0]).toMatchObject({ state: "taken", taskId: "ho1", ongoing: true });
  expect(b.core.tasks.onHand().waiters.some((w) => w.waiterId.startsWith("handover:"))).toBe(false);
  // One line, the task's chip under it.
  const acks = channel(b).filter((e) => e.kind === "ack");
  expect(acks).toHaveLength(1);
  expect((acks[0]!.body as Bodies["ack"]).text).toBe(`Carrying on your Claude Code conversation in ${b.folder} on ${b.core.handovers.list()[0]!.computer}.`);
  const job = channel(b).find((e) => e.kind === "job_status")!.body as Bodies["job_status"];
  expect(job).toMatchObject({ jobId: (acks[0]!.body as Bodies["ack"]).jobId, taskId: "ho1", state: "running" });

  // Handed over again by mistake: it is that task already; never a second one.
  handed(b);
  await b.core.handovers.lookNow();
  expect(b.opened).toHaveLength(1);
});

test("a transcript too large to resume: a new session of the same agent from its own summary", async () => {
  const b = boot({ largeBytes: 1024 });
  handed(b);
  b.live.clear();
  await b.core.handovers.lookNow();
  expect(b.opened[0]!.adopt).toMatchObject({ fresh: "large", summary: expect.stringContaining("Summary 2:") });
  expect(b.opened[0]!.harness).toBe("claude-code");
});

test("never closed in a day: ends quietly with one line on Tasks; 再等等 waits again", async () => {
  const b = boot();
  const h = handed(b, { until: new Date(Date.now() - 1000).toISOString(), at: new Date(Date.now() - HANDOVER_WAIT_MS - 1000).toISOString() });
  expect(h.until < new Date().toISOString()).toBe(true);
  await b.core.handovers.lookNow();
  expect(b.opened).toHaveLength(0);
  expect(readHandovers(b.data)).toEqual([]);
  const on = b.core.tasks.onHand();
  const missed = (on.missed ?? []).find((w) => w.waiterId.startsWith("handover:"));
  expect(missed).toMatchObject({ state: "expired", unmet: "it stayed open there" });
  expect(channel(b).some((e) => e.kind === "ai_msg" || e.kind === "ack")).toBe(false);
  // 再等等 / Wait again: a day more, where it runs.
  expect(await b.core.handovers.act(missed!.waiterId, "rearm")).toBe(true);
  expect(readHandovers(b.data)).toHaveLength(1);
  expect(b.core.tasks.onHand().waiters.some((w) => w.waiterId === missed!.waiterId)).toBe(true);
});

test("the pull path: the partner's card for a session still open; Go waits for it there", async () => {
  const b = boot();
  const id = b.core.handovers.offer({ agent: "claude-code", id: ID, computer: "hel", folder: "~/dev/ducter", ask: "then cut the release" });
  const card = channel(b).find((e) => e.kind === "decision")!.body as Bodies["decision"];
  expect(card).toMatchObject({ decisionId: id, question: "It's still open in Claude Code on hel.", goLabel: "Pick it up when you close it there", defaultOption: "hold", reversible: false, handover: { agent: "claude-code", sessionId: ID, device: "local" } });
  b.core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: id, option: "go", by: "user" } });
  for (let i = 0; i < 50 && !readHandovers(b.data).length; i++) await Bun.sleep(10);
  const [h] = readHandovers(b.data);
  expect(h).toMatchObject({ agent: "claude-code", sessionId: ID, pid: PID, by: "ducter", ask: "then cut the release" });
  b.live.clear();
  await b.core.handovers.lookNow();
  expect(b.opened[0]!.adopt).toMatchObject({ ask: "then cut the release" });
});

test("on a computer for tasks: what it sees comes up; closed there, carried on there and forgotten there", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const log = openLog({ path: join(t.dir, "log.db"), persona: "p" });
  const calls: { op: string; args: unknown }[] = [];
  const link = { id: "mac1", name: "Macbook Pro M3", online: () => true, call: async (op: string, args: unknown) => (calls.push({ op, args }), {}) };
  const adopted: unknown[] = [];
  const hv = createHandovers({
    dataDir: join(t.dir, "data"),
    log,
    reader: createLocalAgents({ home: join(t.dir, "none"), env: {} }),
    outside: () => ({ adopt: async (...a: unknown[]) => (adopted.push(a), { ok: true, taskId: "w1" }), tilde: (p: string) => p }) as never,
    runner: () => ({}) as never,
    persona: () => "p",
    workers: () => ({ link: () => link, list: () => [] }) as unknown as WorkerLinks,
    homeName: () => "hel",
    language: () => "zh",
  });
  const item = { version: 1, agent: "claude-code", sessionId: ID, pid: PID, cwd: "/Users/weyl/dev/ducter", note: "Next: ship it", at: new Date().toISOString(), until: new Date(Date.now() + HANDOVER_WAIT_MS).toISOString(), by: "terminal", home: "/Users/weyl" };
  await hv.fromWorker("mac1", [{ ...item, state: "waiting" }]);
  expect(hv.list()[0]).toMatchObject({ device: "mac1", computer: "Macbook Pro M3", folder: "~/dev/ducter", state: "waiting" });
  expect(hv.decorate({ tasks: [], counts: { needs_you: 0, working: 0, waiting: 0, done_today: 0 }, waiters: [] }).waiters[0]!.reason).toBe("等你在 Macbook Pro M3 上退出 Claude Code，就接着做 ~/dev/ducter 里那段对话");
  await Promise.all([hv.fromWorker("mac1", [{ ...item, state: "closed" }]), hv.fromWorker("mac1", [{ ...item, state: "closed" }])]);
  expect(adopted).toHaveLength(1);
  expect(adopted[0]).toMatchObject([{}, "p", "claude-code", ID, undefined, undefined, { closed: true, device: "mac1", handover: { note: "Next: ship it" } }]);
  expect(calls).toEqual([{ op: "handover_done", args: { agent: "claude-code", id: ID } }]);
  const said = log.read({ stream: "channel", kinds: ["ack"] }).map((e) => (e.body as Bodies["ack"]).text);
  expect(said).toEqual(["接着做你 Macbook Pro M3 上 ~/dev/ducter 里那个 Claude Code 对话了。"]);
});

test("a worker reads a session handed over in its own terminal without the computer's yes, and only that one", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const home = join(t.dir, "home");
  const folder = join(home, "dev", "ducter");
  mkdirSync(folder, { recursive: true });
  lead(home, folder);
  const data = join(t.dir, "data");
  const reader = createLocalAgents({ home, env: {} });
  const recs = createWorkerRecords({ dataDir: data, reader, home, handed: (agent, id) => readHandovers(data).some((h) => h.agent === agent && h.sessionId === id) });
  expect(await recs.ops.local_session({ agent: "claude-code", id: ID, handover: true })).toEqual({ allowed: false });
  const h = cleanHandover({ agent: "claude-code", sessionId: ID, cwd: folder, by: "terminal" }, Date.now());
  writeHandover(data, h as never);
  expect(existsSync(handoversDir(data))).toBe(true);
  const r = (await recs.ops.local_session({ agent: "claude-code", id: ID, handover: true })) as { allowed: boolean; session?: { bytes?: number }; compaction?: { text: string } };
  expect(r.allowed).toBe(true);
  expect(r.session?.bytes).toBeGreaterThan(0);
  expect(r.compaction?.text).toContain("Summary 2:");
  // Without the hand-over flag, or another session: still the computer's yes.
  expect(await recs.ops.local_session({ agent: "claude-code", id: ID })).toEqual({ allowed: false });
  expect(await recs.ops.local_session({ agent: "claude-code", id: "another-session-0001", handover: true })).toEqual({ allowed: false });
});

test("a hand-over is checked and cleaned before it is kept", () => {
  expect(cleanHandover({ agent: "gemini", sessionId: ID, cwd: "/x" }, 0)).toBe("unknown agent gemini");
  expect(cleanHandover({ agent: "claude-code", sessionId: "../../etc", cwd: "/x" }, 0)).toBe("not a session id");
  expect(cleanHandover({ agent: "claude-code", sessionId: ID, cwd: "relative" }, 0)).toBe("the session's folder must be absolute");
  const h = cleanHandover({ agent: "claude-code", sessionId: ID, cwd: "/x", note: `header Bearer FAKEtestTOKENnotreal0000 and ${"x".repeat(20_000)}` }, 0) as { note: string };
  expect(h.note).not.toContain("FAKEtestTOKENnotreal0000");
  expect([...h.note].length).toBeLessThanOrEqual(12_000 + 20);
});

function failing(answer: () => Record<string, unknown>, lang: "en" | "zh") {
  const t = tempDir();
  stops.push(t.cleanup);
  const log = openLog({ path: join(t.dir, "log.db"), persona: "p" });
  const calls: { op: string; args: unknown }[] = [];
  const link = { id: "mac1", name: "Macbook Pro M3", online: () => true, call: async (op: string, args: unknown) => (calls.push({ op, args }), {}) };
  const hv = createHandovers({
    dataDir: join(t.dir, "data"),
    log,
    reader: createLocalAgents({ home: join(t.dir, "none"), env: {} }),
    outside: () => ({ adopt: async () => answer(), tilde: (p: string) => p }) as never,
    runner: () => ({}) as never,
    persona: () => "p",
    workers: () => ({ link: () => link, list: () => [] }) as unknown as WorkerLinks,
    homeName: () => "hel",
    language: () => lang,
  });
  const item = { version: 1, agent: "claude-code", sessionId: ID, pid: PID, cwd: "/Users/weyl/dev/ducter", at: new Date().toISOString(), until: new Date(Date.now() + HANDOVER_WAIT_MS).toISOString(), by: "terminal", home: "/Users/weyl", state: "closed" };
  return { log, calls, hv, item };
}

test("closed but couldn't be carried on: the runner's own words never reach the person; one card with Try again, zh and en", async () => {
  const RAW = "runner is not available (packages/runner failed to load)";
  for (const lang of ["en", "zh"] as const) {
    const { log, calls, hv, item } = failing(() => ({ ok: false, raw: true, message: RAW }), lang);
    await hv.fromWorker("mac1", [item]);
    const said = JSON.stringify(log.read({ stream: "channel", limit: 100 }).map((e) => e.body));
    expect(said).not.toContain("runner is not available");
    expect(said).not.toContain("packages/runner");
    const card = log.read({ stream: "channel", kinds: ["decision"] }).map((e) => e.body as Bodies["decision"]);
    expect(card).toHaveLength(1);
    expect(card[0]).toMatchObject(lang === "zh" ? { question: "没能接着做：Claude Code 在 Macbook Pro M3 上一开始就出了错", goLabel: "再试一次" } : { question: "Couldn't carry on: Claude Code hit an error as it started on Macbook Pro M3", goLabel: "Try again" });
    // The raw text stays in the record only (for whoever reads the Log).
    expect(hv.list()[0]).toMatchObject({ state: "failed", why: RAW });
    // 再试一次: written again there, so its next look carries it on.
    log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: card[0]!.decisionId, option: "go", by: "user" } });
    for (let i = 0; i < 50 && !calls.some((c) => c.op === "handover_wait"); i++) await Bun.sleep(10);
    expect(calls.some((c) => c.op === "handover_wait")).toBe(true);
  }
});

test("closed with a plain reason (its folder gone): said in words with Try again; its computer away: nothing said, tried at the next look", async () => {
  let answer: Record<string, unknown> = { ok: false, away: true, message: "I can't reach Macbook Pro M3 right now." };
  const { log, hv, item } = failing(() => answer, "en");
  await hv.fromWorker("mac1", [item]);
  expect(log.read({ stream: "channel", limit: 100 })).toEqual([]);
  answer = { ok: false, message: "Its folder ~/dev/ducter isn't there any more." };
  await hv.fromWorker("mac1", [item]);
  const card = log.read({ stream: "channel", kinds: ["decision"] }).map((e) => e.body as Bodies["decision"]);
  expect(card.map((c) => [c.question, c.goLabel])).toEqual([["Couldn't carry on your Claude Code conversation in ~/dev/ducter on Macbook Pro M3: Its folder ~/dev/ducter isn't there any more", "Try again"]]);
});
