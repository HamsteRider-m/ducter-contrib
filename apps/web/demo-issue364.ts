// A demo core for #364: a task's question drawn inside a living message (its own row is not drawn),
// in the partner's words, with the file the task showed under it. A plain partner message above it
// for comparison. No model, no network.
//   DUCTER_PORT=7864 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-issue364.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { MediaRef } from "@ducter/protocol";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: "Ducter", identity: "" }, partners: false, bridgeLink: { run: async () => undefined, env: {} } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const store = (core as unknown as { media: { put(b: Uint8Array, o?: object): MediaRef } }).media;
const notes = [
  "# Ducter 0.1.144",
  "",
  "- A task's question inside a living message can be replied to and quoted.",
  "- Each connection action is named as its service names it.",
  "- The trust groups in Settings are spaced apart.",
  "",
].join("\n");
const file = store.put(new TextEncoder().encode(notes), { sent: true, name: "RELEASE.md" });

const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("把 0.1.144 的发布说明写好，发到 GitHub 上", "Write up the 0.1.144 release notes and publish them on GitHub") } });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w("好，我让 Claude Code 在 ducter 仓库里写，写完给你看。", "On it: Claude Code is writing them in the ducter repo, and I'll show you before anything goes out."), replyTo: u.seq } });
const id = "t_rel";
log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title: w("写 0.1.144 的发布说明", "Write the 0.1.144 release notes"), brief: "", place: { kind: "repo", device: "local", repoPath: "/r/ducter", clone: "wey-gu/ducter" }, harness: "claude-code" } });
core.tasks.setState(id, "working", "hot");
log.append({
  stream: `task:${id}`,
  origin: "task",
  kind: "report",
  body: {
    taskId: id,
    state: "needs_input",
    summary: w("发布说明写好了，在 RELEASE.md。", "The release notes are in RELEASE.md."),
    media: [file],
    questions: [{ id: "q", text: "Release notes for 0.1.144 are in RELEASE.md. Publish them as the GitHub release v0.1.144?", blocking: true, default: w("发布", "Publish"), reversible: false }],
    evidence: [],
  },
});
await Bun.sleep(80);
const d = log.read({ stream: "channel", kinds: ["decision"], limit: 10 }).map((e) => e.body as { decisionId: string; taskId?: string }).find((b) => b.taskId === id);
if (d) log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w("0.1.144 的发布说明写好了，在 RELEASE.md 里。要我把它发成 GitHub 上的 v0.1.144 吗？", "The 0.1.144 release notes are written, in RELEASE.md. Shall I publish them as the GitHub release v0.1.144?"), decisionId: d.decisionId } });
core.tasks.setState(id, "needs_you", "parked");
await Bun.sleep(80);
console.log(`[demo] READY http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
