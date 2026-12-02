// D-PENDING: a task that started from untrusted content carries the mark, and its push asks.
// Its step card is the person's own (no default, no Always do this, no standing go answers it, never
// by voice), says why, and on their own Go Ducter pushes the branch itself; a task from the
// person's own words behaves as before; the mark survives a restart and a switch of agent.
// Fakes only (a stub runner, no model, no git).
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, Runner, TaskCard } from "@ducter/protocol";
import { untrustedLine } from "@ducter/protocol";
import { talkFloor } from "@ducter/protocol/src/talk.ts";
import { startCore } from "../src/core.ts";
import { plainAsk } from "../src/decisions.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
};

function boot(dir?: string) {
  const t = dir ? undefined : tempDir();
  const dataDir = dir ?? join(t!.dir, "data");
  const core = startCore({ dataDir, port: 0, push: false, batchMs: 5 });
  const stop = () => core.stop();
  stops.push(stop);
  if (t) stops.unshift(t.cleanup);
  core.settings.set({ language: "zh" });
  core.setPartner({ onTrigger: () => {} });
  const told: { taskId: string; text: string }[] = [];
  const pushed: string[] = [];
  const prs: string[] = [];
  core.setRunner({
    harness: { start: async () => Promise.reject(new Error("no model")), available: async () => [] },
    openTask: async (): Promise<TaskCard> => Promise.reject(new Error("no")),
    send: async (taskId: string, text: string) => (told.push({ taskId, text }), { delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
    pushBranch: async (taskId: string) => (pushed.push(taskId), { ok: true, message: "Pushed ducter/fix to GitHub.", ref: "ducter/fix" }),
    openPr: async (taskId: string) => (prs.push(taskId), { ok: true, message: "Opened a draft PR for ducter/fix.", ref: "https://github.com/nowledge-co/mem/pull/7" }),
  } as unknown as Runner);
  return { core, told, pushed, prs, dataDir, stop };
}

const MARK = { from: ["web" as const, "account" as const] };

function task(core: ReturnType<typeof startCore>, taskId: string, untrusted?: typeof MARK) {
  core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: "按邮件修复登录页", project: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem", branch: "ducter/fix" }, harness: "codex", brief: "修复邮件里说的问题", ...(untrusted ? { untrusted } : {}) } });
  core.tasks.setState(taskId, "working", "hot");
}

function ask(core: ReturnType<typeof startCore>, taskId: string, step: "branch_push" | "pr_open" | "ci_rerun") {
  core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state: "needs_input", summary: "修好了，测试通过。", evidence: [], questions: [{ id: "q", text: "把 ducter/fix 推到 GitHub？", blocking: true, default: "推送", reversible: true, step }] } });
  return core.log.read({ stream: "channel", kinds: ["decision"], limit: 200 }).map((e) => e.body as Bodies["decision"]).at(-1)!;
}

test("an untrusted-sourced task's push asks: the person's own Go only, the why on the card, and Ducter pushes", async () => {
  const { core, told, pushed } = boot();
  task(core, "t1", MARK);
  expect(core.tasks.get("t1")?.untrusted).toEqual(MARK);
  const d = ask(core, "t1", "branch_push");
  expect(d.untrusted).toEqual({ ...MARK, step: "branch_push" });
  // The floor: no default, no countdown, no Always do this, no answer for the person, never by voice.
  expect(d.defaultOption).toBe("hold");
  expect(d.defaultAt).toBeUndefined();
  expect(d.always).toBeUndefined();
  expect(plainAsk(d)).toBe(false);
  expect(talkFloor(d)).toBe("untrusted");
  expect(untrustedLine(d.untrusted!, "zh")).toBe("这事是从一个网页和一封邮件或文档来的，内容不是你写的，所以推送之前先问你一声。");
  expect(untrustedLine(d.untrusted!, "en")).toBe("This one came from a web page you didn't write and an email or document you didn't write, so it asks before anything goes out.");

  core.decisions.decide(d.decisionId, "go");
  await until(() => told.length === 2);
  expect(pushed).toEqual(["t1"]);
  expect(told[0]!.text).toContain("Ducter is pushing your branch now");
  expect(told[1]!.text).toContain("Pushed ducter/fix to GitHub.");
});

test("pr_open: Go opens a draft PR through Ducter; Hold pushes nothing", async () => {
  const { core, told, pushed, prs } = boot();
  task(core, "t1", MARK);
  const held = ask(core, "t1", "branch_push");
  core.decisions.decide(held.decisionId, "hold");
  await new Promise((r) => setTimeout(r, 50));
  expect(pushed).toEqual([]);
  const d = ask(core, "t1", "pr_open");
  core.decisions.decide(d.decisionId, "go");
  await until(() => prs.length === 1 && told.some((x) => x.text.includes("pull/7")));
  expect(pushed).toEqual([]);
  const job = core.log.read({ stream: "channel", kinds: ["job_status"], limit: 50 }).map((e) => e.body as Bodies["job_status"]).find((b) => b.taskId === "t1" && b.act === "open_pr");
  expect(job?.ref).toBe("https://github.com/nowledge-co/mem/pull/7");
});

test("a standing go doesn't waive it: the person's kept go for pushes covers their own tasks, never a marked one", async () => {
  const { core, pushed } = boot();
  core.standing.tap("branch_push", ["nowledge-co"], new Date().toISOString(), "以后这类直接做");
  // A task from the person's own words: as before, their kept go answers it.
  task(core, "mine");
  const own = ask(core, "mine", "branch_push");
  expect(own.untrusted).toBeUndefined();
  await until(() => !core.decisions.isPending(own.decisionId));
  expect(core.decisions.resolution(own.decisionId)).toMatchObject({ option: "go", by: "said", action: "branch_push" });
  // A marked task: it waits for the person.
  task(core, "t1", MARK);
  const d = ask(core, "t1", "branch_push");
  await new Promise((r) => setTimeout(r, 80));
  expect(core.decisions.isPending(d.decisionId)).toBe(true);
  expect(core.answerFor?.(d.decisionId, "branch_push").ok).toBe(false);
  expect(core.always!.tap(d.decisionId).ok).toBe(false);
  expect(pushed).toEqual([]);
});

test("a person-sourced task's step card is as before: Always do this offered, Go forwarded, Ducter pushes nothing", async () => {
  const { core, told, pushed } = boot();
  task(core, "mine");
  const d = ask(core, "mine", "branch_push");
  expect(d.untrusted).toBeUndefined();
  expect(d.always).toEqual({ action: "branch_push", where: ["nowledge-co"] });
  expect(d.defaultAt).toBeDefined();
  core.decisions.decide(d.decisionId, "go");
  await until(() => told.length === 1);
  expect(told[0]!.text).toContain("Go: 推送");
  expect(pushed).toEqual([]);
});

test("the mark survives a switch of agent (a later task_open without it) and a restart", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const dir = join(t.dir, "data");
  const a = boot(dir);
  task(a.core, "t1", MARK);
  // A switch rewrites task_open with another harness; even one that forgot the mark keeps it.
  a.core.log.append({ stream: "task:t1", origin: "system", kind: "task_open", body: { taskId: "t1", title: "按邮件修复登录页", project: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem", branch: "ducter/fix" }, harness: "claude-code", brief: "修复邮件里说的问题" } });
  expect(a.core.tasks.get("t1")?.harness).toBe("claude-code");
  expect(a.core.tasks.get("t1")?.untrusted).toEqual(MARK);
  await a.stop();
  stops.splice(stops.indexOf(a.stop), 1);
  const b = boot(dir);
  expect(b.core.tasks.get("t1")?.untrusted).toEqual(MARK);
  const d = ask(b.core, "t1", "branch_push");
  expect(d.untrusted?.step).toBe("branch_push");
});
