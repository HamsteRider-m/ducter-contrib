// D711: one owner of the cadence. On hel 0.1.117, the Keep 「nowledge-co 自动 PR 评审」 (a
// routine, 从 18:51 起每 1 小时) had a run that reported progress and armed its own 45-minute wait.
// The run task became a loop and woke itself every 45 minutes (it kept working — it posted reviews
// after the person's Go), while every hourly firing of the routine hit the running task, was
// recorded as "上一轮还在跑，这次没跑", and the Keep page showed a whole day of skips. Two clocks
// owned one Keep. Now the Keep owns the cadence: a run is exactly one round (its brief says so, and
// never to set a wait of its own); a self-set next-round timer is cancelled at once; a round that
// reported progress with such a wait ends there, so the routine's next firing starts a fresh round.
// A run waiting for the person is said once as 等你 on the page; the hourly skips behind it fold.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, RoutineBody, RoutineTrigger, Runner, TaskCard, TaskLoopBody } from "@ducter/protocol";
import { foldRounds } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { startCore, type Core } from "../src/core.ts";
import { openLog } from "../src/log.ts";
import { tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** 2026-11-28 19:50 in Shanghai: the hourly firing is a minute away. */
const NOW = Date.parse("2026-11-28T11:50:00Z");
const TRIGGER: RoutineTrigger = { kind: "time", every: "hours", hours: 1, time: "18:51", zone: "world", tz: "Asia/Shanghai" };
const NAME = "nowledge-co 自动 PR 评审";
const SAID = "每 1 小时自动评审 nowledge-co 送来的 PR，写好的评审发之前问你。";
const SELF_WAIT = "下一轮 PR 邀评巡查";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});
const flush = async () => {
  for (let i = 0; i < 40; i++) await tick();
};

function boot(dir?: string, clock = new FakeClock(NOW)) {
  const t = dir ? { dir, cleanup: () => {} } : tempDir();
  const core: Core = startCore({ dataDir: join(t.dir, "data"), port: 0, push: false, batchMs: 5, clock, keeps: { endAsk: async () => ({ none: true }) } });
  stops.push(t.cleanup, () => core.stop());
  core.settings.set({ language: "zh" });
  core.setPartner({ onTrigger: () => {} });
  const briefs: string[] = [];
  const tasks: string[] = [];
  const woke: { taskId: string; text: string }[] = [];
  let n = 0;
  const runner = {
    harness: { start: async () => ({}), available: async () => [] },
    async openTask(input: { title: string; brief: string }): Promise<TaskCard> {
      const taskId = `rt${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none" }, harness: "codex", brief: input.brief } });
      core.tasks.setState(taskId, "working", "hot");
      briefs.push(input.brief);
      tasks.push(taskId);
      return core.tasks.get(taskId) as TaskCard;
    },
    send: async (taskId: string, text: string) => {
      woke.push({ taskId, text });
      return { delivered: "prompted" as const };
    },
    interrupt: async () => {},
    drop: async () => {},
  };
  core.setRunner(runner as unknown as Runner);
  return { core, clock, briefs, tasks, woke };
}
type Boot = ReturnType<typeof boot>;

const runs = (b: Boot) => b.core.log.read({ kinds: ["routine_run"], limit: 1000 }).map((e) => e.body as Bodies["routine_run"]);
/** The round's own 45-minute wait, as the agent armed it on hel. */
const selfWait = (b: Boot, taskId: string) => b.core.log.append({ stream: "channel", origin: "task", kind: "waiter", body: { waiterId: `w_${taskId}_${Math.random().toString(36).slice(2)}`, reason: SELF_WAIT, taskId, wakes: "task", state: "armed", at: new Date(b.clock.now() + 45 * MIN).toISOString() } as Bodies["waiter"] });
const armed = (b: Boot, taskId: string) => b.core.work.waiters.views().filter((w) => w.taskId === taskId && w.state === "armed");
const say = (b: Boot, taskId: string, state: Bodies["report"]["state"], summary: string) => b.core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state, summary, questions: [], evidence: [] } });
const turnEnd = (b: Boot, taskId: string) => b.core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", raw: { turnEnd: true } } });
const prepare = async (b: Boot) => {
  const made = await b.core.keeps.make({ title: NAME, said: SAID, brief: SAID, wake: { at: TRIGGER }, whenWords: "从 18:51 起每 1 小时", lookNow: true });
  if (!made.ok) throw new Error(made.error);
  await flush();
  return made.keep.keepId;
};

test("the Keep owns the cadence: a self-set 45-minute wait is cancelled, the round ends at its report, and every hourly firing is a real round", async () => {
  const b = boot();
  const keepId = await prepare(b);
  expect(b.tasks).toEqual(["rt1"]);
  // The brief says it is one round of a Keep, and that Ducter's clock starts the next: never a wait of its own.
  expect(b.briefs[0]).toContain("This is one round of a Keep Ducter keeps on");
  expect(b.briefs[0]).toContain("never wait_for or re-arm a timer for a next round yourself");

  // Round 1 ends the way it did on hel: it arms its own 45-minute wait, then reports progress.
  selfWait(b, "rt1");
  await flush();
  expect(armed(b, "rt1")).toEqual([]); // the second clock is cancelled at once
  say(b, "rt1", "progress", "审了 5 个请求，2 个有修改；#11754 的评审批了再发。");
  await flush();
  turnEnd(b, "rt1");
  await flush();
  expect(runs(b).filter((r) => r.taskId === "rt1").at(-1)).toMatchObject({ state: "done" });
  // It never became a loop of its own, and the Keep page shows one done round, not a skip.
  expect(b.core.work.loops.get("rt1")).toBeUndefined();
  expect(b.core.keeps.page(keepId)!.rounds.filter((r) => r.state === "skipped")).toEqual([]);
  expect(b.core.keeps.all().length).toBe(1);

  // The next hourly firing is a fresh round, never "上一轮还在跑".
  b.clock.advance(2 * MIN); // 19:52: the 19:51 firing is behind it
  await flush();
  expect(b.tasks).toEqual(["rt1", "rt2"]);
  expect(runs(b).filter((r) => r.state === "skipped")).toEqual([]);
  expect(b.briefs[1]).toContain("This is one round of a Keep");

  // Round 2 reports progress first, then arms its wait (the other order): the round still ends at the report.
  say(b, "rt2", "progress", "没有新变化。");
  await flush();
  selfWait(b, "rt2");
  await flush();
  expect(armed(b, "rt2")).toEqual([]);
  turnEnd(b, "rt2");
  await flush();
  expect(runs(b).filter((r) => r.taskId === "rt2").at(-1)).toMatchObject({ state: "done" });

  // And the hour after that starts round 3. One clock, real rounds.
  b.clock.advance(HOUR);
  await flush();
  expect(b.tasks).toEqual(["rt1", "rt2", "rt3"]);
  expect(runs(b).filter((r) => r.state === "skipped")).toEqual([]);
  expect(b.core.work.loops.get("rt2")).toBeUndefined();
  expect(b.core.work.waiters.views().filter((w) => w.state === "armed" && b.tasks.includes(w.taskId ?? ""))).toEqual([]);
});

test("a round waiting for the person says 等你 once; the hourly skips behind it are one row, never one an hour", async () => {
  const b = boot();
  const keepId = await prepare(b);
  // The round wrote the reviews and asks before posting them (the Go is the person's): the
  // needs_input report makes the card (decisions.ts), whose question the page says back as 等你.
  b.core.tasks.setState("rt1", "needs_you", "warm");
  say(b, "rt1", "needs_input", "2 个 PR 的评审写好了，发到 GitHub？");
  await flush();
  expect(b.core.tasks.get("rt1")!.pendingDecision?.question).toBe("2 个 PR 的评审写好了，发到 GitHub？");
  // Its own nudge timer is still a second clock: cancelled, and the round stays open — the
  // person's answer is this round's, and the page says 等你 once.
  selfWait(b, "rt1");
  await flush();
  expect(armed(b, "rt1")).toEqual([]);
  expect(b.core.work.loops.get("rt1")).toBeUndefined();
  // Three hourly firings wait for the person: each is a skipped run with the same reason.
  for (let i = 0; i < 3; i++) {
    b.clock.advance(HOUR);
    await flush();
  }
  expect(runs(b).filter((r) => r.state === "skipped" && r.reason === "previous_running")).toHaveLength(3);
  const page = b.core.keeps.page(keepId)!;
  // 等你 said once, with what it asks.
  const waiting = page.rounds.filter((r) => r.waiting);
  expect(waiting).toHaveLength(1);
  expect(waiting[0]!.waiting!.question).toBe("2 个 PR 的评审写好了，发到 GitHub？");
  // The consecutive skips with one reason are one row on the page (its own fold), never three.
  const folds = foldRounds(page.rounds).filter((x) => "fold" in x);
  expect(folds.filter((x) => x.kind === "skipped")).toHaveLength(1);
  const skipFold = folds.find((x) => x.kind === "skipped");
  expect(skipFold && "fold" in skipFold ? skipFold.fold.length : 0).toBe(3);
  expect(b.core.keeps.all().length).toBe(1);
});

/** An old home's Log, written as 0.1.117's code left it: the run's task had become a loop, its
 *  45-minute wait armed, its progress report recorded. The upgrade must end the old run by itself. */
function seedOldHome(dataDir: string, clock: FakeClock) {
  const dbDir = join(dataDir, "data");
  mkdirSync(dbDir, { recursive: true });
  const log = openLog({ path: join(dbDir, "ducter.db"), persona: "default", clock });
  const iso = (ms: number) => new Date(ms).toISOString();
  const routine: RoutineBody = {
    routineId: "rt_review",
    name: NAME,
    trigger: TRIGGER,
    triggerWords: "从 18:51 起每 1 小时",
    brief: SAID,
    reports: "on_change",
    effect: "read_only",
    budget: { monthTokens: 20_000_000 },
    state: "active",
    createdAt: iso(NOW - DAY),
    reviewAt: iso(NOW + 20 * DAY),
  };
  log.append({ stream: "routine:rt_review", origin: "schedule", kind: "routine", body: routine });
  log.append({ stream: "routine:rt_review", origin: "schedule", kind: "routine_run", body: { routineId: "rt_review", runId: "run_old", scheduledFor: iso(NOW - 10 * MIN), state: "started", taskId: "rt0" } });
  log.append({ stream: "task:rt0", origin: "partner", kind: "task_open", body: { taskId: "rt0", title: "11月28日 19:51的nowledge-co 自动 PR 评审", project: "", place: { kind: "none" }, harness: "codex", brief: SAID } });
  log.append({ stream: "task:rt0", origin: "system", kind: "task_state", body: { taskId: "rt0", attention: "blocked", residency: "cold", reason: SELF_WAIT } });
  const loop: TaskLoopBody = { taskId: "rt0", state: "on", reason: SELF_WAIT, everyMs: 45 * MIN, rhythmBy: "task", since: iso(NOW - 10 * MIN), by: "rounds" };
  log.append({ stream: "task:rt0", origin: "system", kind: "task_loop", body: loop });
  log.append({ stream: "channel", origin: "task", kind: "waiter", body: { waiterId: "w_stale", reason: SELF_WAIT, taskId: "rt0", wakes: "task", state: "armed", at: iso(NOW + 45 * MIN) } as Bodies["waiter"] });
  log.append({ stream: "task:rt0", origin: "task", kind: "report", body: { taskId: "rt0", state: "progress", summary: "审了 5 个请求；下一轮 45 分钟后。", questions: [], evidence: [] } });
  log.close();
}

test("an old home recovers by itself: the run's stale loop is retired on upgrade, its next wake ends the old round, and the next firing is fresh", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  seedOldHome(t.dir, new FakeClock(NOW));
  const clock = new FakeClock(NOW);
  const b = boot(t.dir, clock);
  // The hour's firing that already passed is one skip (the old run is still going); the Keep is one.
  b.clock.advance(2 * MIN);
  await flush();
  expect(runs(b).filter((r) => r.state === "skipped" && r.reason === "previous_running")).toHaveLength(1);
  expect(b.core.keeps.all()).toHaveLength(1);
  // The stale loop on the run task is retired: it arms nothing, and its record ends.
  expect(b.core.work.loops.get("rt0")?.state).toBe("ended");
  expect(b.core.work.waiters.views().filter((w) => w.taskId === "rt0" && w.state === "armed" && w.waiterId === "w_stale")).toHaveLength(1); // the armed wait survives to fire
  // Its own wait fires at its time: the wake is a plain one (no round-paragraph trap).
  b.clock.advance(45 * MIN);
  await flush();
  expect(b.woke.some((w) => w.taskId === "rt0" && w.text.includes("到时间了") && w.text.includes(SELF_WAIT))).toBe(true);
  // Never the round-paragraph that told the agent to rest on its own wait.
  expect(b.woke.filter((w) => w.taskId === "rt0").every((w) => !w.text.includes("这是循环里的一轮"))).toBe(true);
  // The task, in its old habit, reports progress and arms its own next round: the wait is
  // cancelled and the old round ends here.
  const old = runs(b).filter((r) => r.taskId === "rt0").at(-1)!;
  selfWait(b, "rt0");
  await flush();
  say(b, "rt0", "progress", "再看了一轮，没有新变化。");
  await flush();
  turnEnd(b, "rt0");
  await flush();
  expect(runs(b).filter((r) => r.runId === old.runId).at(-1)).toMatchObject({ state: "done" });
  expect(armed(b, "rt0")).toEqual([]);
  // The next hourly firing starts a fresh round, told the new rule.
  b.clock.advance(HOUR);
  await flush();
  expect(b.tasks).toEqual(["rt1"]);
  expect(runs(b).filter((r) => r.taskId === "rt1")).toHaveLength(1);
  expect(b.briefs[0]).toContain("This is one round of a Keep");
  // Nothing second-clock remains: no loop on any run, no armed wait.
  expect(b.core.work.loops.get("rt0")!.state).toBe("ended");
  expect(b.core.work.loops.get("rt1")).toBeUndefined();
  expect(b.core.work.waiters.views().filter((w) => w.state === "armed" && [...b.tasks, "rt0"].includes(w.taskId ?? ""))).toEqual([]);
});
