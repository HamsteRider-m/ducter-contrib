// D-PENDING (where.md §21): a second subscription on the same computer. Each extra account of Claude
// Code or Codex is a config folder Ducter keeps; it is signed in through the agent's own login with
// that folder named, read in that folder (signed in, who, its limits), counted as its own room when
// a task is placed, and at a limit hit the task moves to the account with room and resumes in
// place. Fakes only: no real agent, never the person's ~/.claude or ~/.codex.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import { accountKey, accountOfKey, type Bodies, type DeviceHarness, type Settings } from "@ducter/protocol";
import { accountDir, accountEnv, accountSlots, newAccountSlot } from "@ducter/protocol/src/accounts.ts";
import { HARNESS_FACTS } from "@ducter/protocol/src/harness-facts.ts";
import { ACCOUNT_HOME_ENV } from "@ducter/protocol/src/harnesses.ts";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { accountRunEnv, probeAccount, probeAccounts, withAccounts } from "../src/accounts.ts";
import { allowanceOf, type AccountUsageBook, type UsageAnswer } from "../src/account-usage.ts";
import { createAgentSetup, type AgentSetupSys, type LoginProc } from "../src/agent-setup.ts";
import { blockOf, chooseBody, computersOf } from "../src/candidates.ts";
import { createDevicesView } from "../src/devices.ts";
import { FakeClock } from "../src/clock.ts";
import { createLimitWaits } from "../src/limits.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createRegistry } from "../src/registry.ts";
import { createWork } from "../src/work.ts";
import { openTask, tempDir, tick } from "./helpers.ts";

let cleanup = () => {};
afterEach(() => {
  cleanup();
  cleanup = () => {};
});

/** An id token whose payload names an email (no signature: the probe reads only the claim). */
const idToken = (email: string) => `x.${Buffer.from(JSON.stringify({ email })).toString("base64url")}.y`;

test("the registry: one variable per agent, the same the harness facts verified", () => {
  expect(ACCOUNT_HOME_ENV["claude-code"]).toBe(HARNESS_FACTS["claude-code"].account!.value.homeEnv);
  expect(ACCOUNT_HOME_ENV.codex).toBe(HARNESS_FACTS.codex.account!.value.homeEnv);
  expect(accountKey("codex", 2)).toBe("codex@2");
  expect(accountKey("codex", 1)).toBe("codex");
  expect(accountOfKey("claude-code@3")).toEqual({ harness: "claude-code", slot: 3 });
  expect(accountOfKey("claude-code")).toEqual({ harness: "claude-code" });
  expect(accountEnv("/d", "pi", 2)).toEqual({});
  expect(accountEnv("/d", "codex", undefined)).toEqual({});
});

test("a new account is the next folder, owner-only, under the data folder", () => {
  const t = tempDir();
  cleanup = t.cleanup;
  expect(accountSlots(t.dir, "claude-code")).toEqual([]);
  expect(newAccountSlot(t.dir, "claude-code")).toBe(2);
  expect(newAccountSlot(t.dir, "claude-code")).toBe(3);
  expect(accountSlots(t.dir, "claude-code")).toEqual([2, 3]);
  expect(accountSlots(t.dir, "pi")).toEqual([]);
  expect(accountDir(t.dir, "claude-code", 2)).toBe(join(t.dir, "accounts", "claude-code", "2"));
});

test("Claude Code's extra account is read in its own folder, with no key of its own around", async () => {
  const seen: Record<string, string>[] = [];
  const exec = async (_argv: string[], env: Record<string, string>) => (seen.push(env), { code: 0, out: JSON.stringify({ loggedIn: true, email: "work@example.test", orgId: "org-1", authMethod: "claude.ai" }) });
  const row = await probeAccount({ harness: "claude-code", slot: 2, dataDir: "/data", exec, env: { PATH: "/usr/bin", ANTHROPIC_API_KEY: "test-not-a-key" } });
  expect(seen[0]!.CLAUDE_CONFIG_DIR).toBe(accountDir("/data", "claude-code", 2));
  expect(seen[0]!.ANTHROPIC_API_KEY).toBeUndefined();
  expect(row).toMatchObject({ harness: "claude-code", slot: 2, installed: true, loggedIn: true, who: "work@example.test" });
  expect(row.account).toMatch(/^[0-9a-f]{12}$/);
  expect(accountRunEnv("codex", "/x", { PATH: "/p", OPENAI_API_KEY: "test-not-a-key" })).toEqual({ PATH: "/p", CODEX_HOME: "/x" });
});

test("Codex's extra account is read from its folder's own sign-in file: who from its id token, nothing kept", async () => {
  const files: Record<string, string> = { [join(accountDir("/data", "codex", 2), "auth.json")]: JSON.stringify({ tokens: { account_id: "acc-2", access_token: "t", id_token: idToken("home@example.test") } }) };
  const row = await probeAccount({ harness: "codex", slot: 2, dataDir: "/data", exec: async () => ({ code: 1, out: "" }), read: (p) => files[p] });
  expect(row).toMatchObject({ harness: "codex", slot: 2, loggedIn: true, who: "home@example.test" });
  expect(JSON.stringify(row)).not.toContain("acc-2");
  const empty = await probeAccount({ harness: "codex", slot: 3, dataDir: "/data", exec: async () => ({ code: 1, out: "" }), read: () => undefined });
  expect(empty).toMatchObject({ slot: 3, loggedIn: false });
});

test("each agent's extra accounts follow its own row; an agent not installed shows none", async () => {
  const rows: DeviceHarness[] = [
    { harness: "claude-code", installed: true, loggedIn: true, canBePartner: true },
    { harness: "codex", installed: false, loggedIn: false, canBePartner: false },
    { harness: "pi", installed: true, loggedIn: true, canBePartner: true },
  ];
  const list = (p: string) => (p.endsWith(join("accounts", "claude-code")) ? ["2", "junk"] : p.endsWith(join("accounts", "codex")) ? ["2"] : []);
  const extra = await probeAccounts({ dataDir: "/data", rows, list, exec: async () => ({ code: 0, out: '{"loggedIn":true,"email":"b@example.test"}' }) });
  expect(extra.map((r) => [r.harness, r.slot])).toEqual([["claude-code", 2]]);
  expect(withAccounts(rows, extra as DeviceHarness[]).map((r) => accountKey(r.harness, r.slot))).toEqual(["claude-code", "claude-code@2", "codex", "pi"]);
});

test("signing another account in: the agent's own login, that folder named, no key in its environment", () => {
  const t = tempDir();
  cleanup = t.cleanup;
  const spawned: { argv: string[]; env: Record<string, string> }[] = [];
  let end!: (c: number) => void;
  const proc: LoginProc = { onOutput: () => {}, write: () => {}, kill: () => end(-1), exited: new Promise((r) => (end = r)) };
  const sys: AgentSetupSys = {
    platform: "darwin",
    arch: "arm64",
    download: async () => new Uint8Array(),
    run: async () => ({ code: 0, out: "" }),
    spawn: (argv, env) => (spawned.push({ argv, env }), proc),
    which: (c) => `/usr/local/bin/${c}`,
    env: () => ({ PATH: "/usr/bin", HOME: "/Users/w", ANTHROPIC_API_KEY: "test-not-a-key" }),
  };
  const s = createAgentSetup({ dataDir: t.dir, sys, probe: async () => {}, changed: () => {}, setTimer: () => 0, clearTimer: () => {} });
  s.login("claude-code@2");
  expect(spawned[0]!.argv).toEqual(["/usr/local/bin/claude", "auth", "login"]);
  expect(spawned[0]!.env.CLAUDE_CONFIG_DIR).toBe(accountDir(t.dir, "claude-code", 2));
  expect(spawned[0]!.env.ANTHROPIC_API_KEY).toBeUndefined();
  // The sign-in card is that account's row's own (keyed by its account), not the agent's.
  expect(s.state("claude-code@2").login?.state).toBe("starting");
  expect(s.state("claude-code").login).toBeUndefined();
  const rows = s.decorate([
    { harness: "claude-code", installed: true, loggedIn: true },
    { harness: "claude-code", installed: true, loggedIn: false, slot: 2 } as { harness: string; installed: boolean; loggedIn: boolean },
  ]);
  expect(rows[0]!.login).toBeUndefined();
  expect(rows[1]!.login?.state).toBe("starting");
  s.login("pi@2");
  expect(s.state("pi@2").login?.state).toBe("failed");
  s.stop();
});

const settings = { brain: { harness: "codex" } } as Parameters<typeof blockOf>[1];
const claude = (o: Partial<DeviceHarness>): DeviceHarness => ({ harness: "claude-code", installed: true, loggedIn: true, canBePartner: !o.slot, billing: "plan", ...o });

test("the partner's pick counts each account as its own room: the one with the most limit left", () => {
  const roomy = chooseBody({ work: { title: "重构 WAL 模块" }, harnesses: [claude({ allowance: { left: 0.05 }, who: "me@example.test" }), claude({ slot: 2, allowance: { left: 0.7 }, who: "work@example.test" })], settings, rules: [] });
  expect(roomy).toMatchObject({ harness: "claude-code", account: 2 });
  const own = chooseBody({ work: { title: "重构 WAL 模块" }, harnesses: [claude({ allowance: { left: 0.9 } }), claude({ slot: 2, allowance: { left: 0.2 } })], settings, rules: [] });
  expect(own).toMatchObject({ harness: "claude-code" });
  expect((own as { account?: number }).account).toBeUndefined();
  // The person named the agent ("用 Claude Code"): still the account with room.
  const pinned = chooseBody({ work: { title: "x" }, harnesses: [claude({ allowance: { left: 0.05 } }), claude({ slot: 2, allowance: { left: 0.6 } })], settings, rules: [], pinned: { harness: "claude-code" } });
  expect(pinned).toMatchObject({ harness: "claude-code", account: 2 });
});

test("Use it for tasks is each account's own; the partner's reserve is only its own account's", () => {
  const off = { ...settings, taskAccounts: { "claude-code@2": { enabled: false } } } as unknown as Parameters<typeof blockOf>[1];
  expect(blockOf(claude({ slot: 2 }), off)).toBe("off");
  expect(blockOf(claude({}), off)).toBeUndefined();
  const thinks = { brain: { harness: "claude-code" } } as Parameters<typeof blockOf>[1];
  expect(blockOf(claude({ allowance: { left: 0.05 } }), thinks)).toBe("reserve");
  expect(blockOf(claude({ slot: 2, allowance: { left: 0.05 } }), thinks)).toBeUndefined();
});

test("an account's limit on its row: room against its fullest window, never estimated", () => {
  expect(allowanceOf(undefined)).toBeUndefined();
  expect(allowanceOf({ harness: "codex", windows: [], at: "" })).toBeUndefined();
  const a = allowanceOf({ harness: "codex", windows: [{ label: "5h", used: 0.3 }, { label: "week", used: 0.8, resetsAt: "2026-12-07T00:00:00Z" }], at: "" });
  expect(a!.left).toBeCloseTo(0.2);
  expect(a!.resetsAt).toBe("2026-12-07T00:00:00Z");
  expect(allowanceOf({ harness: "codex", limited: true, windows: [{ label: "5h", used: 0.5 }], at: "" })?.left).toBe(0);
});

// ---------- the limit hand-off, in place ----------

const START = Date.parse("2026-12-04T13:40:00Z");

function limitRig(o: { usage?: Record<string, UsageAnswer>; home?: { harness: string; slot?: number; who?: string; loggedIn: boolean; billing?: "plan" | "usage" }[]; place?: Bodies["task_open"]["place"]; off?: string[] } = {}) {
  const t = tempDir();
  const clock = new FakeClock(START);
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const mcp = createMcpHub({ secret: "s" });
  const moved: { taskId: string; slot?: number; who?: string }[] = [];
  const runner = {
    async send() {
      return { delivered: "prompted" as const };
    },
    async switchAccount(taskId: string, slot: number | undefined, who?: string) {
      moved.push({ taskId, ...(slot ? { slot } : {}), ...(who ? { who } : {}) });
      tasks.setState(taskId, "working", "hot");
      return { ok: true };
    },
  } as unknown as Runner;
  const work = createWork({ log, tasks, mcp, runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10 });
  const usage: AccountUsageBook = { get: async (h) => o.usage?.[h] ?? { why: "unsupported" }, seen: () => {}, peek: (h) => o.usage?.[h] };
  const taskAccounts = Object.fromEntries((o.off ?? []).map((k) => [k, { enabled: false }]));
  const switched: string[] = [];
  const loadout = { candidates: async () => [], switchTask: async (_id: string, h: string) => (switched.push(h), { ok: true }) };
  const limits = createLimitWaits({ log, tasks, waiters: work.waiters, loadout, settings: { get: () => ({ taskAccounts }) as unknown as Settings }, usage, runner: () => runner, clock, homeAgents: () => o.home });
  cleanup = () => {
    limits.stop();
    work.stop();
    log.close();
    t.cleanup();
  };
  const open = (id: string) => {
    if (o.place) log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title: "整理笔记", project: "", place: o.place, harness: "claude-code", brief: "b" } });
    else openTask(log, id, "跑完 WAL 基准测试");
    tasks.setState(id, "working", "hot");
  };
  const hit = (taskId: string, account?: number) =>
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", from: "runner", text: "usage limit", raw: { limit: { harness: "claude-code", failure: "quota", source: "none", ...(account ? { account } : {}) } } } });
  const flush = async () => {
    for (let i = 0; i < 30; i++) await tick();
  };
  const waits = () => log.read({ kinds: ["waiter"], limit: 1000 }).filter((e) => (e.body as Bodies["waiter"]).limit);
  const routed = (id: string) => log.read({ stream: `task:${id}`, kinds: ["task_event"] }).map((e) => ((e.body as Bodies["task_event"]).raw as { limitRouted?: Record<string, unknown> } | undefined)?.limitRouted).filter(Boolean);
  return { open, hit, flush, moved, waits, routed, switched };
}

const TWO = [
  { harness: "claude-code", loggedIn: true, who: "me@example.test" },
  { harness: "claude-code", slot: 2, loggedIn: true, who: "work@example.test" },
];

test("at a limit hit the task moves to the other account with room and resumes in place: no wait, nothing to choose", async () => {
  const r = limitRig({ home: TWO, usage: { "claude-code@2": { usage: { harness: "claude-code", windows: [{ label: "5h", used: 0.2 }], at: "" } } } });
  r.open("t1");
  r.hit("t1");
  await r.flush();
  expect(r.moved).toEqual([{ taskId: "t1", slot: 2, who: "work@example.test" }]);
  expect(r.waits()).toHaveLength(0);
  expect(r.routed("t1")).toEqual([{ harness: "claude-code", from: "local", to: "local", account: 2 }]);
  expect(r.switched).toEqual([]);
});

test("a folder task moves accounts too: nothing leaves the computer", async () => {
  const r = limitRig({ home: TWO, place: { kind: "folder", path: "/Users/w/notes" } as Bodies["task_open"]["place"] });
  r.open("t1");
  r.hit("t1");
  await r.flush();
  expect(r.moved).toEqual([{ taskId: "t1", slot: 2, who: "work@example.test" }]);
});

test("a hit on the extra account goes back to the person's own sign-in when it has room", async () => {
  const r = limitRig({ home: TWO, usage: { "claude-code": { usage: { harness: "claude-code", windows: [{ label: "week", used: 0.4 }], at: "" } } } });
  r.open("t1");
  r.hit("t1", 2);
  await r.flush();
  expect(r.moved).toEqual([{ taskId: "t1", who: "me@example.test" }]);
  expect(r.routed("t1")).toEqual([{ harness: "claude-code", from: "local", to: "local", fromAccount: 2 }]);
});

test("the other account used up too (as last read), switched off for tasks, or paid per use: the task waits for its reset as before", async () => {
  for (const o of [
    { usage: { "claude-code@2": { usage: { harness: "claude-code", limited: true, windows: [{ label: "5h", used: 1 }], at: "" } } } },
    { off: ["claude-code@2"] },
    { home: [TWO[0]!, { ...TWO[1]!, billing: "usage" as const }] },
    { home: [TWO[0]!] },
  ]) {
    const r = limitRig({ home: TWO, ...o });
    r.open("t1");
    r.hit("t1");
    await r.flush();
    expect(r.moved).toEqual([]);
    expect(r.waits()).toHaveLength(1);
    cleanup();
    cleanup = () => {};
  }
});

test("a limit on the extra account waits as that account's: its wait says which", async () => {
  const r = limitRig({ home: [TWO[1]!] });
  r.open("t1");
  r.hit("t1", 2);
  await r.flush();
  expect(r.moved).toEqual([]);
  expect((r.waits()[0]!.body as Bodies["waiter"]).limit).toMatchObject({ harness: "claude-code", account: 2 });
});

test("the home's card: one row per agent as before, its other accounts beside it with their limits", async () => {
  const t = tempDir();
  cleanup = t.cleanup;
  const rows = [
    { harness: "claude-code", installed: true, loggedIn: true, who: "me@example.test" },
    { harness: "claude-code", installed: true, loggedIn: true, slot: 2, who: "work@example.test" },
  ];
  const book: Record<string, number> = { "claude-code": 0.9, "claude-code@2": 0.25 };
  const v = createDevicesView({
    dataDir: t.dir,
    auth: { list: () => [], createCode: () => ({ code: "x", expiresAt: 0 }), rename: () => ({ error: "unknown_device" }) } as never,
    workers: { online: () => [], away: () => new Map(), onChange: () => () => {}, renamed() {} } as never,
    probes: { cua: async () => ({ missing: "no" }), native: async () => undefined, harnesses: async () => rows as never, kind: async () => "laptop" as const },
    platform: "darwin",
    env: {},
    allowance: (key) => (key in book ? { left: 1 - book[key]! } : undefined),
  });
  const home = (await v.frame()).devices[0]!;
  expect(home.harnesses.map((h) => [h.harness, h.slot, h.who])).toEqual([["claude-code", undefined, "me@example.test"]]);
  expect(home.accounts?.map((h) => [h.harness, h.slot, h.who, h.canBePartner])).toEqual([["claude-code", 2, "work@example.test", false]]);
  expect(home.harnesses[0]!.allowance?.left).toBeCloseTo(0.1);
  expect(home.accounts![0]!.allowance?.left).toBeCloseTo(0.75);
  // The ranking sees both, each its own room.
  expect(computersOf([home])[0]!.harnesses.map((h) => h.slot ?? 1)).toEqual([1, 2]);
  v.stop();
});
