// D712: the author's moment on the web — a task asks whether to post three hand-over comments, the
// person answers 好 (Go), and the count must drop at the answer while the task keeps working on it.
// DEMO_ASK_STAGE=before: the question is open (等你 + the pre-Go status, one needs-you).
// DEMO_ASK_STAGE=after: the answer is given (在做 at once, no needs-you, no pre-Go line).
// DEMO_ASK_STAGE=report: the task posted them and reported (the one card carries the new line).
// No model, no network.
//
//	DUCTER_PORT=7961 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_ASK_STAGE=after bun apps/web/demo-answered-ask.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const stage = process.env.DEMO_ASK_STAGE === "report" ? "report" : process.env.DEMO_ASK_STAGE === "after" ? "after" : "before";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: w("小鸭", "Duckie"), identity: "" }, partners: false, bridgeLink: { run: async () => undefined, env: {} } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const question = w(
  "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？",
  "Post the three hand-over comments on nowledge-co/mem #11590, #11591 and #11593?",
);
const stale = w("接手留言还没确认发出。", "The hand-over comments are not confirmed sent yet.");
const fresh = w("三条接手留言都已发出，都留好了。", "All three hand-over comments are posted.");

const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("接手 100gle 的三个 PR，留言发到 #11590、#11591、#11593。", "Take over 100gle's three PRs and comment on #11590, #11591 and #11593.") } });
log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: w("接手 100gle 的三个 PR", "Take over 100gle's three PRs"), brief: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem" }, harness: "claude-code" } });
core.tasks.setState("t1", "working", "hot");
log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "needs_input", summary: stale, questions: [{ id: "q", text: question, blocking: true, default: w("好，发", "Post them"), reversible: true }], evidence: [] } });
const d = log.read({ stream: "channel", kinds: ["decision"], limit: 10 }).map((e) => e.body as { decisionId: string }).at(-1)!;
// The partner relays the task's question in its own words (D129): the card hangs under this line.
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: question, decisionId: d.decisionId, replyTo: u.seq } });
core.tasks.setState("t1", "needs_you", "parked");

if (stage !== "before") {
  // The person taps Go: the real path (decision_resolved), then the runner wakes the task with it.
  core.decisions.decide(d.decisionId, "go");
  core.tasks.setState("t1", "working", "provisioning");
  core.tasks.setState("t1", "working", "hot");
  if (stage === "report") log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "progress", summary: fresh, questions: [], evidence: [] } });
}
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (stage: ${stage}, data: ${core.dataDir})`);
