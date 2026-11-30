import type { LogStore } from "@ducter/protocol/src/internal.ts";
import { testTempDir } from "../../../scripts/test/tmp.ts";

/** A temp dir under the run's one root (scripts/test/tmp.ts): removed by the test, and by the run
 *  on failure or a signal even if the test's own cleanup never ran. */
export function tempDir(): { dir: string; cleanup: () => void } {
  return testTempDir("ducter-core-");
}

export function openTask(log: LogStore, taskId: string, title = "Fix the flaky test") {
  return log.append({
    stream: `task:${taskId}`,
    origin: "partner",
    kind: "task_open",
    body: { taskId, title, project: "foo", place: { kind: "none" }, harness: "claude-code", brief: "Fix it." },
  });
}

export function report(log: LogStore, taskId: string, r: Partial<import("@ducter/protocol").Bodies["report"]>) {
  return log.append({
    stream: `task:${taskId}`,
    origin: "task",
    kind: "report",
    body: { taskId, state: "progress", summary: "Working on it.", questions: [], evidence: [], ...r },
  });
}

export const tick = () => new Promise((r) => setTimeout(r, 0));
