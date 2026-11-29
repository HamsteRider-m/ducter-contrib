// A demo core for the #295 shots (.shots/slash295): a home that runs Antigravity alone, one
// Antigravity task open, and the runner answering the / lists from "what this computer really
// has" — the task's own catalog (native), a New task's chosen Where + Who (nativeOn), and the
// person's skills (inventory): Antigravity's skills as references, never dressed up as commands.
// The seeded work is the shot's own language (DEMO_LANG): zh shots zh, en shots en.
//   DUCTER_PORT=7989 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh bun apps/web/demo-slash295.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startCore } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { BranchChanges, DeviceHarness, Place } from "@ducter/protocol";
import type { NativeEntry, Runner } from "@ducter/protocol/src/internal.ts";

const dataDir = process.env.DUCTER_DATA_DIR;
if (!dataDir) throw new Error("set DUCTER_DATA_DIR to a scratch folder");
const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);

// One real repo, so a New task can choose a Where (its folder is the / list's cwd).
const root = join(dataDir, "ducter", "projects", "ducter");
mkdirSync(root, { recursive: true });
const git = (...args: string[]) => {
  const r = Bun.spawnSync(["git", ...args], { cwd: root, env: { ...process.env, GIT_AUTHOR_NAME: "demo", GIT_AUTHOR_EMAIL: "d@x", GIT_COMMITTER_NAME: "demo", GIT_COMMITTER_EMAIL: "d@x" } });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
};
git("init", "-q", "-b", "main");
writeFileSync(join(root, "README.md"), "# ducter\n");
git("add", ".");
git("commit", "-q", "-m", "init");
git("branch", "ducter/release-notes");

const harnesses: DeviceHarness[] = [
  { harness: "antigravity", installed: true, loggedIn: true, canBePartner: false, billing: "plan", version: "1.5.13", how: "installer", models: [{ id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" }, { id: "gemini-3.8-pro", label: "Gemini 3.8 Pro" }] },
];

// Antigravity's own skills as OAR lists them under the person's sign-in: their names, descriptions
// and SKILL.md paths on this computer. There is no verified way to run one by name (harness-facts
// antigravity nativeCommands), so the / lists offer them as skill references (D703, #295).
const AGY_SKILLS: NativeEntry[] = [
  { name: "kill-ai-slop", description: w("去掉页面上机器味太重的字和样式", "Find and remove AI slop — the generic, machine-default visual and copy tics"), source: "user", scope: "user", path: join(root, ".claude/skills/kill-ai-slop/SKILL.md") },
  { name: "ducter-ui", description: w("按 Ducter 的观感检查和修改界面", "Design, build and review Ducter's surfaces: reading list, checklist, review protocol"), source: "plugin", scope: "managed", path: join(dataDir, ".claude/skills/ducter-ui/SKILL.md") },
];

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), harnesses: async () => harnesses, kind: async () => "laptop" },
});
core.setPartner({ onTrigger() {} });
const log = core.log;

const stats: Record<string, BranchChanges> = {};
let n = 0;
const runner = {
  harness: { start: async () => ({}) as never, available: async () => [] },
  async inventory(_harness: string, kind: string, _cwd: string): Promise<NativeEntry[] | undefined> {
    return kind === "skills" ? AGY_SKILLS : undefined;
  },
  /** A task on this computer: its agent's own catalog in its folder. */
  async native(_taskId: string) {
    return { harness: "antigravity", skills: AGY_SKILLS };
  },
  /** A New task's chosen Where + Who: this computer's own catalog in that folder. */
  async nativeOn(_harness: string, kind: string, _device: string, _cwd: string) {
    return kind === "skills" ? AGY_SKILLS : undefined;
  },
  async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<import("@ducter/protocol").TaskCard> {
    const taskId = `t_you${++n}`;
    const place = input.place?.kind === "repo" ? { ...input.place, branch: `ducter/${taskId}`, baseBranch: input.place.baseBranch ?? "main" } : (input.place ?? { kind: "none" as const });
    log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: input.project ?? "", place, harness: input.harness ?? "antigravity", ...(input.model ? { model: input.model } : {}), brief: input.brief, ...(input.origin ? { origin: input.origin } : {}) } });
    core.tasks.setState(taskId, "working", "hot");
    return core.tasks.get(taskId)!;
  },
  send: async () => ({ delivered: "prompted" as const }),
  interrupt: async () => {},
  drop: async () => {},
  branchChanges: async (id: string) => stats[id],
};
core.setRunner(runner as unknown as Runner);

const repo = (name: string, branch: string): Place => ({ kind: "repo", device: "local", repoPath: join(dataDir, "ducter", "projects", name), branch, baseBranch: "main" });
const task = async (id: string, title: string, place: Place, state: "working" | "needs_you", said?: string) => {
  log.append({ stream: `task:${id}`, origin: "system", kind: "task_open", body: { taskId: id, title, project: "ducter", place, harness: "antigravity", brief: title, origin: "you" } });
  core.tasks.setState(id, state, "warm");
  if (said) log.append({ stream: `task:${id}`, origin: "task", kind: "task_event", body: { taskId: id, role: "assistant", text: said, usage: { inputTokens: 8_200, outputTokens: 400, contextTokens: 8_600, contextWindow: 1_048_576 } } });
  await Bun.sleep(30);
};
await task(
  "t_agy",
  w("整理这周 Nowledge Mem 的发布说明", "Draft this week's Nowledge Mem release notes"),
  repo("ducter", "ducter/release-notes"),
  "working",
  w("读完上周的说明和这周的合并记录，按功能分好组了；设置页的两张截图还没补。", "Read last week's notes and this week's merge log and grouped them by feature; the two settings screenshots are still missing."),
);
await task("t_wait", w("等作者看完这周的发布说明", "Waiting for the author to read this week's notes"), { kind: "none" }, "needs_you");

console.log(`demo-slash295 on ${core.url} · ${zh ? "zh" : "en"}`);