// #379 (D-PENDING): the round-done ask in the conversation, for the shots in .shots/fix379/. The person
// asked to fix a flaky test and watch until CI is green three times in a row (an end Ducter cannot
// test, so it is no end); three rounds ran, then a round reports done with its evidence and the
// Keep asks once whether to end. The round's line is a fixed stand-in for the cheap model's reading.
// No model, no gh, no network.
//   DUCTER_PORT=7379 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-keep-done-379.ts
// then open /app (the conversation).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, TaskLoopBody } from "@ducter/protocol";
import { openLog, startCore, stubRunner } from "./demo-core.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const scratch = mkdtempSync(join(tmpdir(), "ducter-demo-keep-done-"));
const dataDir = process.env.DUCTER_DATA_DIR || join(scratch, "data");
mkdirSync(dataDir, { recursive: true });
writeFileSync(join(dataDir, "settings.json"), JSON.stringify({ language: zh ? "zh" : "en" }, null, 2) + "\n", { mode: 0o600 });

const now = Date.now();
const MIN = 60_000;
const at = (min: number) => new Date(now + min * MIN).toISOString();
const log = openLog({ path: join(dataDir, "ducter.db"), persona: "default" });
const id = "t_flaky";
const title = w("盯着 test_sync_retry 修到 CI 连续三轮全绿", "Fix test_sync_retry until CI is green three times in a row");

log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("mem 那个 test_sync_retry 老是 flaky，帮我修好，盯到 CI 连续三轮全绿为止", "test_sync_retry in mem keeps flaking. Fix it and watch until CI is green three times in a row") } });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w("好，我来修，每轮 CI 跑完看一次，三轮全绿就来问你要不要结束。", "On it. I'll look after each CI run and ask you once it's green three times in a row.") } as never });
log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, brief: w("修好 test_sync_retry，盯到 CI 连续三轮全绿。", "Fix test_sync_retry; watch until CI is green three times in a row."), project: "", place: { kind: "none" }, harness: "codex", language: zh ? "zh" : "en" } });
log.append({ stream: `task:${id}`, origin: "system", kind: "task_state", body: { taskId: id, attention: "blocked", residency: "cold" } });
log.append({ stream: `task:${id}`, origin: "system", kind: "task_loop", body: { taskId: id, state: "on", reason: "CI", everyMs: 30 * MIN, rhythmBy: "task", since: at(-120), by: "brief" } as TaskLoopBody });
const rounds = [
  w("修了锁的顺序，#11412 的 CI 全绿。", "Fixed the lock order; CI on #11412 is green."),
  w("#11415 的 CI 全绿，第二轮。", "CI on #11415 is green, the second time."),
];
rounds.forEach((summary, n) => {
  log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { waiterId: `w_${id}_${n}`, taskId: id, wakes: "task", reason: "CI", state: "fired", at: at(-90 + n * 30) } as Bodies["waiter"] });
  log.append({ stream: `task:${id}`, origin: "task", kind: "report", body: { taskId: id, state: "progress", summary, questions: [], evidence: [] } });
});
log.close?.();

const LINE = w("连续三轮 CI 全绿，flaky 的测试修好了", "CI is green three times in a row; the flaky test is fixed");
const core = startCore({
  dataDir,
  port: Number(process.env.DUCTER_PORT ?? 7379),
  keeps: {
    endAsk: async () => ({ none: true }),
    endLook: async () => "open",
    roundAsk: async (x) => ({ line: /#11418/.test(x.report) ? LINE : x.report.split(/[。.]/)[0] }),
  },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
core.keeps.sync();
// The third round: CI green again, and the round says the whole thing is done, with its evidence.
setTimeout(() => {
  core.log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { waiterId: `w_${id}_3`, taskId: id, wakes: "task", reason: "CI", state: "fired", at: new Date().toISOString() } as Bodies["waiter"] });
  core.log.append({
    stream: `task:${id}`,
    origin: "task",
    kind: "report",
    body: {
      taskId: id,
      state: "done",
      summary: w(
        "Ducter：test_sync_retry 的竞态已修（#11418 加了锁），#11412、#11415、#11418 三轮 CI 全绿，没有再出现 flaky。可以结束看守。",
        "Ducter: the race in test_sync_retry is fixed (#11418 adds the lock); CI on #11412, #11415 and #11418 is green, with no flake since. The Keep can end.",
      ),
      questions: [],
      evidence: [
        { kind: "url", label: "#11418", ref: "https://github.com/nowledge-co/mem/pull/11418" },
        { kind: "ci", label: w("CI 3/3 全绿", "CI 3/3 green"), ref: "https://github.com/nowledge-co/mem/actions/runs/11418" },
      ],
    },
  });
}, 1500);
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${dataDir})`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
await new Promise(() => {});
