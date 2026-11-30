// #338 (D-PENDING): a routine run that failed before doing anything gets its one safe retry, and
// the retry is opened with `replaces` = the failed run's task: the old one ends superseded and
// leaves Tasks. A later, independent round of the same routine (same title shape) replaces nothing.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createOnHandAway } from "../src/onhand-away.ts";
import { createRegistry } from "../src/registry.ts";
import { retireOnOpen } from "../src/replaces.ts";
import { createWork } from "../src/work.ts";
import { report, tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};

function setup() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-11-09T02:00:00Z"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const away = createOnHandAway({ dataDir: t.dir, now: () => clock.now() });
  const stopRetire = retireOnOpen({ log, tasks, away });
  const inputs: { title: string; replaces?: string }[] = [];
  let n = 0;
  const runner = {
    // As the real runner writes it: origin system, the input's replaces carried on the body.
    async openTask(input: { persona?: string; title: string; brief: string; replaces?: string }) {
      const taskId = `rt338_${++n}`;
      inputs.push({ title: input.title, ...(input.replaces ? { replaces: input.replaces } : {}) });
      log.append({ persona: input.persona, stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none" }, harness: "claude-code", brief: input.brief, ...(input.replaces ? { replaces: input.replaces } : {}) } });
      tasks.setState(taskId, "working", "hot");
      return tasks.get(taskId) as TaskCard;
    },
    async send() {
      return { delivered: "prompted" as const };
    },
    async interrupt() {},
  } as unknown as Runner;
  const work = createWork({ log, tasks, mcp: createMcpHub({ secret: "s" }), runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10, defaultZone: "Asia/Shanghai" });
  cleanups.push(() => {
    stopRetire();
    work.stop();
    log.close();
    t.cleanup();
  });
  const runs = () => log.read({ kinds: ["routine_run"], limit: 1000 }).map((e) => e.body as Bodies["routine_run"]);
  const go = (decisionId: string) => log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user" } });
  return { clock, log, tasks, away, work, inputs, runs, go, task: (i: number) => `rt338_${i}` };
}

const daily9: RoutineTrigger = { kind: "time", every: "day", time: "09:00", zone: "world", tz: "Asia/Shanghai" };
const turnEnd = (log: ReturnType<typeof openLog>, taskId: string) => log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", raw: { turnEnd: true } } });

test("#338: the safe retry replaces the run that failed before doing anything; the next day's round replaces nothing", async () => {
  const s = setup();
  const v = await s.work.routines.propose({ name: "日报", trigger: daily9, brief: "Daily notes." });
  s.go(v.decisionId!);
  await flush();
  s.clock.advance(23 * 60 * MIN); // 09:00 Shanghai
  await flush();
  expect(s.inputs).toHaveLength(1);
  s.tasks.setState(s.task(1), "failed", "parked", "harness exited: model overloaded");
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "failed", retryAt: expect.any(String) });
  expect(s.tasks.get(s.task(1))?.attention).toBe("failed");

  s.clock.advance(12 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(2);
  expect(s.inputs[1]!.replaces).toBe(s.task(1));
  expect(s.tasks.get(s.task(1))?.attention).toBe("superseded");
  expect(s.away.isTask(s.task(1))).toBe(true);

  // The retry works: one result stands.
  report(s.log, s.task(2), { state: "done", summary: "notes written" });
  turnEnd(s.log, s.task(2));
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "done", taskId: s.task(2) });
  expect(s.tasks.get(s.task(2))?.attention).not.toBe("failed");

  // The next day's round is its own: no replaces, nothing retired.
  s.clock.advance(24 * 60 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(3);
  expect(s.inputs[2]!.replaces).toBeUndefined();
  expect(s.away.isTask(s.task(2))).toBe(false);
});

test("#338: a retry that fails too stays on Tasks for a look; only the first one was set aside", async () => {
  const s = setup();
  const v = await s.work.routines.propose({ name: "日报", trigger: daily9, brief: "Daily notes." });
  s.go(v.decisionId!);
  await flush();
  s.clock.advance(23 * 60 * MIN);
  await flush();
  s.tasks.setState(s.task(1), "failed", "parked", "harness exited: model overloaded");
  await flush();
  s.clock.advance(12 * MIN);
  await flush();
  report(s.log, s.task(2), { state: "failed", summary: "still overloaded" });
  turnEnd(s.log, s.task(2));
  s.tasks.setState(s.task(2), "failed", "parked", "still overloaded");
  await flush();
  expect(s.tasks.get(s.task(1))?.attention).toBe("superseded");
  expect(s.tasks.get(s.task(2))?.attention).toBe("failed");
  expect(s.away.isTask(s.task(2))).toBe(false);
});
