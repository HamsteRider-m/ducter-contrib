// A demo core for 引用 / Quote (#307, design/remarks.md): a plan the partner wrote (a list), a
// task's result with a code block, then the person's own line. Quotes sent from the client are
// answered by one partner line that takes each note in order (the demo's stand-in partner).
//   DUCTER_PORT=7798 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh bun apps/web/demo-quotes307.ts
import type { Bodies } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const core = startCore({ ooSource: noOo, persona: { id: "default", name: "Ducter", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1" });
core.setRunner(stubRunner(core));
const log = core.log;
const tick = () => Bun.sleep(30);
const w = zh
  ? {
      ask1: "计费 API 要迁到新网关，排个两周的计划",
      plan: "两周的计划：\n\n- 第一周：把计费 API 的全部接口迁到新网关，旧网关只读。\n- 第二周：删掉 55 分钟的缓存兜底，压测后切流量。",
      ask2: "修一下 ~/dev/foo 里 TTL 那个时好时坏的测试",
      ack2: "我去看看 foo 里那个时好时坏的 TTL 测试。",
      title2: "foo：TTL 测试不稳定",
      done2: "TTL 测试修好了，改成了假时钟：\n\n```ts\nconst TTL_MS = 1000;\nawait clock.tick(TTL_MS);\n```\n\n连跑 20 次都过。",
      answer: "好：第一期只迁读接口，写接口放第二期；缓存兜底先留着，等指标稳了再删。TTL 我让它改成 30 秒再跑 100 次。",
    }
  : {
      ask1: "We're moving the billing API to the new gateway. Plan two weeks for it",
      plan: "A two-week plan:\n\n- Week 1: migrate all billing endpoints to the new gateway; the old one goes read-only.\n- Week 2: drop the 55-minute cache fallback, load-test, then switch traffic.",
      ask2: "Fix the flaky TTL test in ~/dev/foo",
      ack2: "I'll look into foo's flaky TTL test.",
      title2: "foo: flaky TTL test",
      done2: "The TTL test is fixed; it uses a fake clock now:\n\n```ts\nconst TTL_MS = 1000;\nawait clock.tick(TTL_MS);\n```\n\n20 runs in a row pass.",
      answer: "Done: phase one moves only the read endpoints, writes go in phase two; the cache fallback stays until the metrics are steady. I'll have the TTL task set it to 30 s and run it 100 times.",
    };

// The stand-in partner: a message with quotes gets one answer.
core.setPartner({
  onTrigger(e) {
    if (e.kind !== "user_msg" || !(e.body as Bodies["user_msg"]).quotes?.length) return;
    setTimeout(() => log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w.answer, replyTo: e.seq } }), 600);
  },
});

const u2 = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w.ask2 } });
const taskId = "t_ttl";
log.append({ stream: "channel", origin: "partner", kind: "ack", body: { jobId: "j2", text: w.ack2, replyTo: u2.seq } });
log.append({ stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title: w.title2, project: "foo", place: { kind: "repo", device: "local", repoPath: "/Users/w/dev/foo" }, harness: "claude-code", brief: w.ask2 } });
log.append({ stream: "channel", origin: "partner", kind: "job_status", body: { jobId: "j2", text: w.title2, state: "running", taskId } });
log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state: "done", summary: "Fake clock; 20/20.", questions: [], evidence: [{ kind: "test", label: "bun test 20/20", ref: "bun test" }] } });
core.tasks.setState(taskId, "done", "warm");
log.append({ stream: "channel", origin: "partner", kind: "job_status", body: { jobId: "j2", text: w.title2, state: "done", taskId } });
const u1 = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w.ask1 } });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w.plan, replyTo: u1.seq } });
await tick();
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w.done2, replyTo: u2.seq } });
await tick();

console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
console.log("READY");
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
