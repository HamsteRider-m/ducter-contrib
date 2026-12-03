// D-PENDING: `ducter take`, run by a Claude Code conversation on itself. Which conversation and which
// process come from where it runs (CLAUDE_CODE_SESSION_ID and CLAUDE_PID, else up the parent
// processes to Claude Code's own sessions/<pid>.json); the hand-over is kept on this computer only
// while a Ducter here takes tasks. Synthetic sessions in a scratch home; no real Claude Code.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalAgents } from "@ducter/core/src/local-agents/index.ts";
import { readHandovers } from "@ducter/core/src/handovers.ts";
import { writeSession } from "@ducter/core/test/fixtures-agents.ts";
import { parseArgs } from "../src/args.ts";
import { translator } from "../src/i18n.ts";
import { cmdTake, findSession } from "../src/take-cmd.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const ID = "7c1b2e44-0b5e-4c2e-9a77-2f3d1c0e9a11";
function scratch() {
  const dir = mkdtempSync(join(tmpdir(), "ducter-take-"));
  dirs.push(dir);
  const home = join(dir, "home");
  const folder = join(home, "dev", "ducter");
  mkdirSync(folder, { recursive: true });
  writeSession(home, { agent: "claude-code", id: ID, cwd: folder, turns: [["Lead the hand-over feature", "On it."]], startedAt: new Date(Date.now() - 3600_000), updatedAt: new Date() });
  mkdirSync(join(home, ".claude", "sessions"), { recursive: true });
  writeFileSync(join(home, ".claude", "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId: ID, cwd: folder }));
  const reader = createLocalAgents({ home, env: {}, alive: (p) => p === 4242 });
  const data = join(dir, "data");
  writeFileSync(join(dir, "note.md"), "Doing: the hand-over.\nNext: the worker watch.\n");
  return { dir, home, folder, reader, data };
}

test("the flags parse", () => {
  const r = parseArgs(["take", "--note", "handover.md", "--ongoing", "every 30 min: CI", "--json"]);
  expect(r).toMatchObject({ ok: true, args: { command: "take", note: "handover.md", ongoing: "every 30 min: CI", json: true } });
  expect(parseArgs(["take", "--cancel"])).toMatchObject({ ok: true, args: { command: "take", cancel: true } });
});

test("which conversation: Claude Code's own env, else up the parent processes to its record", () => {
  const s = scratch();
  const base = { reader: s.reader, parentOf: () => undefined, pid: 100 };
  expect(findSession({ ...base, env: { CLAUDE_CODE_SESSION_ID: ID, CLAUDE_PID: "4242" } })).toEqual({ agent: "claude-code", id: ID, pid: 4242 });
  // A shell whose parents lead to the Claude Code process (an older one with no env).
  const parents: Record<number, number> = { 100: 90, 90: 4242 };
  expect(findSession({ ...base, env: {}, parentOf: (p) => parents[p] })).toEqual({ agent: "claude-code", id: ID, pid: 4242 });
  expect(findSession({ ...base, env: {} })).toBeUndefined();
});

test("handed over: kept here with its note and pid; again updates it; --cancel forgets it", async () => {
  const s = scratch();
  const lines: string[] = [];
  const run = (o: object = {}) => cmdTake({ t: translator("en"), dataDir: s.data, json: false, env: { CLAUDE_CODE_SESSION_ID: ID, CLAUDE_PID: "4242", HOME: s.home }, reader: s.reader, ducterHere: async () => true, parentOf: () => undefined, pid: 100, cwd: s.dir, out: (l) => lines.push(l), ...o });
  expect(await run({ note: "note.md", ongoing: "Every 30 min: CI on the open PRs" })).toBe(0);
  expect(readHandovers(s.data)).toEqual([expect.objectContaining({ agent: "claude-code", sessionId: ID, pid: 4242, cwd: s.folder, note: "Doing: the hand-over.\nNext: the worker watch.", ongoing: "Every 30 min: CI on the open PRs", by: "terminal" })]);
  expect(lines[0]).toStartWith("Handed to Ducter. When you close this conversation here (/exit), Ducter carries it on as a task in ~/dev/ducter, starting from your note.");
  expect(await run()).toBe(0);
  expect(lines[1]).toStartWith("Already handed to Ducter");
  expect(readHandovers(s.data)).toHaveLength(1);
  expect(await run({ cancel: true })).toBe(0);
  expect(lines[2]).toBe("Not waiting any more: this conversation stays yours.");
  expect(readHandovers(s.data)).toEqual([]);
});

test("nothing here takes tasks, or not inside a conversation: says so and keeps nothing", async () => {
  const s = scratch();
  const lines: string[] = [];
  const base = { t: translator("zh"), dataDir: s.data, json: false, reader: s.reader, parentOf: () => undefined, pid: 100, cwd: s.dir, out: (l: string) => lines.push(l) };
  expect(await cmdTake({ ...base, env: { CLAUDE_CODE_SESSION_ID: ID }, ducterHere: async () => false })).toBe(1);
  expect(lines[0]).toStartWith("这台电脑上的 Ducter 不做任务");
  expect(await cmdTake({ ...base, env: {}, ducterHere: async () => true })).toBe(1);
  expect(lines[1]).toStartWith("请在要交出去的那段 Claude Code 对话里运行它");
  expect(readHandovers(s.data)).toEqual([]);
});
