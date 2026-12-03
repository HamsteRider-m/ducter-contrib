// A demo core for D-PENDING, 交给 Ducter / Hand it to Ducter (synthetic, obviously fake content):
//   DEMO_STAGE=ask: the card, not yet answered.
//   DEMO_STAGE=card: the person asks to carry on the Claude Code conversation still open in their
//     terminal; Ducter's one card offers 等你在那边退出就接上, and once tapped Tasks shows the wait.
//   DEMO_STAGE=taken: it closed there; one line says it goes on, its task's chip under it.
//   DEMO_STAGE=past: Past tasks with that conversation still open (its process is this demo's own).
//   DUCTER_PORT=7931 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh DEMO_STAGE=card bun apps/web/demo-hand-to-ducter.ts
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalAgents } from "../../packages/core/src/local-agents/index.ts";
import { writeSession } from "../../packages/core/test/fixtures-agents.ts";
import { DEMO_HOME, startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const stage = (process.env.DEMO_STAGE ?? "card") as "ask" | "card" | "taken" | "past";
const z = (a: string, b: string) => (zh ? a : b);
const ID = "7c1b2e44-0b5e-4c2e-9a77-2f3d1c0e9a11";

// A scratch home: the lead conversation (still open: its process is this demo's) and one older one.
const home = mkdtempSync(join(tmpdir(), "ducter-demo-hand-"));
// The scratch home is the demo's home folder, so its folders read as ~/… as the person's would.
process.env.HOME = home;
const folder = join(home, "dev", "ducter");
mkdirSync(folder, { recursive: true });
mkdirSync(join(home, "src", "hawdb"), { recursive: true });
const now = Date.now();
writeSession(home, { agent: "claude-code", id: ID, cwd: folder, branch: "main", model: "claude-opus-5", title: z("Ducter 主线：交给 Ducter", "Ducter lead: Hand it to Ducter"), turns: [[z("接着做交给 Ducter 这个功能，先把设计写下来", "Carry on the Hand it to Ducter feature; write the design down first"), z("设计写好了，core 和 worker 的部分在做。", "The design is written; the core and worker parts are under way.")]], startedAt: new Date(now - 3 * 86_400_000), updatedAt: new Date(now - 4 * 60_000) });
writeSession(home, { agent: "claude-code", id: "942ecde2-b387-45c2-bbc6-75da83748a7f", cwd: join(home, "src", "hawdb"), branch: "fix/raft-snapshot", model: "claude-opus-5", title: z("Raft 快照的竞争", "Raft snapshot race"), turns: [[z("TestRaftSnapshot 为什么偶尔失败？", "Why is TestRaftSnapshot flaky?"), z("快照计时器和 leader 退位在抢跑。", "The snapshot timer races the leader step-down.")]], startedAt: new Date(now - 27 * 3600_000), updatedAt: new Date(now - 25 * 3600_000) });
mkdirSync(join(home, ".claude", "sessions"), { recursive: true });
writeFileSync(join(home, ".claude", "sessions", `${process.pid}.json`), JSON.stringify({ pid: process.pid, sessionId: ID, cwd: folder }));

const core = startCore({ ooSource: noOo, persona: { id: "default", name: "Ducter", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1", localAgents: createLocalAgents({ home, env: {} }), outsideHome: home });
// The carry-on opens its task as the runner logs one (no agent runs in the demo).
const stub = stubRunner(core);
core.setRunner({
  ...stub,
  async openTask(input: Parameters<typeof stub.openTask>[0]) {
    const taskId = "t_lead";
    core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: input.project ?? "", place: input.place ?? { kind: "none" }, harness: input.harness ?? "claude-code", brief: input.brief, origin: "you", ...(input.adopt ? { outside: { agent: input.adopt.agent, sessionId: input.adopt.sessionId, startedAt: input.adopt.startedAt, handed: true as const } } : {}) } });
    core.tasks.setState(taskId, "working", "hot");
    return core.tasks.get(taskId)!;
  },
} as typeof stub);
core.setPartner({ onTrigger() {} });
const log = core.log;
const tilde = `~${folder.slice(home.length)}`;

if (stage !== "past") {
  const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: z("把我 MacBook 终端里那个 Ducter 主线的 Claude Code 对话接过来，接着做", "Take over the Ducter lead conversation in Claude Code in my MacBook's terminal and carry it on") } });
  const d = core.handovers.offer({ agent: "claude-code", id: ID, computer: DEMO_HOME, folder: tilde, persona: "default", lang: zh ? "zh" : "en" });
  // The person tapped Go: it waits for the conversation to close there.
  if (stage !== "ask") log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: d, option: "go", by: "user" } });
  void u;
  await Bun.sleep(50);
  if (stage === "taken") {
    // Closed there (this demo's process lives on, so it moves to another conversation, as /clear does);
    // the home carries it on by the real path, with a stub runner.
    writeFileSync(join(home, ".claude", "sessions", `${process.pid}.json`), JSON.stringify({ pid: process.pid, sessionId: "another-conversation-0001", cwd: folder }));
    await core.handovers.lookNow();
  }
}
console.log(`demo-hand-to-ducter ready on :${process.env.DUCTER_PORT ?? "?"} (${stage}, ${zh ? "zh" : "en"})`);
