// 前因后果 / How we got here: the facts a needs-you card carries about its subject, computed from
// the Log by code at ask time. The person's own words, the task's report gists, their earlier
// answers (decision_resolved) and the partner's lines; no model summary, no invented words, the
// middle counted when the subject is long, and the thread the lens filters by.
import { afterEach, expect, test } from "bun:test";
import type { Bodies } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

async function home() {
  const t = tempDir();
  const clock = new FakeClock();
  const core: Core = startCore({ dataDir: t.dir, port: 0, clock, defaultDelayMs: 60_000 });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  return { core, clock };
}

const lastDecision = (core: Core) => core.log.read({ kinds: ["decision"] }).at(-1)!.body as Bodies["decision"];

test("the backstory is the Log's facts: the person's words, the task's gists, their answer, the partner's line", async () => {
  const { core, clock } = await home();
  const log = core.log;
  const user = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: {
    text: "我想先看看关键的设计和简报，这是一个大 feature。开始前想先确认关键设计和改动前后的影响，再细审 Mem #10545。",
  } });
  clock.advance(60_000);
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: {
    card: { key: "task:t10545", msgSeq: user.seq, title: "细审 Mem #10545：关键设计、改动前后与影响", state: "working", line: "整理关键设计", taskId: "t10545", at: new Date(clock.now()).toISOString() },
  } });
  clock.advance(60_000);
  log.append({ stream: "task:t10545", origin: "partner", kind: "task_open", body: {
    taskId: "t10545", title: "细审 Mem #10545：关键设计、改动前后与影响", project: "", place: { kind: "none" }, harness: "codex", brief: "…", language: "zh",
  } });
  clock.advance(30 * 60_000);
  const rep = log.append({ stream: "task:t10545", origin: "task", kind: "report", body: {
    taskId: "t10545", state: "progress", summary: "读完了 Mem 的代码，在设计文档里找到了关键改动。", questions: [], evidence: [],
  } });
  clock.advance(60_000);
  log.append({ stream: "task:t10545", origin: "system", kind: "task_gist", body: { taskId: "t10545", reportSeq: rep.seq, text: "读完了 Mem 的代码，标出了关键设计。" } });
  clock.advance(60_000);
  // An unrelated offer on the person's to-dos is NOT this subject: it never enters this backstory.
  const offer = log.append({ stream: "channel", origin: "partner", kind: "decision", body: {
    decisionId: "d_todo", question: "你的待办里有 14 个新的，要我开始吗？", goLabel: "开始", defaultOption: "hold", reversible: false, offer: true,
  } });
  clock.advance(60_000);
  const ans = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: {
    text: "先不用", reply: { seq: offer.seq, from: "partner", kind: "question", quote: "你的待办里有 14 个新的，要我开始吗？", decisionId: "d_todo", answers: true, ts: new Date(clock.now()).toISOString() },
  } });
  clock.advance(1000);
  log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_todo", option: "reply", text: "先不用", by: "user", msgSeq: ans.seq } });
  clock.advance(60_000);
  // The person's earlier answer on THIS subject: a mid-task question, answered Go in their own words.
  const pick = log.append({ stream: "channel", origin: "system", kind: "decision", body: {
    decisionId: "d_pick", taskId: "t10545", question: "先按这个方向整理？", goLabel: "继续", defaultOption: "hold", reversible: true,
  } });
  clock.advance(1000);
  log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_pick", option: "go", by: "user" } });
  clock.advance(60_000);
  const part = log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "它想问你：先按这个方向整理？", decisionId: "d_pick" } });
  clock.advance(10 * 60_000);
  // The final report asks the case's question.
  log.append({ stream: "task:t10545", origin: "task", kind: "report", body: {
    taskId: "t10545", state: "needs_input",
    summary: "关键设计和改动前后整理好了。可以给这次评审 GitHub 只读权限，补核 PR 状态、讨论和 CI 吗？",
    questions: [{ id: "q", text: "可以给这次评审 GitHub 只读权限，补核 PR 状态、讨论和 CI 吗？", default: "给只读权限", blocking: true, reversible: true }],
    evidence: [], media: [],
  } });
  await Bun.sleep(20);
  const d = lastDecision(core);
  const b = d.backstory!;
  expect(b).toBeTruthy();
  expect(b.key).toBe("task:t10545");
  expect(b.origin.seq).toBe(user.seq);
  expect(b.origin.text).toStartWith("我想先看看关键的设计和简报");
  expect(b.steps.map((s) => s.kind)).toEqual(["report", "answer", "ask"]);
  // the report's own gist beats its summary, word for word
  expect(b.steps[0]!.text).toBe("读完了 Mem 的代码，标出了关键设计。");
  expect(b.steps[0]!.seq).toBe(0);
  // the person's answer is their own bubble's words, at their bubble's seq
  expect(b.steps[1]!.text).toBe("好，继续");
  expect(b.steps[1]!.seq).toBe(0);
  // the partner's relay of the task's earlier question is the task's ask, in the question's own words
  // (never 「它想问你」: the client names the task as who asked)
  expect(b.steps[2]!.text).toBe("先按这个方向整理？");
  expect(b.steps[2]!.decisionId).toBe("d_pick");
  expect(b.steps[2]!.seq).toBe(part.seq);
  expect(b.total).toBe(3);
  expect(b.omitted).toBe(0);
  // the thread is the conversation's own seqs: the origin, the answer's bubble, its card, the partner's line
  expect(b.thread).toContain(user.seq);
  expect(b.thread).toContain(pick.seq);
  expect(b.thread).toContain(part.seq);
  expect(b.thread).not.toContain(offer.seq); // another subject's card is not this subject
  expect(b.thread).not.toContain(ans.seq); // and neither is its answer bubble
  expect(b.thread).not.toContain(rep.seq); // a report lives on the task's stream, not the channel
  expect(b.steps.some((s) => s.text === "先不用")).toBe(false); // the to-dos offer never leaks in
});

test("a long subject keeps the newest four steps and counts the middle, never silently", async () => {
  const { core, clock } = await home();
  const log = core.log;
  const user = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "这是一个大 feature，先别动手，我想先看看设计和影响。" } });
  clock.advance(60_000);
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: { key: "task:t1", msgSeq: user.seq, title: "整理大 feature 的设计", state: "working", line: "", taskId: "t1", at: new Date(clock.now()).toISOString() } } });
  log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: "整理大 feature 的设计", project: "", place: { kind: "none" }, harness: "codex", brief: "…" } });
  for (let i = 0; i < 7; i++) {
    clock.advance(60_000);
    log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "progress", summary: `第 ${i + 1} 步：整理关键设计`, questions: [], evidence: [] } });
  }
  clock.advance(60_000);
  log.append({ stream: "task:t1", origin: "task", kind: "report", body: {
    taskId: "t1", state: "needs_input", summary: "可以给这次评审 GitHub 只读权限吗？",
    questions: [{ id: "q", text: "可以给这次评审 GitHub 只读权限吗？", default: "给", blocking: true, reversible: true }], evidence: [],
  } });
  await Bun.sleep(20);
  const b = lastDecision(core).backstory!;
  expect(b.total).toBe(7);
  expect(b.steps.length).toBe(7);
  expect(b.omitted).toBe(3); // the client folds the middle three until asked
  // oldest first, newest last (the newest is just above the question)
  expect(b.steps.at(-1)!.text).toContain("第 7 步");
  // the client draws the origin + the newest four; the middle three fold under a count
  expect(b.steps.slice(-4)[0]!.text).toContain("第 4 步");
  expect(b.steps[0]!.text).toContain("第 1 步");
});

test("a card with no person's words to quote has no backstory: it stands alone as before", async () => {
  const { core, clock } = await home();
  core.log.append({ stream: "task:t9", origin: "partner", kind: "task_open", body: { taskId: "t9", title: "a partner-started task", project: "", place: { kind: "none" }, harness: "codex", brief: "…" } });
  clock.advance(60_000);
  core.log.append({ stream: "task:t9", origin: "task", kind: "report", body: {
    taskId: "t9", state: "needs_input", summary: "Open the PR?", questions: [{ id: "q", text: "Open the PR?", default: "Open", blocking: true, reversible: true }], evidence: [],
  } });
  await Bun.sleep(20);
  expect(lastDecision(core).backstory).toBeUndefined();
});

test("the partner's relay of this very card is not history; an earlier relay is", async () => {
  const { core, clock } = await home();
  const log = core.log;
  const user = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "先看看设计，再细审。" } });
  clock.advance(60_000);
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: { key: "task:t2", msgSeq: user.seq, title: "细审", state: "working", line: "", taskId: "t2", at: new Date(clock.now()).toISOString() } } });
  log.append({ stream: "task:t2", origin: "partner", kind: "task_open", body: { taskId: "t2", title: "细审", project: "", place: { kind: "none" }, harness: "codex", brief: "…", language: "zh" } });
  clock.advance(60_000);
  log.append({ stream: "task:t2", origin: "task", kind: "report", body: { taskId: "t2", state: "needs_input", summary: "旧问题", questions: [{ id: "q1", text: "旧问题", default: "好", blocking: true, reversible: true }], evidence: [] } });
  await Bun.sleep(20);
  const first = lastDecision(core);
  clock.advance(60_000);
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "它想问你：旧问题", decisionId: first.decisionId } });
  clock.advance(1000);
  log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: first.decisionId, option: "go", by: "user" } });
  clock.advance(60_000);
  log.append({ stream: "task:t2", origin: "task", kind: "report", body: { taskId: "t2", state: "needs_input", summary: "新问题", questions: [{ id: "q2", text: "新问题", default: "好", blocking: true, reversible: true }], evidence: [] } });
  await Bun.sleep(20);
  const b = lastDecision(core).backstory!;
  expect(b.steps.some((s) => s.kind === "ask" && s.text === "旧问题")).toBe(true);
  // the previous card's answer by a tap is one step in the person's words
  expect(b.steps.some((s) => s.kind === "answer" && s.text === "好，好")).toBe(true);
});
