// D711 (shots): the author's own home on 0.1.117, one morning: the Keep 「nowledge-co 自动 PR
// 评审」 (a routine, 从 18:51 起每 1 小时) whose run at 19:51 reported progress and armed its own
// 45-minute wait, so every hourly firing was recorded as 上一轮还在跑 and the page showed a day of
// skips while the work went on. Here the Log has exactly that history (15 skipped firings and the
// run's one needs_input round with its question); the page is whatever this build draws.
//   DUCTER_PORT=7960 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-keepround.ts
// then open /app#keep=<id> (the id is printed). Never this machine's gh, oo or Mem.
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, RoutineBody } from "@ducter/protocol";
import { openLog, startCore } from "./demo-core.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const now = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-keepround-"));
mkdirSync(dataDir, { recursive: true });
const iso = (ms: number) => new Date(ms).toISOString();
const NAME = w("nowledge-co 自动 PR 评审", "nowledge-co PR reviews, on its own");
const SAID = w(
  "每 1 小时自动评审 nowledge-co 送来的 PR，写好的评审发之前问我。",
  "Every hour, review the PRs nowledge-co sends me; ask before posting what I wrote.",
);

// The history as 0.1.117 left it, written with a clock that walks forward as each event is appended.
let t = now - 15 * HOUR - 50 * MIN;
const seedClock = { now: () => t, setTimeout: () => 0, clearTimeout: () => {} };
const log = openLog({ path: join(dataDir, "ducter.db"), persona: "default", clock: seedClock });
// A restart over the same data folder must not append the night twice.
const seeded = log.read({ stream: "routine:rt_review", kinds: ["routine"], limit: 1 }).length > 0;
const routine: RoutineBody = {
  routineId: "rt_review",
  name: NAME,
  trigger: { kind: "time", every: "hours", hours: 1, time: "18:51", zone: "world", tz: "Asia/Shanghai" },
  triggerWords: w("从 18:51 起每 1 小时", "Every hour from 18:51"),
  brief: SAID,
  reports: "on_change",
  effect: "read_only",
  budget: { monthTokens: 20_000_000 },
  state: "active",
  createdAt: iso(now - 9 * DAY),
  reviewAt: iso(now + 20 * DAY),
};
if (!seeded) {
log.append({ stream: "routine:rt_review", origin: "schedule", kind: "routine", body: routine });
// The run of 19:51: it opened, reported its round's progress, posted nothing, and asked before posting.
log.append({ stream: "routine:rt_review", origin: "schedule", kind: "routine_run", body: { routineId: "rt_review", runId: "run_1951", scheduledFor: iso(t), state: "started", taskId: "rt_keepround" } });
log.append({ stream: "task:rt_keepround", origin: "schedule", kind: "task_open", body: { taskId: "rt_keepround", title: w("11月28日 19:51的nowledge-co 自动 PR 评审", "nowledge-co PR reviews for Nov 28, 19:51"), project: "", place: { kind: "none" }, harness: "codex", brief: SAID, language: zh ? "zh" : "en" } });
log.append({ stream: "task:rt_keepround", origin: "system", kind: "task_state", body: { taskId: "rt_keepround", attention: "needs_you", residency: "warm", waitsFor: w("2 个 PR 的评审写好了，发到 GitHub？", "2 PR reviews are written; post them to GitHub?") } });
log.append({ stream: "channel", origin: "task", kind: "decision", body: { decisionId: "d_keepround", taskId: "rt_keepround", question: w("2 个 PR 的评审写好了，发到 GitHub？", "2 PR reviews are written. Post them to GitHub?"), goLabel: w("发到 GitHub", "Post to GitHub"), holdLabel: w("先不发", "Not yet"), defaultOption: "hold", reversible: false } });
log.append({ stream: "task:rt_keepround", origin: "task", kind: "report", body: { taskId: "rt_keepround", state: "needs_input", summary: w("审了 5 个请求：2 个有新提交已复审，3 个没变；2 份评审写好了，等你发。#11754 的改动我按之前的意见核了一遍。", "Reviewed 5 requests: 2 had new commits and were reviewed again, 3 unchanged; 2 reviews are written and wait for your Go. Re-checked #11754 against the earlier comments."), questions: [], evidence: [] } });
log.append({ stream: "channel", origin: "task", kind: "waiter", body: { waiterId: "w_keepround", reason: w("下一轮 PR 邀评巡查", "the next round of PR review requests"), taskId: "rt_keepround", wakes: "task", state: "armed", at: iso(now + 30 * MIN) } as Bodies["waiter"] });
// The loop it became (the second clock), kept on the run's task: the page's Keep does not show it.
log.append({ stream: "task:rt_keepround", origin: "system", kind: "task_loop", body: { taskId: "rt_keepround", state: "on", reason: w("下一轮 PR 邀评巡查", "the next round of PR review requests"), everyMs: 45 * MIN, rhythmBy: "task", since: iso(now - 15 * HOUR), by: "rounds" } });
// Every hourly firing since: 上一轮还在跑，这次没跑.
for (let i = 15; i >= 1; i--) {
  t = now - i * HOUR + 10 * MIN;
  log.append({ stream: "routine:rt_review", origin: "schedule", kind: "routine_run", body: { routineId: "rt_review", runId: `run_skip_${i}`, scheduledFor: iso(now - i * HOUR), state: "skipped", reason: "previous_running" } });
}
}
log.close();

const core = startCore({ dataDir, port: Number(process.env.DUCTER_PORT ?? 7960), batchMs: 5, push: false });
core.settings.set({ language: zh ? "zh" : "en" });
const keep = core.keeps.all().find((k) => k.from.kind === "routine" && k.from.routineId === "rt_review");
console.log(`[demo] D711 one clock (${zh ? "zh" : "en"}) at http://127.0.0.1:${core.port}/app (data: ${dataDir})`);
console.log(`[demo] keep ${keep?.keepId ?? "(none)"}`);
console.log(`[demo] ws ${core.port}`);
