// D-PENDING: a live Claude Code session announced its slash commands when it started (system/init
// `slash_commands`, research/08). The runner hands them to the / list at once, with no process
// spawned for a catalog read.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HarnessEvent, HarnessPort, HarnessSession, NativeEntry, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { createRunner, registerTaskTools } from "../src/index.ts";
import { announcedCommands } from "../src/oar.ts";
import { createFakeCore, type FakeCore } from "./fake-core.ts";

test("the init frame's slash_commands are the session's commands, by name; any other frame says nothing", () => {
  const init = { type: "system", subtype: "init", session_id: "s", slash_commands: ["compact", "/review", "kill-ai-slop", "nowledge-mem:search", "with space", 3, "compact"] };
  expect(announcedCommands(init)).toEqual([{ name: "compact" }, { name: "review" }, { name: "kill-ai-slop" }, { name: "nowledge-mem:search" }]);
  expect(announcedCommands({ type: "system", subtype: "compact_boundary" })).toBeUndefined();
  expect(announcedCommands({ type: "assistant", slash_commands: ["x"] })).toBeUndefined();
  expect(announcedCommands(undefined)).toBeUndefined();
});

class FakeSession implements HarnessSession {
  canSteer = false;
  said: NativeEntry[] | undefined;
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
  announced() {
    return this.said;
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

let dir: string;
let core: FakeCore;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-announced-test-"));
  core = createFakeCore(join(dir, "data"));
  registerTaskTools(core);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("runner.announced: the live session's names, at once; nothing before it announces or once it is gone", async () => {
  const sessions: FakeSession[] = [];
  let reads = 0;
  const port: HarnessPort = {
    async start(_spec: SessionSpec) {
      const s = new FakeSession(`s${sessions.length + 1}`);
      sessions.push(s);
      return s;
    },
    async available() {
      return [];
    },
    async inventory() {
      reads++;
      return undefined;
    },
  };
  const runner = createRunner(core, { harness: port, newId: () => "tsk00001" });
  const card = await runner.openTask({ persona: "p1", title: "Fix CI", brief: "b", harness: "claude-code" });
  await runner.whenStarted(card.taskId);
  expect(runner.announced!(card.taskId)).toBeUndefined();
  sessions[0]!.said = [{ name: "compact" }, { name: "kill-ai-slop" }];
  expect(runner.announced!(card.taskId)).toEqual({ harness: "claude-code", commands: [{ name: "compact" }, { name: "kill-ai-slop" }] });
  expect(reads).toBe(0);
  expect(runner.announced!("nope")).toBeUndefined();
  await runner.dispose();
});
