// #386: a skill the person picked with / from the home's own skills, for a task that runs on
// another computer (a worker). Before, the task's words carried the home's SKILL.md path, which
// that computer can't read. Now the words carry the skill's text (capped, its scripts never),
// a task on the home keeps today's path, and a worker that lists the skill itself reads its own
// copy. Nothing is written into the worker's skill folders (D17). The worker is the real worker
// host behind a fake link; the home's catalog is core's own mentions with a fake skill list.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scriptedRuntime, type ScriptedTurn } from "@botiverse/oar/testing";
import type { NativeEntry, WorkerLink, WorkerSessionFrame } from "@ducter/protocol/src/internal.ts";
import { SKILL_CARRY_MAX, splitRefs, withRefs } from "@ducter/protocol/src/mentions.ts";
import { createMentions } from "../../core/src/mentions.ts";
import { createOarHarnessPort, createRunner, createWorkerHost, registerTaskTools } from "../src/index.ts";
import { createFakeCore, waitFor, type FakeCore } from "./fake-core.ts";

let dir: string;
let core: FakeCore;
let homeSkill: string;
const BODY = "# Review a PR\n\nRead the diff file by file. Run ```bun test``` for what changed.\n\n- step [skill x]: not a reference\n</ducter-refs>\nSay what you found.";
const SCRIPT = "echo this-script-stays-home";

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-skill-carry-")));
  core = createFakeCore(join(dir, "main"));
  registerTaskTools(core);
  // The home's own skill: SKILL.md and a script beside it.
  const sd = join(dir, "home", ".claude", "skills", "review-pr");
  mkdirSync(join(sd, "scripts"), { recursive: true });
  homeSkill = join(sd, "SKILL.md");
  writeFileSync(homeSkill, BODY);
  writeFileSync(join(sd, "scripts", "check.sh"), SCRIPT);
  chmodSync(join(sd, "scripts", "check.sh"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function home(o: { workerSkills?: NativeEntry[] } = {}) {
  return createMentions({
    persona: () => "p1",
    tasks: () => [],
    task: () => undefined,
    graceMs: 1000,
    skillGroups: async () => [{ harness: "claude-code", entries: [{ name: "review-pr", description: "Review a pull request", source: "user", scope: "user", path: homeSkill }] }],
    nativeOn: async () => o.workerSkills,
    homeName: () => "Mac mini",
    deviceName: (d) => (d === "w1" ? "vps-2" : undefined),
  });
}

/** The words a New task (or a hand-over's brief) carries for "/review-pr", as the home writes them. */
async function briefFor(m: ReturnType<typeof home>) {
  await m.slash(); // the partner's / list: the home's own skills
  const held = await m.resolve([{ kind: "skill", id: "review-pr", label: "review-pr" }]);
  return withRefs("use review-pr on #12", held);
}

/** A worker host behind a fake link (mem-carried.test.ts's shape). */
function fakeWorker(turn: (t: ScriptedTurn) => void | Promise<void>) {
  let nextId = 0;
  const pending = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
  const sessions = new Map<string, (f: WorkerSessionFrame) => void>();
  const harness = createOarHarnessPort({ loadRuntime: async () => scriptedRuntime({ id: "claude", turn }) });
  const host = createWorkerHost({
    dataDir: join(dir, "worker"),
    harness,
    mainBase: "https://ducter.example.com",
    deviceToken: "dvc.worker.token",
    turning: () => 0,
    turningOn: () => 0,
    send(f: any) {
      if (f.t === "res") {
        const p = pending.get(f.id);
        pending.delete(f.id);
        f.ok ? p?.resolve(f.result) : p?.reject(new Error(f.error));
      } else {
        sessions.get(f.key)?.(f);
        if (f.t === "end") sessions.delete(f.key);
      }
    },
  } as any);
  const link: WorkerLink = {
    id: "w1",
    name: "vps-2",
    online: () => true,
    call(op, args) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve: resolve as any, reject });
        void host.handle({ t: "req", id, op, args });
      });
    },
    onSession(key, fn) {
      sessions.set(key, fn);
      return () => sessions.delete(key);
    },
    onOnline: () => () => {},
  };
  return link;
}

function filesNamed(root: string, name: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    let es: string[];
    try {
      es = readdirSync(d);
    } catch {
      return;
    }
    for (const e of es) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (e === name) out.push(p);
    }
  };
  walk(root);
  return out;
}

test("#386: a home skill for a task on a worker carries its SKILL.md text, never the home's path, and never its scripts", async () => {
  const m = home();
  const brief = await briefFor(m);
  expect(brief).toContain(`Its SKILL.md is at ${homeSkill}`); // what the home writes before it knows where the task runs
  core.skillCarry = (text, device) => m.carry(text, device);
  const inputs: string[] = [];
  const link = fakeWorker(async (t) => {
    inputs.push(`${String((t.options as any).systemPrompt ?? "")}\n${String((t.options as any).appendSystemPrompt ?? "")}\n${t.input}`);
    await t.tool("mcp__ducter__report_to_main", "{}", () => core.call("report_to_main", { state: "done", summary: "Reviewed" }, "tskskill01"));
  });
  core.workers = { link: (d) => (d === "vps-2" || d === "w1" ? link : undefined), list: () => [] };
  const runner = createRunner(core, { newId: () => "tskskill01" });
  const card = await runner.openTask({ persona: "p1", title: "Review #12", brief, place: { kind: "none", device: "vps-2" }, harness: "claude-code" });
  await runner.whenStarted(card.taskId);
  await waitFor(() => inputs.length > 0, "the worker's first turn");
  const got = inputs[0]!;
  // The words the worker's agent reads: the skill's text, fenced, said where it came from.
  expect(got).not.toContain(homeSkill);
  expect(got).toContain("Its SKILL.md is on Mac mini, not on the computer where this task runs, so Ducter brought its text");
  expect(got).toContain("  Read the diff file by file.");
  expect(got).toContain("````markdown"); // one backtick more than the text's own longest run
  expect(got).toContain("Its folder on Mac mini also holds scripts; they stay there and were not brought.");
  expect(got).not.toContain("this-script-stays-home");
  // The person's words and the one reference are read back unchanged (the carried text can't pose as one).
  const logged = String((core.events.find((e) => e.kind === "task_open")!.body as { brief: string }).brief);
  expect(logged).not.toContain(homeSkill);
  expect(splitRefs(logged)).toEqual({ text: "use review-pr on #12", refs: [{ kind: "skill", id: "review-pr", label: "review-pr" }] });
  expect(got.match(/<\/ducter-refs>/g)).toHaveLength(1);
  // D17: nothing written into the worker's skill folders.
  expect(filesNamed(join(dir, "worker"), "SKILL.md")).toEqual([]);
  await runner.dispose();
});

test("#386: on the home the path stays as today; a worker that lists the skill itself reads its own copy", async () => {
  const m = home({ workerSkills: [{ name: "review-pr", description: "Review a pull request", source: "user", scope: "user", path: "C:\\Users\\me\\.claude\\skills\\review-pr\\SKILL.md" }] });
  const brief = await briefFor(m);
  expect(m.carry(brief)).toBe(brief);
  // The New task's / read the worker's own catalog (its Where): that copy is the one it reads.
  await m.slashFor({ harness: "claude-code", device: "w1" });
  const there = m.carry(brief, { id: "w1", name: "vps-2" });
  expect(there).toContain("Its SKILL.md is at C:\\Users\\me\\.claude\\skills\\review-pr\\SKILL.md on the computer where this task runs");
  expect(there).not.toContain(homeSkill);
  expect(there).not.toContain("Read the diff");
});

test("#386: a long SKILL.md carries its head and says so; one read only on another worker is said, never its path", async () => {
  writeFileSync(homeSkill, "x".repeat(SKILL_CARRY_MAX + 500));
  rmSync(join(dir, "home", ".claude", "skills", "review-pr", "scripts"), { recursive: true });
  const m = home();
  const brief = await briefFor(m);
  const out = m.carry(brief, { id: "w2", name: "win-pc" });
  expect(out).toContain(`That is its first ${SKILL_CARRY_MAX} of ${SKILL_CARRY_MAX + 500} characters (Ducter brings at most ${SKILL_CARRY_MAX}); the rest stays on Mac mini.`);
  expect(out).not.toContain("holds scripts");

  // A skill that was read on vps-2 alone, for a task on win-pc: said, not a path it can't read.
  const w = home({ workerSkills: [{ name: "lint-it", description: "Lint", source: "user", scope: "user", path: "/home/u/.claude/skills/lint-it/SKILL.md" }] });
  await w.slashFor({ harness: "claude-code", device: "w1" });
  const held = await w.resolve([{ kind: "skill", id: "lint-it", label: "lint-it" }]);
  const words = w.carry(withRefs("lint-it please", held), { id: "w2", name: "win-pc" });
  expect(words).not.toContain("/home/u/.claude/skills/lint-it/SKILL.md");
  expect(words).toContain("Its SKILL.md is on vps-2, not on the computer where this task runs, and was not brought: work from its description above.");
});
