// A demo core for #329 (swipe left to reply, and replying to a task card): the person asked for
// two things in one message; two task cards hang under it (one didn't work, one is still at it),
// the partner said where things stand, and an earlier exchange sits above.
//   DUCTER_PORT=7798 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh bun apps/web/demo-issue329.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const core = startCore({ ooSource: noOo, persona: { id: "default", name: "Ducter", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1" });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
const log = core.log;
const w = zh
  ? {
      ask0: "下周的发布说明写好了吗？",
      said0: "写好了，在 docs/release-0.2.md，等你看一眼再发。",
      ask: "官网下载页的按钮点不了，修一下；顺便把 foo 里 TTL 那个时好时坏的测试改成假时钟",
      ack: "好，两件事我分头去做，好了告诉你。",
      t1: "修官网下载页的下载按钮",
      l1: "CI 的 e2e 没过，链接还指向旧文件",
      t2: "TTL 测试改成假时钟",
      l2: "改好了，在连跑 20 次",
      said: "下载按钮那个没做成：CI 的 e2e 没过。TTL 那个还在跑，好了告诉你。",
    }
  : {
      ask0: "Are next week's release notes ready?",
      said0: "They are, in docs/release-0.2.md. Have a look before I send them.",
      ask: "The download button on our site doesn't work, fix it; and move foo's flaky TTL test to a fake clock",
      ack: "On it, both at once. I'll tell you when they're done.",
      t1: "Fix the site's download button",
      l1: "CI's e2e check failed; the link still points at the old file",
      t2: "Move the TTL test to a fake clock",
      l2: "Changed; running it 20 times in a row",
      said: "The download button didn't work out: CI's e2e check failed. The TTL test is still running; I'll tell you when it's done.",
    };

const at = new Date().toISOString();
const u0 = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w.ask0 } });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w.said0, replyTo: u0.seq } });
const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w.ask } });
for (const [id, title, line, state] of [["t_btn", w.t1, w.l1, "failed"], ["t_ttl", w.t2, w.l2, "working"]] as const) {
  log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "foo", place: { kind: "repo", device: "local", repoPath: "/Users/w/dev/foo" }, harness: "claude-code", brief: title } });
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: { key: `task:${id}`, msgSeq: u.seq, title, state, line, taskId: id, at } } });
}
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w.said, replyTo: u.seq } });
await Bun.sleep(30);

console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
console.log("READY");
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
