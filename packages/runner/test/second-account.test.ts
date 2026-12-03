// D-PENDING (where.md §21): a second subscription on the same computer. A session on an extra
// account is started with that account's own config folder (CLAUDE_CONFIG_DIR / CODEX_HOME, from
// the one registry, harnesses.ts ACCOUNT_HOME_ENV) and none of the agent's keys; the account's
// limits are read in that folder; and a move to another account carries the session file into its
// folder and resumes the same session there. Fake harnesses and scratch folders only: no real
// agent, never the person's ~/.claude or ~/.codex.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ACCOUNT_HOME_ENV, HARNESS_KEYS, type Bodies } from "@ducter/protocol";
import { accountDir } from "@ducter/protocol/src/accounts.ts";
import type { HarnessEvent, HarnessPort, HarnessSession, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { adaptSpec } from "../src/oar.ts";
import { carrySession, sessionFiles } from "../src/account-carry.ts";
import { createRunner, registerTaskTools } from "../src/index.ts";
import { ON_ANOTHER_ACCOUNT } from "../src/brief.ts";
import { createFakeCore, type FakeCore } from "./fake-core.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-second-account-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const spec = (o: Partial<SessionSpec>): SessionSpec => ({ harness: "claude-code", cwd: dir, mcp: [], permissionMode: "bypass", ...o });

describe("a session on an extra account gets that account's folder, from one place", () => {
  test("Claude Code: CLAUDE_CONFIG_DIR is the account's folder, and no key of Claude Code's rides along", () => {
    const data = join(dir, "data");
    const a = adaptSpec(spec({ account: 2 }), { dataDir: data, env: {}, inherited: { PATH: "/usr/bin", ANTHROPIC_API_KEY: "test-not-a-key", CLAUDE_CODE_OAUTH_TOKEN: "test-not-a-token" } });
    const env = a.options.env as Record<string, string | null>;
    expect(ACCOUNT_HOME_ENV["claude-code"]).toBe("CLAUDE_CONFIG_DIR");
    expect(env.CLAUDE_CONFIG_DIR).toBe(accountDir(data, "claude-code", 2));
    expect(env.CLAUDE_CONFIG_DIR).toBe(join(data, "accounts", "claude-code", "2"));
    for (const k of HARNESS_KEYS["claude-code"]) expect(env[k] ?? null).toBeNull();
  });

  test("the person's own sign-in is left alone: no folder named, their key as before", () => {
    const a = adaptSpec(spec({}), { dataDir: join(dir, "data"), env: {}, inherited: { PATH: "/usr/bin", ANTHROPIC_API_KEY: "test-not-a-key" } });
    const env = a.options.env as Record<string, string | null>;
    expect(env.CLAUDE_CONFIG_DIR).toBeUndefined();
    expect(env.ANTHROPIC_API_KEY).toBeUndefined(); // unchanged from what it inherited: not repeated in the overlay
  });

  test("Codex: CODEX_HOME is the account's folder, and its clean setup reads that folder's config", () => {
    const data = join(dir, "data");
    const home = accountDir(data, "codex", 3);
    mkdirSync(home, { recursive: true });
    writeFileSync(join(home, "config.toml"), '[mcp_servers.only_here]\ncommand = "x"\n');
    const a = adaptSpec(spec({ harness: "codex", account: 3, isolateUserConfig: true }), { dataDir: data, env: {}, inherited: { PATH: "/usr/bin", OPENAI_API_KEY: "test-not-a-key" } });
    const env = a.options.env as Record<string, string | null>;
    expect(env.CODEX_HOME).toBe(home);
    expect(env.OPENAI_API_KEY ?? null).toBeNull();
    // The account's own config.toml is the one the clean setup turned off by name.
    expect((a.options.launchArgs ?? []).join(" ")).toContain("only_here");
  });
});

describe("carrying a session into another account's folder", () => {
  test("Claude Code: the session file and its subagents' folder, at the same place under projects", () => {
    const from = join(dir, "own"), to = join(dir, "acct2");
    const proj = join(from, "projects", "-Users-x-dev-ducter");
    mkdirSync(join(proj, "sess-1", "subagents"), { recursive: true });
    writeFileSync(join(proj, "sess-1.jsonl"), '{"type":"user","sessionId":"sess-1"}\n');
    writeFileSync(join(proj, "sess-1", "subagents", "agent-a.jsonl"), "{}\n");
    writeFileSync(join(proj, "other.jsonl"), "{}\n");
    expect(sessionFiles("claude-code", from, "sess-1")).toEqual([join("projects", "-Users-x-dev-ducter", "sess-1.jsonl"), join("projects", "-Users-x-dev-ducter", "sess-1")]);
    expect(carrySession({ harness: "claude-code", sessionId: "sess-1", from, to }).carried).toHaveLength(2);
    expect(readFileSync(join(to, "projects", "-Users-x-dev-ducter", "sess-1.jsonl"), "utf8")).toContain("sess-1");
    expect(existsSync(join(to, "projects", "-Users-x-dev-ducter", "sess-1", "subagents", "agent-a.jsonl"))).toBe(true);
    expect(existsSync(join(to, "projects", "-Users-x-dev-ducter", "other.jsonl"))).toBe(false);
    // Copied, never moved: the folder it left keeps its own.
    expect(existsSync(join(proj, "sess-1.jsonl"))).toBe(true);
  });

  test("Codex: the rollout file at the same day, and its name in session_index", () => {
    const from = join(dir, "own"), to = join(dir, "acct2");
    const day = join(from, "sessions", "2026", "12", "03");
    mkdirSync(day, { recursive: true });
    writeFileSync(join(day, "rollout-2026-12-03T10-00-00-019a-thread.jsonl"), '{"type":"session_meta"}\n');
    writeFileSync(join(from, "session_index.jsonl"), '{"id":"019a-thread","thread_name":"fix ci"}\n{"id":"other"}\n');
    expect(carrySession({ harness: "codex", sessionId: "019a-thread", from, to }).carried).toEqual([join("sessions", "2026", "12", "03", "rollout-2026-12-03T10-00-00-019a-thread.jsonl")]);
    expect(existsSync(join(to, "sessions", "2026", "12", "03", "rollout-2026-12-03T10-00-00-019a-thread.jsonl"))).toBe(true);
    expect(readFileSync(join(to, "session_index.jsonl"), "utf8")).toBe('{"id":"019a-thread","thread_name":"fix ci"}\n');
  });

  test("nothing found: nothing carried (the move starts from the brief and the saved progress)", () => {
    expect(carrySession({ harness: "claude-code", sessionId: "nope", from: join(dir, "a"), to: join(dir, "b") }).carried).toEqual([]);
    expect(sessionFiles("claude-code", dir, "../escape")).toEqual([]);
  });
});

class FakeSession implements HarnessSession {
  sent: string[] = [];
  closed = false;
  private done = false;
  private wake?: () => void;
  constructor(readonly id: string) {}
  busy() {
    return false;
  }
  async send(text: string) {
    this.sent.push(text);
  }
  async interrupt() {}
  async close() {
    this.closed = true;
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

class FakePort implements HarnessPort {
  sessions: FakeSession[] = [];
  specs: SessionSpec[] = [];
  async start(s: SessionSpec) {
    this.specs.push(s);
    const x = new FakeSession(s.resumeSessionId ?? "sess-1");
    this.sessions.push(x);
    return x;
  }
  async available() {
    return [];
  }
}

describe("the runner moves a task to another account and resumes it in place", () => {
  let core: FakeCore;
  beforeEach(() => {
    core = createFakeCore(join(dir, "data"));
    registerTaskTools(core);
  });

  test("the session file goes into the account's folder, the same session resumes there, the line says who", async () => {
    const own = join(dir, "own-claude");
    const fake = new FakePort();
    const carried: { from: string; to: string; sessionId: string }[] = [];
    const runner = createRunner(core, {
      harness: fake,
      newId: () => "tsk00001",
      accountHome: (_h, n) => (n ? accountDir(join(dir, "data"), "claude-code", n) : own),
      carry: (o) => (carried.push({ from: o.from, to: o.to, sessionId: o.sessionId }), { carried: ["projects/x/sess-1.jsonl"] }),
    });
    const card = await runner.openTask({ persona: "p1", title: "Fix CI", brief: "b", harness: "claude-code", model: "opus" });
    await runner.whenStarted(card.taskId);
    expect(fake.specs[0]!.account).toBeUndefined();
    core.tasks.setState(card.taskId, "working", "hot");

    expect(await runner.switchAccount!(card.taskId, 2, "work@example.test")).toEqual({ ok: true });
    expect(carried).toEqual([{ from: own, to: accountDir(join(dir, "data"), "claude-code", 2), sessionId: "sess-1" }]);
    expect(fake.sessions[0]!.closed).toBe(true);
    // The same session, the same model, on account 2's folder; told why it carries on.
    expect(fake.specs[1]).toMatchObject({ harness: "claude-code", model: "opus", account: 2, resumeSessionId: "sess-1" });
    expect(fake.sessions[1]!.sent[0]).toContain(ON_ANOTHER_ACCOUNT);
    const moved = core.log.read({ stream: `task:${card.taskId}`, kinds: ["task_event"] }).map((e) => (e.body as Bodies["task_event"]).raw as { accountMoved?: unknown } | undefined).find((r) => r?.accountMoved);
    expect(moved?.accountMoved).toEqual({ harness: "claude-code", to: 2, who: "work@example.test", carried: true });

    // And back to the person's own sign-in later: carried from account 2's folder this time.
    expect(await runner.switchAccount!(card.taskId, undefined)).toEqual({ ok: true });
    expect(carried.at(-1)).toEqual({ from: accountDir(join(dir, "data"), "claude-code", 2), to: own, sessionId: "sess-1" });
    expect(fake.specs.at(-1)!.account).toBeUndefined();
    await runner.dispose();
  });

  test("after a home restart the task still runs on the account it moved to", async () => {
    const fake = new FakePort();
    const runner = createRunner(core, { harness: fake, newId: () => "tsk00004", accountHome: (_h, n) => join(dir, `acct-${n ?? 1}`), carry: () => ({ carried: ["projects/x/sess-1.jsonl"] }) });
    const card = await runner.openTask({ persona: "p1", title: "Long refactor", brief: "b", harness: "claude-code" });
    await runner.whenStarted(card.taskId);
    await core.call("report_to_main", { state: "done", summary: "half way", evidence: [] }, card.taskId);
    await runner.switchAccount!(card.taskId, 2, "work@example.test");
    await runner.dispose();
    const again = new FakePort();
    const back = createRunner(core, { harness: again, newId: () => "unused" });
    await back.send(card.taskId, "carry on", undefined, "user");
    expect(again.specs[0]).toMatchObject({ harness: "claude-code", account: 2, resumeSessionId: "sess-1" });
    await back.dispose();
  });

  test("an agent with one account per computer is refused in one line", async () => {
    const fake = new FakePort();
    const runner = createRunner(core, { harness: fake, newId: () => "tsk00002" });
    const card = await runner.openTask({ persona: "p1", title: "Read the logs", brief: "b", harness: "pi" });
    await runner.whenStarted(card.taskId);
    const r = await runner.switchAccount!(card.taskId, 2);
    expect(r.ok).toBe(false);
    expect(r.message).toContain("one account per computer");
    await runner.dispose();
  });

  test("nothing carried: a fresh session starts on that account", async () => {
    const fake = new FakePort();
    const runner = createRunner(core, { harness: fake, newId: () => "tsk00003", accountHome: () => join(dir, "x"), carry: () => ({ carried: [] }) });
    const card = await runner.openTask({ persona: "p1", title: "Bench", brief: "b", harness: "claude-code" });
    await runner.whenStarted(card.taskId);
    core.tasks.setState(card.taskId, "working", "hot");
    await runner.switchAccount!(card.taskId, 2);
    // Nothing carried: a fresh session on that account (from the brief and the saved progress).
    expect(fake.specs.at(-1)!.resumeSessionId).toBeUndefined();
    expect(fake.specs.at(-1)!.account).toBe(2);
    await runner.dispose();
  });
});
