// D805: the hourly review routine that stopped firing (hel, 2026-12-02/03). Its Keep
// 「nowledge-co 自动 PR 评审」 was a routine 「从 18:51 起每 1 小时（跟着你的时区）」. Its runs on hel's
// Log, every day: 10:51Z–15:51Z (18:51–23:51 in Shanghai), then nothing until 10:51Z the next day,
// apart from a catch-up after a restart. Two causes, both read from the Log:
//   1. "every N hours from HH:MM" started again at HH:MM each day and stopped at midnight: six
//      firings a day, eighteen silent hours, every day.
//   2. hel is a server home in UTC: after each restart a 「跟着你的时区」 routine was read in UTC
//      until a client said its zone again (the 21:51Z/22:51Z catch-ups and the "missed 23:51Z").
// Now the chain runs around the clock, the person's zone holds across a restart, "resume it" on
// an active routine arms its clock again, and an active routine on the clock is never left with
// no timer (a run that never opened is a said skip, not silence).
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createRegistry } from "../src/registry.ts";
import { GUARD_MS } from "../src/routines.ts";
import { nextFirings } from "../src/schedule.ts";
import { createWork } from "../src/work.ts";
import { openTask, report, tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};

/** hel's shape: the server's own zone is UTC; the person's (their app's, kept) is Shanghai. */
function setup(o: { start: number; dir?: string; clock?: FakeClock; hang?: (n: number) => boolean; zone?: () => string | undefined }) {
  const t = o.dir ? { dir: o.dir, cleanup: () => {} } : tempDir();
  const clock = o.clock ?? new FakeClock(o.start);
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  let n = 0;
  const prefix = `h${Math.random().toString(36).slice(2, 6)}_`;
  const runner = {
    async openTask(input: { title: string; brief: string }) {
      const i = ++n;
      if (o.hang?.(i)) return new Promise<TaskCard>(() => {}); // never opens
      const taskId = `${prefix}${i}`;
      openTask(log, taskId, input.title);
      tasks.setState(taskId, "working", "hot");
      return tasks.get(taskId) as TaskCard;
    },
    async send() {
      return { delivered: "prompted" as const };
    },
    async interrupt() {},
  } as unknown as Runner;
  const work = createWork({ log, tasks, mcp: createMcpHub({ secret: "s" }), runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10, defaultZone: "UTC", zone: o.zone ?? (() => "Asia/Shanghai") });
  tasks.setDecorator((x) => work.decorate(x));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    work.stop();
    log.close();
  };
  cleanups.push(() => (close(), t.cleanup()));
  const runs = () => log.read({ kinds: ["routine_run"], limit: 5000 }).map((e) => e.body as Bodies["routine_run"]);
  const done = (taskId: string) => {
    report(log, taskId, { state: "done", summary: "No change: no new review requests." });
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", usage: { inputTokens: 40_000, outputTokens: 1_000 }, raw: { turnEnd: true } } });
    // The person reads them (else three unread reports pause it, D29).
    log.append({ stream: "channel", origin: "user", kind: "read_receipt", body: { upToSeq: Number.MAX_SAFE_INTEGER } });
  };
  return { dir: t.dir, clock, log, tasks, work, runs, done, close };
}

const HOURLY: RoutineTrigger = { kind: "time", every: "hours", hours: 1, time: "18:51", zone: "personal", tz: "UTC" };

test("every N hours from HH:MM runs around the clock: 24 a day, not six (18:51–23:51)", () => {
  const t = { kind: "time", every: "hours", hours: 1, time: "18:51", zone: "world", tz: "Asia/Shanghai" } as const;
  const from = Date.parse("2026-12-02T15:51:00Z"); // 23:51 in Shanghai, the day's last before
  const next = nextFirings(t, from, 3);
  expect(next.map((x) => new Date(x).toISOString())).toEqual(["2026-12-02T16:51:00.000Z", "2026-12-02T17:51:00.000Z", "2026-12-02T18:51:00.000Z"]);
  expect(nextFirings(t, Date.parse("2026-12-03T00:00:00Z"), 24).length).toBe(24);
  // Every 2 hours: the gap is always 2 hours, across midnight too.
  const two = nextFirings({ ...t, hours: 2 }, Date.parse("2026-12-02T14:00:00Z"), 4);
  expect(two.map((x) => new Date(x).toISOString())).toEqual(["2026-12-02T14:51:00.000Z", "2026-12-02T16:51:00.000Z", "2026-12-02T18:51:00.000Z", "2026-12-02T20:51:00.000Z"]);
  // Every 5 hours (not a divisor of 24): counted from its start, 18:51 first, then 5 hours apart, always.
  const anchor = Date.parse("2026-12-02T09:00:00Z"); // made at 17:00 in Shanghai
  const five = nextFirings({ ...t, hours: 5 }, anchor, 6, "Asia/Shanghai", anchor);
  expect(new Date(five[0]!).toISOString()).toBe("2026-12-02T10:51:00.000Z"); // 18:51 that day
  for (let i = 1; i < five.length; i++) expect(five[i]! - five[i - 1]!).toBe(5 * HOUR);
  // Nothing before its own start on its first day.
  expect(nextFirings({ ...t, hours: 1 }, anchor, 1, "Asia/Shanghai", anchor)[0]).toBe(Date.parse("2026-12-02T10:51:00Z"));
});

test("hel's review routine: after the 06:51 (Shanghai) catch-up, 07:51 and every hour after it run", async () => {
  // Made 2026-12-02 17:51 Shanghai, like hel's (created 09:51Z).
  const s = setup({ start: Date.parse("2026-12-02T09:51:16Z") });
  const v = await s.work.routines.make({ name: "nowledge-co 自动 PR 评审", trigger: HOURLY, brief: "Review the PRs nowledge-co asked wey-gu to review.", reports: "on_change", effect: "read_only" });
  await flush();
  // A day and a bit, hour by hour; each run finishes within its hour.
  const until = Date.parse("2026-12-03T07:52:00Z");
  while (s.clock.now() < until) {
    s.clock.advance(HOUR / 2);
    await flush();
    const r = s.work.routines.get(v.routineId)!;
    if (r.running) s.done(r.running), await flush();
  }
  const fired = s.runs().filter((r) => r.state === "started").map((r) => r.scheduledFor);
  // The hours hel never ran: 16:51Z (00:51 Shanghai) through 06:51Z (14:51 Shanghai).
  for (const h of ["2026-12-02T16:51:00.000Z", "2026-12-02T23:51:00.000Z", "2026-12-03T02:51:00.000Z", "2026-12-03T06:51:00.000Z"]) expect(fired).toContain(h);
  expect(fired.length).toBe(22); // every hour from 10:51Z on the 2nd through 07:51Z on the 3rd
  expect(s.work.routines.get(v.routineId)!.nextAt).toBe("2026-12-03T08:51:00.000Z");
});

test("a 「跟着你的时区」 routine keeps the person's zone across a restart on a UTC server home", async () => {
  const t = tempDir();
  cleanups.push(t.cleanup);
  const clock = new FakeClock(Date.parse("2026-12-02T09:51:16Z"));
  const a = setup({ start: 0, dir: t.dir, clock });
  const daily: RoutineTrigger = { kind: "time", every: "day", time: "09:00", zone: "personal", tz: "UTC" };
  const v = await a.work.routines.make({ name: "晨报", trigger: daily, brief: "The morning notes.", reports: "every", effect: "read_only" });
  await flush();
  expect(a.work.routines.get(v.routineId)!.nextAt).toBe("2026-12-03T01:00:00.000Z"); // 09:00 Shanghai
  a.close();
  // Restart (an update): no client has said its zone yet; the person's kept zone still holds.
  clock.advance(HOUR);
  const b = setup({ start: 0, dir: t.dir, clock });
  await flush();
  expect(b.work.routines.get(v.routineId)!.nextAt).toBe("2026-12-03T01:00:00.000Z");
});

test("a daily personal trigger waits for the person's zone: one slot a day, never 09:00Z", async () => {
  const t = tempDir();
  cleanups.push(t.cleanup);
  const clock = new FakeClock(Date.parse("2026-12-02T00:10:00Z")); // 08:10 in Shanghai
  let known = false;
  const s = setup({ start: 0, dir: t.dir, clock, zone: () => (known ? "Asia/Shanghai" : undefined) });
  const daily: RoutineTrigger = { kind: "time", every: "day", time: "09:00", zone: "personal", tz: "UTC" };
  const v = await s.work.routines.make({ name: "晨报", trigger: daily, brief: "The morning notes.", reports: "every", effect: "read_only" });
  await flush();
  // No client has said its zone: the clock waits, and the page shows no invented upcoming time.
  expect(s.work.routines.get(v.routineId)!.nextAt).toBeUndefined();
  expect(s.work.routines.get(v.routineId)!.upcoming).toBeUndefined();
  // 09:00 on the UTC server home passes; the routine must not run then.
  clock.advance(9 * HOUR); // 09:10Z
  await flush();
  expect(s.runs().filter((r) => r.state === "started")).toHaveLength(0);
  expect(s.runs().some((r) => r.scheduledFor === "2026-12-02T09:00:00.000Z")).toBe(false);
  // The person's app says its zone: the missed 09:00 personal (01:00Z) runs late, and the next is one day on.
  known = true;
  s.work.routines.setUserZone("Asia/Shanghai");
  await flush();
  expect(s.runs().filter((r) => r.state === "started").map((r) => r.scheduledFor)).toEqual(["2026-12-02T01:00:00.000Z"]);
  const running = s.work.routines.get(v.routineId)!.running!;
  s.done(running);
  await flush();
  expect(s.work.routines.get(v.routineId)!.nextAt).toBe("2026-12-03T01:00:00.000Z");
  clock.advance(16 * HOUR); // 12-03 01:10Z
  await flush();
  expect(s.runs().filter((r) => r.state === "started").map((r) => r.scheduledFor)).toEqual(["2026-12-02T01:00:00.000Z", "2026-12-03T01:00:00.000Z"]);
});

test("“resume it” on an active routine arms its clock again and answers yes", async () => {
  const s = setup({ start: Date.parse("2026-12-02T09:51:16Z") });
  const v = await s.work.routines.make({ name: "nowledge-co 自动 PR 评审", trigger: HOURLY, brief: "Review the PRs.", reports: "on_change", effect: "read_only" });
  await flush();
  expect(s.work.routines.get(v.routineId)!.state).toBe("active");
  expect(s.work.routines.resume(v.routineId)).toBe(true);
  await flush();
  expect(s.work.routines.get(v.routineId)!.nextAt).toBe("2026-12-02T10:51:00.000Z");
  s.clock.advance(HOUR);
  await flush();
  expect(s.runs().filter((r) => r.state === "started").map((r) => r.scheduledFor)).toEqual(["2026-12-02T10:51:00.000Z"]);
});

test("a run that never opens never silences the routine: the next firings are said as skips, then it runs again", async () => {
  // The first run's task never opens (the runner hangs on it); before, no timer was set again
  // after it, and the routine fell silent for good: no routine_run of any state.
  const s = setup({ start: Date.parse("2026-12-02T09:51:16Z"), hang: (n) => n === 1 });
  const v = await s.work.routines.make({ name: "nowledge-co 自动 PR 评审", trigger: HOURLY, brief: "Review the PRs.", reports: "on_change", effect: "read_only" });
  await flush();
  for (let i = 0; i < 6 * (HOUR / GUARD_MS); i++) {
    s.clock.advance(GUARD_MS);
    await flush();
  }
  const after = s.runs().filter((r) => Date.parse(r.scheduledFor) > Date.parse("2026-12-02T10:51:00Z"));
  expect(after.length).toBeGreaterThanOrEqual(4);
  expect(after.every((r) => r.state === "skipped" && r.reason === "previous_running")).toBe(true);
  expect(s.work.routines.get(v.routineId)!.nextAt).toBeDefined();
});
