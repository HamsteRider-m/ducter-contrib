// #338 (D-PENDING): a task opened through the real runner with `replaces` retires the old one in
// core, whatever the task_open's origin (the runner writes every real open as origin system).
// By id only: an unrelated later task with the same title retires nothing.
import { afterEach, expect, test } from "bun:test";
import type { HarnessEvent, HarnessPort, HarnessSession } from "@ducter/protocol/src/internal.ts";
import type { Bodies } from "@ducter/protocol";
import { createRunner } from "../../runner/src/index.ts";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

class Quiet implements HarnessSession {
  canSteer = true;
  private done = false;
  private wake?: () => void;
  constructor(readonly id: string) {}
  busy() {
    return false;
  }
  async send() {}
  async interrupt() {}
  async close() {
    this.done = true;
    this.wake?.();
  }
  events(): AsyncIterable<HarnessEvent> {
    const self = this;
    return {
      async *[Symbol.asyncIterator]() {
        while (!self.done) await new Promise<void>((r) => (self.wake = r));
      },
    };
  }
}

class Port implements HarnessPort {
  n = 0;
  async start() {
    return new Quiet(`s${++this.n}`);
  }
  async available() {
    return ["claude-code", "codex"].map((harness) => ({ harness, installed: true, loggedIn: true }));
  }
}

function boot() {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, platform: "darwin", push: false, deviceProbes: { cua: async () => ({ missing: "test" }), native: async () => undefined, harnesses: async () => ["claude-code", "codex"].map((harness) => ({ harness, installed: true, loggedIn: true })), kind: async () => "laptop" } });
  let n = 0;
  const runner = createRunner(core, { harness: new Port(), newId: () => `rpl${String(++n).padStart(5, "0")}`, parkIdleMs: 0 });
  core.setRunner(runner);
  stops.push(t.cleanup, () => core.stop(), () => runner.dispose());
  return { core, runner };
}

const onHandIds = (core: ReturnType<typeof boot>["core"]) => core.tasks.onHand().tasks.map((c) => c.taskId);

test("#338: the runner's own open with replaces sets the failed task aside and takes it off Tasks", async () => {
  const { core, runner } = boot();
  const old = await runner.openTask({ persona: "default", title: "Morning brief for Dec 1, 09:00", brief: "b", harness: "claude-code" });
  await runner.whenStarted(old.taskId);
  core.tasks.setState(old.taskId, "failed", "parked", "harness exited: model overloaded");
  expect(onHandIds(core)).toContain(old.taskId);

  const again = await runner.openTask({ persona: "default", title: "Morning brief for Dec 1, 09:00", brief: "b", harness: "claude-code", replaces: old.taskId });
  const open = core.log.read({ stream: `task:${again.taskId}`, kinds: ["task_open"] }).at(-1)!;
  expect(open.origin).toBe("system"); // the real path: not the partner's origin
  expect((open.body as Bodies["task_open"]).replaces).toBe(old.taskId);
  expect(core.tasks.get(old.taskId)?.attention).toBe("superseded");
  expect(onHandIds(core)).not.toContain(old.taskId);
  expect(onHandIds(core)).toContain(again.taskId);
});

test("#338: an unrelated later task with the same title retires nothing; a re-append of the open retires once", async () => {
  const { core, runner } = boot();
  const old = await runner.openTask({ persona: "default", title: "Morning brief", brief: "b", harness: "claude-code" });
  await runner.whenStarted(old.taskId);
  core.tasks.setState(old.taskId, "failed", "parked", "harness exited");
  const later = await runner.openTask({ persona: "default", title: "Morning brief", brief: "b", harness: "claude-code" });
  await runner.whenStarted(later.taskId);
  expect(core.tasks.get(old.taskId)?.attention).toBe("failed");
  expect(onHandIds(core)).toContain(old.taskId);

  // Another partner's task is not this one's to retire.
  const other = await runner.openTask({ persona: "second", title: "Morning brief", brief: "b", harness: "claude-code", replaces: old.taskId });
  expect(core.tasks.get(old.taskId)?.attention).toBe("failed");
  void other;

  // Retired once; the person brings it back; a later re-append of the same open (a retitle) leaves it.
  const again = await runner.openTask({ persona: "default", title: "Morning brief", brief: "b", harness: "claude-code", replaces: old.taskId });
  expect(core.tasks.get(old.taskId)?.attention).toBe("superseded");
  core.tasks.setState(old.taskId, "failed", "parked", "brought back");
  const prev = core.log.read({ stream: `task:${again.taskId}`, kinds: ["task_open"] }).at(-1)!;
  core.log.append({ persona: prev.persona, stream: prev.stream, origin: "partner", kind: "task_open", body: { ...(prev.body as Bodies["task_open"]), title: "Morning brief, renamed" } });
  expect(core.tasks.get(old.taskId)?.attention).toBe("failed");
});
