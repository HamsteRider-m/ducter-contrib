// D-PENDING: a subagent's own conversation, read from the record its harness keeps. The fixtures are
// fakes written in the records' real shapes (Claude Code 2.1.335's sidechain beside its session, a
// Codex child thread's rollout); never anyone's real ~/.claude or ~/.codex.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, Place } from "@ducter/protocol";
import { blocksOf, turnsOf } from "@ducter/protocol/src/transcript.ts";
import type { AgentRead } from "@ducter/protocol/src/subagent.ts";
import { agentOpenable } from "@ducter/protocol/src/subagent.ts";
import { agentFile, claudeEvents, readAgent, type AgentRoots } from "../src/subagent.ts";
import { wbHost } from "../src/workbench.ts";

const FIX = join(import.meta.dir, "fixtures", "subagent");
const SID = "5b1e0c3a-9d2f-4e7a-8c61-2f0d9a4b7e13";
const JOB = "a3f9c2e17b04d58e1";
const THREAD = "019a7c2e-4b1d-7f3a-9c2e-5d8b1a0f3e72";
const SIDE = join(FIX, "claude", "projects", "-Users-weyl-dev-mem", SID, "subagents", `agent-${JOB}.jsonl`);
const roots: AgentRoots = { claude: join(FIX, "claude", "projects"), codex: join(FIX, "codex", "sessions") };

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-subagent-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("Claude Code: the sidechain beside its session is found by the agent id, only under the task's own sessions", () => {
  expect(agentFile(roots, [{ harness: "claude-code", id: SID }], JOB)?.path).toBe(SIDE);
  // Another session's, or a path for an id: nothing.
  expect(agentFile(roots, [{ harness: "claude-code", id: "11111111-2222-3333-4444-555555555555" }], JOB)).toBeUndefined();
  expect(agentFile(roots, [{ harness: "claude-code", id: SID }], "../../x")).toBeUndefined();
  expect(agentFile(roots, [{ harness: "claude-code", id: "../.." }], JOB)).toBeUndefined();
});

test("Claude Code: its prompt, words, every step with its result, thinking's heading, and the result, in order", () => {
  const r = readAgent(roots, [{ harness: "claude-code", id: SID }], JOB, { running: false });
  expect(r.op).toBe("agent");
  const evs = r.events!;
  const kinds = evs.map((e) => (e.body.role === "tool" ? `tool:${e.body.tool!.name}${e.body.tool!.ok === false ? "!" : ""}` : e.body.thinking ? "think" : `${e.body.role}${e.body.from ? `:${e.body.from}` : ""}`));
  expect(kinds).toEqual(["user:agent", "assistant", "tool:Read", "tool:Read", "tool:Grep", "assistant", "tool:Bash", "tool:Bash", "tool:Bash!", "think", "tool:Edit", "tool:Bash", "assistant"]);
  expect(evs[0]!.body.text).toStartWith("Re-judge the 1,986 LoCoMo answers");
  // A step carries its input and its output; the failure is said as one.
  const bash = evs[6]!.body.tool!;
  expect((bash.input as { command: string }).command).toContain("--rubric strict");
  expect(bash.output).toContain("1,986/1,986 judged");
  expect(evs[8]!.body.tool!.output).toContain("KeyError: 'category'");
  expect(evs[9]!.body.thinking).toEqual(["Finding where the category is dropped"]);
  expect(evs.at(-1)!.body.text).toContain("single_hop +2.1");
  // Its own record's times, seq from 1.
  expect(evs.map((e) => e.seq)).toEqual(evs.map((_, i) => i + 1));
  expect(evs[0]!.ts).toBe("2026-12-03T09:12:04.120Z");
});

test("the same transcript the task's own uses: the prompt opens a turn by the agent, its steps fold, the result last", () => {
  const evs = readAgent(roots, [{ harness: "claude-code", id: SID }], JOB, { running: false }).events!;
  const turns = turnsOf(blocksOf("claude-code", evs, false));
  expect(turns).toHaveLength(1);
  expect(turns[0]!.prompt).toMatchObject({ k: "brief", by: "agent" });
  const ks = turns[0]!.body.map((b) => b.k);
  expect(ks).toEqual(["voice", "steps", "voice", "steps", "voice"]);
  const steps = turns[0]!.body.filter((b) => b.k === "steps") as Extract<ReturnType<typeof blocksOf>[number], { k: "steps" }>[];
  const rows = steps.flatMap((s) => s.lines.flatMap((l) => (l.k === "row" ? [l.row] : l.rows)));
  expect(rows.some((r) => r.outcome === "error" && r.step?.kind === "ran")).toBe(true);
  expect(rows.some((r) => r.step?.kind === "edited" && r.added === 1)).toBe(true);
  expect(rows.some((r) => r.thought === "Finding where the category is dropped")).toBe(true);
});

test("live: a call under way waits for its result; an unchanged record answers with nothing; a new line is heard", () => {
  const cfg = join(dir, "projects", "-Users-weyl-dev-mem", SID, "subagents");
  mkdirSync(cfg, { recursive: true });
  const all = readFileSync(SIDE, "utf8").trim().split("\n");
  // Up to the strict pass's call, before its result.
  const upTo = all.findIndex((l) => l.includes("--rubric strict")) + 1;
  writeFileSync(join(cfg, `agent-${JOB}.jsonl`), all.slice(0, upTo).join("\n") + "\n");
  const r2: AgentRoots = { claude: join(dir, "projects"), codex: join(dir, "none") };
  const a = readAgent(r2, [{ harness: "claude-code", id: SID }], JOB, { running: true });
  expect(a.events!.filter((e) => e.body.role === "tool").map((e) => e.body.tool!.name)).toEqual(["Read", "Read", "Grep"]);
  expect(readAgent(r2, [{ harness: "claude-code", id: SID }], JOB, { size: a.size, running: true })).toEqual({ op: "agent", job: JOB, size: a.size, same: true });
  // A half-written last line is not read until it is whole.
  appendFileSync(join(cfg, `agent-${JOB}.jsonl`), all[upTo]!.slice(0, 40));
  const b = readAgent(r2, [{ harness: "claude-code", id: SID }], JOB, { size: a.size, running: true });
  expect(b.events!.length).toBe(a.events!.length);
  appendFileSync(join(cfg, `agent-${JOB}.jsonl`), all[upTo]!.slice(40) + "\n");
  const c = readAgent(r2, [{ harness: "claude-code", id: SID }], JOB, { size: b.size, running: true });
  expect(c.events!.at(-1)!.body.tool?.output).toContain("1,986/1,986 judged");
  // Ended with a call never answered (stopped): it is said, without a result.
  const d = claudeEvents(all.slice(0, upTo).map((l) => JSON.parse(l)), JOB, false);
  expect(d.at(-1)!.body.tool).toMatchObject({ name: "Bash" });
  expect(d.at(-1)!.body.tool!.output).toBeUndefined();
});

test("a workflow's agent one folder down is found too", () => {
  const nested = join(dir, "projects", "-x", SID, "subagents", "wf_7c1d");
  mkdirSync(nested, { recursive: true });
  cpSync(SIDE, join(nested, `agent-${JOB}.jsonl`));
  expect(agentFile({ claude: join(dir, "projects"), codex: dir }, [{ harness: "claude-code", id: SID }], JOB)?.path).toBe(join(nested, `agent-${JOB}.jsonl`));
});

test("Codex: the child thread's own rollout, its prompt, commands with their output, its answer; its setup never shown", () => {
  const r = readAgent(roots, [{ harness: "codex", id: "019a7c2e-0000-7000-8000-000000000001" }], THREAD, { running: false });
  const evs = r.events!;
  expect(evs.map((e) => (e.body.role === "tool" ? `tool:${e.body.tool!.name}` : e.body.thinking ? "think" : e.body.role))).toEqual(["user", "think", "tool:exec_command", "tool:exec_command", "assistant"]);
  expect(turnsOf(blocksOf("codex", evs, false))[0]!.prompt).toMatchObject({ k: "brief", by: "agent" });
  expect(evs[0]!.body.from).toBe("agent");
  expect(evs[0]!.body.text).toStartWith("Check that every session id");
  expect(evs[3]!.body.tool!.ok).toBe(true);
  expect(evs[3]!.body.tool!.output).toContain("272/272 session ids resolve");
  expect(JSON.stringify(evs)).not.toContain("environment_context");
});

test("only a subagent of an agent that keeps its record opens", () => {
  expect(agentOpenable("claude-code", { kind: "agent", id: JOB })).toBe(true);
  expect(agentOpenable("codex", { kind: "agent", id: THREAD })).toBe(true);
  expect(agentOpenable("claude-code", { kind: "shell", id: "b1" })).toBe(false);
  expect(agentOpenable("pi", { kind: "agent", id: "x1" })).toBe(false);
  expect(agentOpenable("claude-code", { kind: "agent", id: "at:2026-12-03T09:00:00Z" })).toBe(false);
});

test("the workbench host answers the op from the computer's own records, and says missing for none", async () => {
  const host = wbHost({ dataDir: join(dir, "data"), folders: { changes: async () => undefined, undo: async () => ({ ok: false, message: "" }) }, agentRoots: roots });
  const place = { kind: "none", device: "local" } as Place;
  const a = (await host.op({ taskId: "t1", cwd: dir, place, req: { op: "agent", job: JOB, running: false }, sessions: [{ harness: "claude-code", id: SID }] })) as AgentRead;
  expect(a.events!.length).toBe(13);
  await expect(host.op({ taskId: "t1", cwd: dir, place, req: { op: "agent", job: "a0000000000000000" }, sessions: [{ harness: "claude-code", id: SID }] })).rejects.toMatchObject({ code: "missing" });
});

test("through the runner: a Claude Code task's subagent, under the session the runner started", async () => {
  const { scriptedRuntime } = await import("@botiverse/oar/testing");
  const { createOarHarnessPort, createRunner } = await import("../src/index.ts");
  const { createFakeCore, waitFor } = await import("./fake-core.ts");
  const core = createFakeCore(join(dir, "data"));
  const port = createOarHarnessPort({ loadRuntime: async () => scriptedRuntime({ id: "claude", turn: () => {} }) });
  const runner = createRunner(core, { harness: port, newId: () => "tsksub01" });
  const was = process.env.CLAUDE_CONFIG_DIR;
  try {
    const card = await runner.openTask({ persona: "p1", title: "Run the LoCoMo eval", brief: "b", place: { kind: "none", device: "mac" } as Place, harness: "claude-code" });
    await runner.whenStarted(card.taskId);
    await waitFor(() => core.events.some((e) => e.kind === "task_event" && typeof ((e.body as Bodies["task_event"]).raw as { sessionId?: string } | undefined)?.sessionId === "string"), "session started");
    const sid = core.events.map((e) => ((e.body as Bodies["task_event"]).raw as { sessionId?: string } | undefined)?.sessionId).find((x) => typeof x === "string")!;
    // This computer's Claude Code keeps the session's subagent beside it.
    const cfg = join(dir, "cc");
    cpSync(join(FIX, "claude", "projects", "-Users-weyl-dev-mem", SID), join(cfg, "projects", "-tmp-x", sid), { recursive: true });
    process.env.CLAUDE_CONFIG_DIR = cfg;
    const a = (await runner.workbench!(card.taskId, { op: "agent", job: JOB, running: false })) as AgentRead;
    expect(a.events![0]!.body).toMatchObject({ role: "user", from: "agent" });
    expect(a.events!.length).toBe(13);
    // Nothing of it goes into the Log.
    expect(core.events.some((e) => JSON.stringify(e.body).includes("Re-judge the 1,986"))).toBe(false);
  } finally {
    if (was === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = was;
    await runner.dispose();
  }
});
