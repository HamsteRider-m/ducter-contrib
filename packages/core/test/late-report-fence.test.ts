// Fencing late reports: a task moves to another agent (or computer) while the session it had can't
// be stopped (its worker is away: the close never reaches it). That old session comes back and
// calls report_to_main over HTTP with the token it was started with. Before: the home took it as
// the task's own report (the token named only the task). Now each session's token carries the
// task's generation; an older one is refused on every call, said once in the task's steps, and the
// task's own session carries on untouched. The real core and MCP endpoint, the real runner, a fake agent.
import { afterEach, expect, test } from "bun:test";
import type { HarnessEvent, HarnessPort, HarnessSession, SessionSpec } from "@ducter/protocol/src/internal.ts";
import type { LogEvent } from "@ducter/protocol";
import { createRunner, registerTaskTools } from "../../runner/src/index.ts";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

/** A session whose process can't be reached once it is let go: its worker is away. */
class Away implements HarnessSession {
  canSteer = true;
  sent: string[] = [];
  private done = false;
  private wake?: () => void;
  constructor(
    readonly id: string,
    readonly unreachable: () => boolean,
  ) {}
  busy() {
    return false;
  }
  async send(text: string) {
    this.sent.push(text);
  }
  async interrupt() {}
  async close() {
    this.done = true;
    this.wake?.();
    if (this.unreachable()) throw Object.assign(new Error("vps-2 is not connected"), { offline: true });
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
  away = false;
  specs: SessionSpec[] = [];
  sessions: Away[] = [];
  async start(spec: SessionSpec) {
    this.specs.push(spec);
    const s = new Away(`${spec.harness}-session-${this.sessions.length + 1}`, () => this.away);
    this.sessions.push(s);
    return s;
  }
  async available() {
    return ["claude-code", "codex"].map((harness) => ({ harness, installed: true, loggedIn: true }));
  }
}

function boot(dir: string, port: Port) {
  const core = startCore({ dataDir: dir, port: 0, batchMs: 5, platform: "darwin", push: false, deviceProbes: { cua: async () => ({ missing: "test" }), native: async () => undefined, harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }, { harness: "codex", installed: true, loggedIn: true }], kind: async () => "laptop" } });
  registerTaskTools(core);
  let n = 0;
  const runner = createRunner(core, { harness: port, newId: () => `fence${String(++n).padStart(3, "0")}`, parkIdleMs: 0 });
  core.setRunner(runner);
  return { core, runner, stop: async () => (await runner.dispose(), await core.stop()) };
}

const until = async (fn: () => unknown, label: string, ms = 3000) => {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) throw new Error(`timeout: ${label}`);
    await Bun.sleep(5);
  }
};

/** The token a session was started with, as the agent holds it in its MCP config. */
const tokenOf = (spec: SessionSpec) => (spec.mcp[0] as { headers: Record<string, string> }).headers.Authorization!;

/** A tools/call over the home's real /mcp endpoint, as an agent's MCP client sends it. */
async function callOverHttp(port: number, auth: string, name: string, args: object): Promise<{ isError?: boolean; text: string }> {
  const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  const body = (await res.json()) as { result?: { isError?: boolean; content: { text: string }[] } };
  return { isError: body.result?.isError, text: body.result?.content.map((c) => c.text).join("\n") ?? JSON.stringify(body) };
}

const reports = (core: ReturnType<typeof startCore>, id: string) => core.log.read({ stream: `task:${id}`, kinds: ["report"], limit: 1000 }) as LogEvent<"report">[];
const fencedSteps = (core: ReturnType<typeof startCore>, id: string) =>
  core.log.read({ stream: `task:${id}`, kinds: ["task_event"], limit: 10_000 }).filter((e) => (e.body as { raw?: { fenced?: unknown } }).raw?.fenced);

test("a session the task moved on from calls in late: refused on every call, said once, never the task's report; the new session reports; and after a restart too", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const port = new Port();
  let b = boot(t.dir, port);
  stops.push(() => b.stop());

  const card = await b.runner.openTask({ persona: "default", title: "Add the export field", brief: "Add the export field to the API.", harness: "claude-code", language: "en" });
  await b.runner.whenStarted(card.taskId);
  const id = card.taskId;
  const oldToken = tokenOf(port.specs[0]!);

  // Before any move, the session's own call is the task's report.
  const first = await callOverHttp(b.core.port, oldToken, "checkpoint", { text: "Read the API module" });
  expect(first.isError).toBeFalsy();

  // Its computer drops; the person moves the task to Codex. The old session can't be closed.
  port.away = true;
  const r = await b.runner.switchBody(id, "codex");
  expect(r.ok).toBe(true);
  port.away = false;
  const newToken = tokenOf(port.specs.at(-1)!);
  expect(port.specs.at(-1)!.harness).toBe("codex");
  expect(newToken).not.toBe(oldToken);

  // The old session comes back and reports done: refused, nothing lands, the card is the new session's.
  const before = reports(b.core, id).length;
  const late = await callOverHttp(b.core.port, oldToken, "report_to_main", { state: "done", summary: "Added the field" });
  expect(late.isError).toBe(true);
  expect(late.text).toContain("no longer does this task");
  expect(reports(b.core, id)).toHaveLength(before);
  expect(b.core.tasks.get(id)?.attention).not.toBe("done_claimed");
  // Every call is refused (not only reports), and the step says so once.
  expect((await callOverHttp(b.core.port, oldToken, "checkpoint", { text: "late" })).isError).toBe(true);
  expect(fencedSteps(b.core, id)).toHaveLength(1);
  expect(b.core.log.read({ stream: `task:${id}`, kinds: ["checkpoint"], limit: 100 }).map((e) => (e.body as { text: string }).text)).toEqual(["Read the API module"]);

  // The task's own session reports as ever.
  const own = await callOverHttp(b.core.port, newToken, "report_to_main", { state: "done", summary: "Added the export field; tests pass." });
  expect(own.isError).toBeFalsy();
  await until(() => reports(b.core, id).length === before + 1, "the new session's report");
  expect(b.core.tasks.get(id)?.attention).toBe("done_claimed");

  // A restart counts the moves again from the Log: the old token is still refused, and said once more at most.
  await b.stop();
  b = boot(t.dir, port);
  await Bun.sleep(30);
  const after = reports(b.core, id).length;
  expect((await callOverHttp(b.core.port, oldToken, "report_to_main", { state: "failed", summary: "late" })).isError).toBe(true);
  expect(reports(b.core, id)).toHaveLength(after);
  expect(fencedSteps(b.core, id).length).toBeLessThanOrEqual(2);
});

test("switching back (D282) resumes that agent's own session under a new generation: the earlier process of it is still refused", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const port = new Port();
  const b = boot(t.dir, port);
  stops.push(() => b.stop());
  const card = await b.runner.openTask({ persona: "default", title: "Fix the typo", brief: "Fix the typo in README.", harness: "claude-code", language: "en" });
  await b.runner.whenStarted(card.taskId);
  const first = tokenOf(port.specs[0]!);
  port.away = true;
  expect((await b.runner.switchBody(card.taskId, "codex")).ok).toBe(true);
  expect((await b.runner.switchBody(card.taskId, "claude-code")).ok).toBe(true);
  port.away = false;
  const back = port.specs.at(-1)!;
  expect(back.resumeSessionId).toBe("claude-code-session-1");
  expect(tokenOf(back)).not.toBe(first);
  expect((await callOverHttp(b.core.port, first, "checkpoint", { text: "late" })).isError).toBe(true);
  expect((await callOverHttp(b.core.port, tokenOf(back), "checkpoint", { text: "back on it" })).isError).toBeFalsy();
});
