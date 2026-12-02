// A demo core for the D-PENDING shots (.shots/slash-fix): one Claude Code task open, and a runner
// whose catalog read takes as long as a real cold start with many plugins (DEMO_SLOW_MS, default
// 6 s; measured 9-20 s alone, over 20 s beside other reads). The / list stands at once with what
// is known (the task's actions, /model and /effort, the person's Claude Code skills from the home's
// list) and fills in when the read lands. The seeded work is the shot's language (DEMO_LANG).
//   DUCTER_PORT=7981 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh bun apps/web/demo-slash-fix.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { startCore } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { DeviceHarness, Place } from "@ducter/protocol";
import type { NativeEntry, Runner } from "@ducter/protocol/src/internal.ts";

const dataDir = process.env.DUCTER_DATA_DIR;
if (!dataDir) throw new Error("set DUCTER_DATA_DIR to a scratch folder");
const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const SLOW = Number(process.env.DEMO_SLOW_MS ?? 6000);
const root = join(dataDir, "ducter", "projects", "ducter");
mkdirSync(root, { recursive: true });

const harnesses: DeviceHarness[] = [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan", version: "2.1.340", how: "installer", models: [{ id: "opus", label: "Opus" }] }];

// The person's own skills as Claude Code lists them (user and plugin scope), and its catalog in
// the task's folder: built-ins, the skills as commands, a terminal picker (never offered).
const SKILLS: NativeEntry[] = [
  { name: "kill-ai-slop", description: "Find and remove AI slop from a web project", scope: "user" },
  { name: "impeccable", description: "Design, critique, polish and harden a frontend interface", scope: "user" },
  { name: "humanizer-zh", description: "编辑中文文章里的空话和模板化表达", scope: "user" },
  { name: "nowledge-mem:search-memory", description: "Search Nowledge memories and threads for prior decisions", scope: "managed" },
  { name: "ducter-ui", description: "Load before changing anything a person sees in Ducter", scope: "project" },
];
const CATALOG: NativeEntry[] = [
  { name: "compact", description: "Clear conversation history but keep a summary in context", source: "builtin" },
  { name: "review", description: "Review a pull request", source: "builtin" },
  { name: "context", description: "Visualize current context usage", source: "builtin" },
  { name: "config", description: "Open config panel", source: "builtin" },
  { name: "security-review", description: "Complete a security review of the pending changes on the current branch", source: "builtin" },
  ...SKILLS.map((s) => ({ name: s.name, description: s.scope === "project" ? `${s.description} (project)` : s.description })),
  { name: "simplify", description: "Review the changed code for reuse, simplification and efficiency", source: "builtin" },
  { name: "code-review", description: "Review the current diff for correctness bugs", source: "builtin" },
];

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), harnesses: async () => harnesses, kind: async () => "laptop" },
});
core.setPartner({ onTrigger() {} });
const log = core.log;
const runner = {
  harness: { start: async () => ({}) as never, available: async () => [] },
  async inventory(_h: string, kind: string) {
    return kind === "skills" ? SKILLS : undefined;
  },
  async native(_taskId: string) {
    await Bun.sleep(SLOW);
    return { harness: "claude-code", commands: CATALOG };
  },
  send: async () => ({ delivered: "prompted" as const }),
  interrupt: async () => {},
  drop: async () => {},
};
core.setRunner(runner as unknown as Runner);

const place: Place = { kind: "repo", device: "local", repoPath: root, branch: "ducter/slash-fix", baseBranch: "main" };
log.append({ stream: "task:t_cc", origin: "system", kind: "task_open", body: { taskId: "t_cc", title: w("让任务里的 / 马上出来，技能一个不少", "Make / in a task instant, with every skill"), project: "ducter", place, harness: "claude-code", brief: "b", origin: "you" } });
core.tasks.setState("t_cc", "working", "warm");
log.append({ stream: "task:t_cc", origin: "task", kind: "task_event", body: { taskId: "t_cc", role: "assistant", text: w("量过了：冷启动读一次 Claude Code 的命令要 9 到 20 秒，和别的读一起跑就超过 20 秒。", "Measured: one cold read of Claude Code's commands takes 9 to 20 seconds, and over 20 beside other reads.") } });
console.log(`demo-slash-fix on ${core.url} · ${zh ? "zh" : "en"}`);
