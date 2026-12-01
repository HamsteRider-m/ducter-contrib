// A demo core for D-PENDING (#361, a task default per partner): the author's partners on a Mac
// with Claude Code, Codex and Antigravity signed in. Ducter (the default) thinks with Claude Code;
// 小玛 (GTM growth hacker) thinks with Claude Code Opus and its tasks go to Antigravity; 多比 and 小新
// follow the defaults. Two of 小玛's tasks: a launch tweet on Antigravity (its default), and the
// Monday growth report's run, which Antigravity can't take (it works only when asked, D594).
// Real core and real web client; the runner is a stub.
//   DUCTER_PORT=7861 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-partner-tasks.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { DeviceHarness } from "@ducter/protocol";
import type { ListedModel } from "@ducter/protocol/src/internal.ts";
import { createModelCatalog } from "../../packages/core/src/models.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
if (!process.env.DUCTER_DATA_DIR) throw new Error("set DUCTER_DATA_DIR to a scratch folder");

const harnesses: DeviceHarness[] = [
  { harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan", allowance: { left: 0.81, resetsAt: new Date(Date.now() + 4 * 3600_000).toISOString() } },
  { harness: "codex", installed: true, loggedIn: true, canBePartner: true, billing: "plan", allowance: { left: 0.64, resetsAt: new Date(Date.now() + 2 * 86400_000).toISOString() } },
  { harness: "antigravity", installed: true, loggedIn: true, canBePartner: false, billing: "plan" },
];
const claude: ListedModel[] = [
  { id: "opus", label: "Opus", efforts: ["low", "medium", "high", "max"] },
  { id: "sonnet", label: "Sonnet", efforts: ["low", "medium", "high"] },
];
const codex: ListedModel[] = [
  { id: "gpt-6.2-sol", label: "GPT-6.2-Sol", efforts: ["low", "medium", "high"], defaultEffort: "low", default: true },
  { id: "gpt-6.2-astra", label: "GPT-6.2-Astra", efforts: ["low", "medium", "high"], defaultEffort: "low" },
];

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  partners: true,
  models: createModelCatalog({ read: async (_d, h) => (h === "codex" ? codex : h === "claude-code" ? claude : undefined) }),
  hostname: "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), native: async () => undefined, harnesses: async () => harnesses, kind: async () => "laptop" },
  update: { homeName: "MacBook", autoEveryMs: 0 } as never,
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.setPartnerFactory(() => ({ onTrigger() {} }));
core.settings.set({ language: zh ? "zh" : "en", brain: { harness: "claude-code", model: "opus" } });
core.partners.set("default", { about: zh ? "工作、代码和发布" : "work, code and releases" });

const add = (name: string, about: string) => {
  const r = core.partners.add({ name, about });
  if (!r.ok) throw new Error(r.error);
  return r.partner.id;
};
add(zh ? "多比" : "Dobby", zh ? "读书和跑步" : "reading and running");
add(zh ? "小新" : "Shin", zh ? "账单、报销和保险" : "bills, expenses and insurance");
const maName = zh ? "小玛" : "Ma";
const ma = add(maName, zh ? "GTM growth hacker，增长、投放和发布节奏" : "GTM growth hacker: growth, ads and launch rhythm");
core.partners.set(ma, { brain: { harness: "claude-code", model: "opus" }, taskAgent: "antigravity" });

// 小玛's two tasks, as the pick makes them.
const task = (id: string, title: string, harness: string, why: object) => {
  core.log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", persona: ma, body: { taskId: id, title, project: "", place: { kind: "none" }, harness, brief: title } });
  core.log.append({ stream: `task:${id}`, origin: "system", kind: "body_selected", persona: ma, body: { taskId: id, harness, why } });
  core.tasks.setState(id, "working", "hot");
};
task("t_tweet", zh ? "写 Ducter 0.2 上线的推文草稿" : "Draft the Ducter 0.2 launch tweet", "antigravity", { kind: "rule", ruleId: "partner_tasks", text: maName });
task("t_weekly", zh ? "每周一 9:00 的增长周报" : "Monday 9:00 growth report", "claude-code", { kind: "unavailable", from: "antigravity", blocked: "direct_only", ruleId: "partner_tasks", text: maName });
console.log(`demo-partner-tasks on ${core.url} · ${zh ? "zh" : "en"}`);
