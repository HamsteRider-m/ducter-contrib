// D-PENDING: a task opened after the partner read the person's mail asks before its branch goes out.
// DEMO_STAGE=before: the same ask from a task the person's own words opened (as before: Always do this).
// DEMO_STAGE=after: the marked task's card: one line says why, no default, no Always do this.
// No model, no network.
//
//	DUCTER_PORT=7962 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STAGE=after bun apps/web/demo-untrusted.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const marked = process.env.DEMO_STAGE !== "before";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: w("小鸭", "Duckie"), identity: "" }, partners: false, bridgeLink: { run: async () => undefined, env: {} } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const question = w("登录页的修复改好了，测试都过了。把 ducter/fix-login-redirect 推到 GitHub？", "The login page fix is done and the tests pass. Push ducter/fix-login-redirect to GitHub?");

const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("看看 Lina 那封邮件说的登录跳转问题，修一下", "Look at Lina's email about the login redirect and fix it") } });
log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: w("修复登录后的跳转", "Fix the redirect after sign-in"), project: "", brief: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem", branch: "ducter/fix-login-redirect" }, harness: "claude-code", ...(marked ? { untrusted: { from: ["account"] } } : {}) } });
core.tasks.setState("t1", "working", "hot");
log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "needs_input", summary: question, questions: [{ id: "q", text: question, blocking: true, default: w("推送", "Push"), reversible: true, step: "branch_push" }], evidence: [] } });
const d = log.read({ stream: "channel", kinds: ["decision"], limit: 10 }).map((e) => e.body as { decisionId: string }).at(-1)!;
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: question, decisionId: d.decisionId, replyTo: u.seq } });
core.tasks.setState("t1", "needs_you", "parked");
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (marked: ${marked}, data: ${core.dataDir})`);
