// Issue #371: the user asks the partner to stop a task whose computer lost its AI agent. Before, the
// only way was task_send, which tried to wake the missing agent ("harness pi is not installed") and
// failed; and ending a failed task (D633's one end) left it failed. Now task_send mode 'end' puts it
// down through the one end every door uses, its agent never woken, the Log saying it was the user.
// The real core, the real runner, the real partner tools; a fake agent.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import type { HarnessEvent, HarnessPort, HarnessSession, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { startCore } from "../../core/src/core.ts";
import { createRunner } from "../../runner/src/index.ts";
import { createPartner } from "../src/partner.ts";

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

class Pi implements HarnessPort {
  missing = false;
  starts: SessionSpec[] = [];
  sessions: Quiet[] = [];
  async start(spec: SessionSpec) {
    this.starts.push(spec);
    if (this.missing) throw new Error("harness pi is not installed");
    const s = new Quiet(`pi-${this.starts.length}`);
    this.sessions.push(s);
    return s;
  }
  async available() {
    return [{ harness: "pi", installed: !this.missing, loggedIn: true }];
  }
}

const until = async (fn: () => unknown, label: string, ms = 3000) => {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error(`timeout: ${label}`);
    await Bun.sleep(5);
  }
};

function boot() {
  const dir = mkdtempSync(join(tmpdir(), "ducter-371-partner-"));
  const pi = new Pi();
  const core = startCore({ dataDir: dir, port: 0, batchMs: 5, platform: "darwin", push: false, deviceProbes: { cua: async () => ({ missing: "test" }), native: async () => undefined, harnesses: async () => [{ harness: "pi", installed: true, loggedIn: true }], kind: async () => "laptop" } });
  let n = 0;
  const runner = createRunner(core, { harness: pi, newId: () => `put371${String(++n).padStart(3, "0")}`, parkIdleMs: 0 });
  core.setRunner(runner);
  const partner = createPartner(core as never, runner, { prewarm: false, spine: false, persistState: false, onError: () => {} });
  stops.push(() => rmSync(dir, { recursive: true, force: true }));
  stops.push(async () => (await partner.close(), await runner.dispose(), await core.stop()));
  const send = (args: object) => core.mcp.call({ role: "partner" } as never, "task_send", args) as Promise<{ ok: boolean; error?: string; ended?: string; already?: string }>;
  return { core, runner, pi, send };
}

/** A task that ran, parked, and then couldn't carry on: pi gone from its computer (#363's failed). */
async function cantCarryOn(b: ReturnType<typeof boot>) {
  const card = await b.runner.openTask({ persona: "default", title: "Fix the export", brief: "Fix the CSV export.", harness: "pi", language: "en" });
  await b.runner.whenStarted(card.taskId);
  await b.pi.sessions[0]!.close();
  await until(() => b.core.tasks.get(card.taskId)?.residency === "parked", "parked");
  b.pi.missing = true;
  return card.taskId;
}

test("#371: task_send to a task whose agent is gone isn't delivered, and says mode 'end' puts it down", async () => {
  const b = boot();
  const id = await cantCarryOn(b);
  const r = await b.send({ taskId: id, text: "User decided to stop this task." });
  expect(r.ok).toBe(false);
  expect(r.error).toContain("mode 'end'");
});

test("#371: the user puts down a task that couldn't carry on: dropped through the one end, its agent never woken, the Log says it was the user through the partner", async () => {
  const b = boot();
  const id = await cantCarryOn(b);
  // It is failed (couldn't carry on), as #363 leaves it.
  await b.send({ taskId: id, text: "carry on" }).catch(() => undefined);
  await until(() => b.core.tasks.get(id)?.attention === "failed", "failed");
  const starts = b.pi.starts.length;
  const r = await b.send({ taskId: id, text: "放下吧，不用做了", mode: "end" });
  expect(r).toMatchObject({ ok: true, ended: "dropped" });
  // Put down, never left failed (end-task.ts used to skip a failed task).
  expect(b.core.tasks.get(id)?.attention).toBe("dropped");
  // The missing agent was never asked to start for it.
  await Bun.sleep(30);
  expect(b.pi.starts.length).toBe(starts);
  // The Log: the user put it down, through the partner, with their words.
  const said = b.core.log.read({ stream: `task:${id}`, kinds: ["task_event"], limit: 1000 }).map((e) => e.body as Bodies["task_event"]).find((e) => e.from === "partner" && e.role === "system");
  expect(said?.text).toBe('The user put this task down, through the partner: "放下吧，不用做了". Its agent was not woken.');
  // Again: already put down, nothing more logged.
  expect(await b.send({ taskId: id, text: "drop it", mode: "end" })).toMatchObject({ ok: true, already: "put_down" });
});

test("#371: a finished task put down by the user is done, not dropped (D633)", async () => {
  const b = boot();
  const card = await b.runner.openTask({ persona: "default", title: "Write the notes", brief: "Write the notes.", harness: "pi", language: "en" });
  await b.runner.whenStarted(card.taskId);
  b.core.log.append({ stream: `task:${card.taskId}`, origin: "task", kind: "report", body: { taskId: card.taskId, state: "done", summary: "Wrote the notes.", evidence: [] } });
  await b.pi.sessions[0]!.close();
  await until(() => b.core.tasks.get(card.taskId)?.residency === "parked", "parked");
  expect(await b.send({ taskId: card.taskId, text: "close it", mode: "end" })).toMatchObject({ ok: true, ended: "done" });
  expect(b.core.tasks.get(card.taskId)?.attention).toBe("done");
});
