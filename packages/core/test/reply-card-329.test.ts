// Issue #329 (D-PENDING): every task card under a message (D653) is a reply target of its own. The
// client names the message the card hangs from and the card's key; core reads the card's latest
// revision from the Log: its title is the quote, its state and line go with it, and its task is the
// one taskId, so the partner's replyAbout routes the words to that task (task_send / task_read). A
// waiting card with exactly one plain question open is that question's answer (D443).
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { SubjectCard } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { startCore, type Core } from "../src/core.ts";
import { openLog } from "../src/log.ts";
import { logUserMessage, resolveReply } from "../src/reply.ts";
import { openTask, report, tempDir } from "./helpers.ts";

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});

const card = (c: Partial<SubjectCard> & { key: string; msgSeq: number; taskId: string }): SubjectCard => ({ title: "修官网下载页", state: "working", line: "", at: "2026-11-30T06:31:00.000Z", ...c });
const noDecisions = { get: () => undefined, pendingOf: () => [] };

function setup() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-11-30T14:31:00+08:00"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  cleanups.push(() => (log.close?.(), t.cleanup()));
  const msg = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "下载页的按钮点不了，修一下；顺便把 TTL 的 PR 看完" } });
  return { log, msg };
}

test("two cards under one message: a reply names one card, its title, state, line and its task only", () => {
  const { log, msg } = setup();
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "task:fix", msgSeq: msg.seq, taskId: "fix", state: "failed", line: "CI 的 e2e 没过" }) } });
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "pr:acme/site#578", msgSeq: msg.seq, taskId: "ttl", title: "TTL 的 PR", state: "working", line: "在看第二个文件" }) } });
  // The second card is revised in place: the latest revision is what the reply quotes.
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "pr:acme/site#578", msgSeq: msg.seq, taskId: "ttl", title: "TTL 的 PR", state: "done", line: "PR #578 合并了" }) } });
  const r = resolveReply(log, noDecisions, { seq: msg.seq, subject: "pr:acme/site#578" });
  expect(r).toMatchObject({ seq: msg.seq, from: "partner", kind: "task", quote: "TTL 的 PR", subject: "pr:acme/site#578", state: "done", line: "PR #578 合并了", taskIds: ["ttl"] });
  expect(r.part).toBeUndefined();
  expect(r.decisionId).toBeUndefined();
  const f = resolveReply(log, noDecisions, { seq: msg.seq, subject: "task:fix" });
  expect(f).toMatchObject({ kind: "task", quote: "修官网下载页", state: "failed", line: "CI 的 e2e 没过", taskIds: ["fix"] });
  // Without a subject the message itself is replied to, with every task it started.
  expect(resolveReply(log, noDecisions, { seq: msg.seq }).kind).toBe("message");
});

test("a card that isn't under that message, was withdrawn, or lives in another conversation is no reply target", () => {
  const { log, msg } = setup();
  const other = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "另一件事" } });
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "task:a", msgSeq: other.seq, taskId: "a" }) } });
  expect(() => resolveReply(log, noDecisions, { seq: msg.seq, subject: "task:a" })).toThrow();
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "task:b", msgSeq: msg.seq, taskId: "b" }) } });
  log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "task:b", msgSeq: msg.seq, taskId: "b" }), removed: true } });
  expect(() => resolveReply(log, noDecisions, { seq: msg.seq, subject: "task:b" })).toThrow();
  // D312: a second partner's card is never read from the default's conversation.
  const theirs = log.append({ stream: "channel:muse", origin: "user", kind: "user_msg", body: { text: "帮我订票" } });
  log.append({ stream: "channel:muse", origin: "system", kind: "subject_card", body: { card: card({ key: "task:c", msgSeq: theirs.seq, taskId: "c" }) } });
  expect(() => resolveReply(log, noDecisions, { seq: theirs.seq, subject: "task:c" })).toThrow();
  expect(resolveReply(log, noDecisions, { seq: theirs.seq, subject: "task:c" }, "channel:muse")).toMatchObject({ kind: "task", taskIds: ["c"] });
  // Logged anyway as a plain message: nothing the person typed is lost.
  const e = logUserMessage(log, { ...noDecisions, isPending: () => false, decide: () => undefined }, { text: "这个呢？", reply: { seq: msg.seq, subject: "task:b" } });
  expect(e.body.reply).toBeUndefined();
  expect(e.body.text).toBe("这个呢？");
});

test("D443: a reply to a waiting card answers its task's one open question; a working card's is words to the partner", async () => {
  const t = tempDir();
  cleanups.push(t.cleanup);
  const clock = new FakeClock(Date.parse("2026-11-30T14:31:00+08:00"));
  const core: Core = startCore({ dataDir: t.dir, port: 0, clock, defaultDelayMs: 60_000 });
  core.setPartner({ onTrigger() {} });
  const msg = core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "记 20 号北京的分享，再查下周四的会" } });
  openTask(core.log, "cal");
  openTask(core.log, "look");
  report(core.log, "cal", { state: "needs_input", summary: "要你定几点", questions: [{ id: "q", text: "几点开始？", blocking: true, reversible: true }] });
  await Bun.sleep(5);
  const q = core.decisions.pendingOf("cal");
  expect(q.length).toBe(1);
  core.log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "task:cal", msgSeq: msg.seq, taskId: "cal", title: "记北京的分享", state: "waiting", line: "要你定几点" }) } });
  core.log.append({ stream: "channel", origin: "system", kind: "subject_card", body: { card: card({ key: "task:look", msgSeq: msg.seq, taskId: "look", title: "查下周四的会", state: "working", line: "在看日历" }) } });
  const e = logUserMessage(core.log, core.decisions, { text: "下午两点", reply: { seq: msg.seq, subject: "task:cal" } });
  expect(e.body.reply).toMatchObject({ kind: "task", taskIds: ["cal"], decisionId: q[0], answers: true });
  expect(core.decisions.isPending(q[0]!)).toBe(false);
  const w = logUserMessage(core.log, core.decisions, { text: "顺便看下地点", reply: { seq: msg.seq, subject: "task:look" } });
  expect(w.body.reply).toMatchObject({ kind: "task", taskIds: ["look"] });
  expect(w.body.reply?.decisionId).toBeUndefined();
  expect(w.body.reply?.answers).toBeUndefined();
  await core.stop();
});
