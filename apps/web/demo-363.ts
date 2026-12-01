// #363: the reporter's moment as a demo core both clients read (here on the demo home; theirs was a
// Windows worker that lost pi with its user profile). A task drafted the release notes, asked
// "Publish them?" with Publish as its reversible default, and parked; then pi is gone from that
// computer. The default's countdown says Go. The real core and the
// real runner over a fake agent that is "not installed" from then on: the card says it couldn't
// carry on and why, the step says why inline, and the partner's one line (its rethink hand-over,
// spoken here as the scripted line it would say) tells the person.
//   DUCTER_PORT=7363 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=en bun apps/web/demo-363.ts
//   then open /app (the conversation) or /app#task=g3630001 (the task)
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HarnessEvent, HarnessPort, HarnessSession } from "@ducter/protocol/src/internal.ts";
import { createRunner } from "../../packages/runner/src/index.ts";
import { DEMO_HOME, startCore } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "en") === "zh";
const dataDir = process.env.DUCTER_DATA_DIR || join(mkdtempSync(join(tmpdir(), "ducter-demo-363-")), "data");
const persona = { id: "default", name: "Ducter", identity: "" };

class Quiet implements HarnessSession {
  canSteer = true;
  private done = false;
  private wake?: () => void;
  constructor(readonly id: string) {}
  busy() {
    return false;
  }
  async send() {}
  async interrupt() {}
  async close() {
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
let missing = false;
const sessions: Quiet[] = [];
const port: HarnessPort = {
  async start() {
    if (missing) throw new Error("harness pi is not installed");
    const s = new Quiet(`pi-${sessions.length + 1}`);
    sessions.push(s);
    return s;
  },
  async available() {
    return [{ harness: "pi", installed: !missing, loggedIn: true }];
  },
};

const core = startCore({ dataDir, persona, push: false, ooSource: noOo, defaultDelayMs: 800, hostname: process.env.DUCTER_HOST || "127.0.0.1" });
core.settings.set({ language: zh ? "zh" : "en" });
core.setPartner({ onTrigger() {} });
const runner = createRunner(core, { harness: port, newId: () => "g3630001", parkIdleMs: 0 });
core.setRunner(runner);

const title = zh ? "写好 0.1.137 的发布说明并发布" : "Write the 0.1.137 release notes and publish them";
core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: zh ? "把 0.1.137 的发布说明写好，发出去" : "Write up the 0.1.137 release notes and publish them" } });
core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: zh ? `好，我让 pi 在 ${DEMO_HOME} 上写。` : `On it: pi is writing them on ${DEMO_HOME}.` } });
const card = await runner.openTask({ persona: "default", title, brief: "Draft the 0.1.137 release notes from the changelog, then ask before publishing.", harness: "pi", language: zh ? "zh" : "en" });
await runner.whenStarted(card.taskId);
core.log.append({ stream: `task:${card.taskId}`, origin: "task", kind: "task_event", body: { taskId: card.taskId, role: "assistant", text: zh ? "发布说明写好了，在 NOTES.md。要发布吗？" : "The notes are drafted in NOTES.md. Publish them?" } });
core.log.append({ stream: `task:${card.taskId}`, origin: "task", kind: "checkpoint", body: { taskId: card.taskId, text: "Drafted NOTES.md" } });
core.log.append({
  stream: `task:${card.taskId}`,
  origin: "task",
  kind: "report",
  body: { taskId: card.taskId, state: "needs_input", summary: zh ? "发布说明写好了。要发布吗？" : "The notes are drafted. Publish them?", questions: [{ id: "q", text: zh ? "发布这份发布说明吗？" : "Publish the release notes?", blocking: true, default: zh ? "发布" : "Publish", reversible: true }], evidence: [] },
});
core.tasks.setState(card.taskId, "needs_you", "warm");
await sessions[0]!.close();
missing = true; // the worker's user profile is gone, and pi with it
// The default's countdown says Go; delivery fails; the card says why; the ladder hands it to the partner.
for (let i = 0; i < 200 && core.tasks.get(card.taskId)?.attention !== "failed"; i++) await Bun.sleep(20);
// The partner's one line, as its rethink hand-over asks for it (no model in the demo).
core.log.append({
  stream: "channel",
  origin: "partner",
  kind: "ai_msg",
  body: {
    text: zh
      ? "你点的「发布」还在等它：装回 pi 后点「再试一次」，它会从停下的地方接着发；要不要我换 Codex 来接着做？"
      : "Your Publish is still waiting for it: once pi is back there, tap Try again and it carries on where it stopped. Or shall I switch it to Codex?",
  },
});
console.log(`[demo] #363 (${zh ? "zh" : "en"}) at http://127.0.0.1:${core.port}/app#task=${card.taskId} (data: ${dataDir}); state ${core.tasks.get(card.taskId)?.attention}`);
process.on("SIGINT", async () => {
  await runner.dispose();
  await core.stop();
  process.exit(0);
});
