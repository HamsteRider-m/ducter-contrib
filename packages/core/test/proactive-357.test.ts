// #357 (D-PENDING): the morning note's four linked bugs, from the reporter's own night (UTC+8):
//   A  a link shared "worth researching" just after midnight, researched and reported by a task at
//      once, offered two mornings later as untouched (the task wasn't seen as taking it up)
//   B  a reply to a find left its offer open for good; a card whose find was lost never settled
//   C  two cores on one data folder each said the morning note, and the second's state file
//      dropped the first's finds
//   D  the spotter read the UTC date (Nov 29) while the origin line said the local one (Nov 30)
// Fakes, a real Log and the fake clock only; no model.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, LogEvent, TaskCard } from "@ducter/protocol";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openLog } from "../src/log.ts";
import { followBrief } from "../src/proactive/engine.ts";
import { LEASE_FILE } from "../src/proactive/lease.ts";
import { briefReader, talkFromLog } from "../src/proactive/talk-facts.ts";
import { gatherLeads, linksOf, spotPrompt, talkLeads, type Lead, type WiderInput } from "../src/proactive/wider.ts";
import { logUserMessage } from "../src/reply.ts";
import { MORNING, ZONE } from "./fixtures/inbox.ts";
import { tempDir } from "./helpers.ts";
import { rig, type Rig } from "./proactive-rig.ts";

const H = 3_600_000;
const D = 24 * H;
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

// The reporter's night: 2026-11-30 00:03 in Shanghai is 2026-11-29 16:03 UTC.
const SHARED_AT = Date.parse("2026-11-29T16:03:28.457Z");
const NOW = Date.parse("2026-12-01T00:00:12Z"); // 08:00 local, two mornings later
const URL = "https://x.com/karpathy/status/1863012345678901234";
const SAID = `${URL} 看着值得研究`;

const input = (p: Partial<WiderInput>): WiderInput => ({ now: NOW, zone: ZONE, tasks: [], talk: [], refs: [], upcoming: [], focus: [], ...p });
function card(p: Partial<TaskCard> & { taskId: string; title: string }): TaskCard {
  return { persona: "default", project: "", place: { kind: "none" } as never, harness: "claude-code", attention: "done", residency: "parked", openedAt: iso(SHARED_AT + 36_000), updatedAt: iso(SHARED_AT + 8 * MIN), ...p } as TaskCard;
}
const research = (over: Partial<TaskCard> = {}) =>
  card({
    taskId: "t_x",
    title: "研究这条推文讲的 agent 评测方法",
    lastReport: { taskId: "t_x", state: "done", summary: "读完了：作者提出用真实仓库的回归测试给编码 agent 打分，附了三篇相关论文和一个开源基准的对比。", questions: [], evidence: [] } as Bodies["report"],
    ...over,
  });

const rigs: Rig[] = [];
const dirs: (() => void)[] = [];
afterEach(() => {
  for (const r of rigs.splice(0)) r.stop();
  for (const c of dirs.splice(0)) c();
});

// ---------- A: what was taken up is no loose end ----------

test("A: the LOOSE prefilter lets 值得研究 through; the task those very words started takes it up", () => {
  // The prefilter is recall only: the line reaches the gatherer (it matches 得研究)...
  expect(talkLeads(input({ talk: [{ text: SAID, at: SHARED_AT }] }))).toHaveLength(1);
  // ...and the Log's own link (the partner answered these words by opening a task) drops it.
  expect(talkLeads(input({ talk: [{ text: SAID, at: SHARED_AT, took: ["t_x"] }], tasks: [research()] }))).toEqual([]);
});

test("A: the same web address in a later task's brief is the same thing, whatever the words", () => {
  // Words alone would not say so: the task's title and report share almost nothing with the line.
  const t = research();
  expect(talkLeads(input({ talk: [{ text: SAID, at: SHARED_AT }], tasks: [t] }))).toHaveLength(1);
  // Its brief names the address (twitter.com, with a tracking query): one thing.
  const brief = (id: string) => (id === "t_x" ? "Research what this post says and report: https://twitter.com/karpathy/status/1863012345678901234?s=46&t=abc" : undefined);
  expect(talkLeads(input({ talk: [{ text: SAID, at: SHARED_AT }], tasks: [t], briefOf: brief }))).toEqual([]);
  expect([...linksOf("看这个 https://www.X.com/karpathy/status/1863012345678901234/ 。")]).toEqual(["x.com/karpathy/status/1863012345678901234"]);
});

test("A: the partner's own answer to those words goes to the spotter as a fact; only the model says whether it closed the thing", () => {
  // No task from these words and no shared address: the model judges, from what the Log links.
  const answer = "研究好了：主流做法是拿真实仓库的回归测试给 agent 打分，SWE-bench Verified 最常用，我把三篇论文的要点放在上面了。";
  const leads = talkLeads(input({ talk: [{ text: "回头研究一下 agent 评测方法", at: SHARED_AT, answer }, { text: "回头看看 PR #10559", at: SHARED_AT + H }] }));
  expect(leads).toHaveLength(2);
  expect(leads[0]!.since).toBe(`you answered: ${answer}`);
  // Never guessed from shared words: a line the partner didn't answer carries nothing.
  expect(leads[1]!.since).toBeUndefined();
  const prompt = spotPrompt([{ ...leads[0]!, id: "c1", day: "2026-11-30" }], { lang: "zh", today: "2026-12-01" });
  expect(prompt).toContain('"since":"you answered:');
  expect(prompt).toContain("When it shows you already looked into it, answered it, researched or reported it, or did it, it is not loose");
});

test("A: the Log says which task a message started and how the partner answered it", () => {
  const t = tempDir();
  dirs.push(t.cleanup);
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default" });
  const said = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: SAID } });
  const other = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "回头看看 PR #10559" } });
  log.append({ stream: "channel", origin: "partner", kind: "ack", body: { jobId: "j1", text: "我开个任务去研究", replyTo: said.seq } });
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "我开了个任务去读这条推文。", replyTo: said.seq } });
  log.append({ stream: "task:t_x", origin: "system", kind: "task_open", body: { taskId: "t_x", title: "研究推文", project: "", place: { kind: "none" }, harness: "claude-code", brief: `Read ${URL} and report.` } as never });
  log.append({ stream: "channel", origin: "system", kind: "job_status", body: { jobId: "j1", text: "研究推文", state: "running", taskId: "t_x" } });
  const talk = talkFromLog(log, "channel", (e) => e.origin === "user");
  expect(talk.map((x) => ({ took: x.took, answer: x.answer }))).toEqual([{ took: ["t_x"], answer: "我开了个任务去读这条推文。" }, { took: undefined, answer: undefined }]);
  expect(other.seq).toBeGreaterThan(said.seq);
  expect(briefReader(log)("t_x")).toContain(URL);
  log.close();
});

// ---------- D: one day in one card ----------

test("D: just after local midnight, the spotter reads the same day the origin line says", async () => {
  const leads = await gatherLeads(input({ talk: [{ text: "回头研究一下 agent 评测方法", at: SHARED_AT }] }));
  const l = leads[0]!;
  expect(l.origin).toEqual({ zh: "从你 11 月 30 日说的话想到的", en: "From what you said on Nov 30" });
  expect(l.day).toBe("2026-11-30");
  const prompt = spotPrompt(leads, { lang: "zh", today: "2026-12-01" });
  expect(prompt).toContain('"date":"2026-11-30"');
  expect(prompt).not.toContain("2026-11-29");
  // The task a Go opens reads the person's day too.
  const brief = followBrief({ text: "x", how: [{ what: "你说的话", at: iso(SHARED_AT) }] }, "zh", ZONE);
  expect(brief).toContain("(2026-11-30)");
});

// ---------- B: a reply to a find settles its card; a lost find's card fades ----------

function offerRig(o: { dir?: string } = {}): Rig {
  return rig({
    mode: "useful",
    ...(o.dir ? { dir: o.dir } : {}),
    wider: async (c) => talkLeads(input({ now: c.now, talk: [{ text: "回头看看 Weizhen 那个 PR #10559 的 review 意见", at: MORNING - 2 * D }] })).map((l, i): Lead => ({ ...l, id: `c${i + 1}` })),
    spotter: async (leads) => ({ spots: leads.map((l) => ({ id: l.id, offer: true, text: "你前天说回头看看 PR #10559，要我先把 review 意见理一下吗？", go: "理一下" })), tokens: 0 }),
  });
}
const looseOf = (r: Rig) => r.notes().map((e) => e as LogEvent<"finds">).flatMap((e) => e.body.finds.map((f) => ({ f, seq: e.seq }))).find((x) => x.f.kind === "loose_end")!;

test("B: replying to a find with words settles its offer (passed, a hit); the words go to the partner as they are", async () => {
  const r = offerRig();
  rigs.push(r);
  await r.p.lookNow(40);
  await r.advance(H + 2 * MIN);
  const { f, seq } = looseOf(r);
  expect(r.decisions.isPending(f.decisionId!)).toBe(true);
  const e = logUserMessage(r.log, r.decisions, { text: "这个昨天已经看过了，不用了", reply: { seq, findId: f.findId } });
  await r.settle();
  // The reply is a reply, not an answer the partner is told was given (the words are its to read).
  expect(e.body.reply).toMatchObject({ kind: "find", findId: f.findId, decisionId: f.decisionId });
  expect(e.body.reply!.answers).toBeUndefined();
  expect(r.decisions.isPending(f.decisionId!)).toBe(false);
  const res = r.log.read({ stream: "channel", kinds: ["decision_resolved"] }).map((x) => x.body as Bodies["decision_resolved"]).find((b) => b.decisionId === f.decisionId)!;
  expect(res).toMatchObject({ option: "reply", by: "user", msgSeq: e.seq });
  expect(r.states().filter((s) => s.findId === f.findId).map((s) => s.state)).toEqual(["passed"]);
  expect(r.opened).toHaveLength(0); // nothing started on the card's behalf
});

test("B: a find's card with no find behind it (lost, past its days) fades by the next morning; a card that settles itself is left alone", async () => {
  const r = offerRig();
  rigs.push(r);
  await r.p.lookNow(40);
  await r.advance(H + 2 * MIN);
  // As after the overwrite: two cards of a note whose finds this engine never held.
  const orphan = "d_05a47c6be8";
  r.log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: orphan, question: "11 月 30 日你发的那条链接还没看，要我研究一下吗？", goLabel: "研究一下", defaultOption: "hold", reversible: false, findId: "find_gone", offer: true } });
  const picks = "d_picks";
  r.log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: picks, question: "今天能清掉的 3 件", goLabel: "交给我", defaultOption: "hold", defaultAt: iso(r.clock.now() + 30 * D), reversible: false, findId: "find_picks", offer: true, src: { kind: "picks" } as never } });
  expect(r.decisions.isPending(orphan)).toBe(true);
  await r.advance(D);
  expect(r.decisions.isPending(orphan)).toBe(false);
  const res = r.log.read({ stream: "channel", kinds: ["decision_resolved"] }).map((x) => x.body as Bodies["decision_resolved"]).find((b) => b.decisionId === orphan)!;
  expect(res).toMatchObject({ option: "hold", by: "default" });
  expect(r.decisions.isPending(picks)).toBe(true);
});

// ---------- C: one writer per data folder ----------

test("C: two cores on one data folder say one morning note; the one standing by writes nothing, then takes over with the first's finds", async () => {
  const t = tempDir();
  dirs.push(t.cleanup);
  const a = offerRig({ dir: t.dir });
  const b = offerRig({ dir: t.dir });
  rigs.push(b);
  expect(existsSync(join(t.dir, LEASE_FILE))).toBe(true);
  await Promise.all([a.p.lookNow(40), b.p.lookNow(40)]);
  await Promise.all([a.advance(H + 2 * MIN), b.advance(H + 2 * MIN)]);
  const mornings = a.notes().filter((e) => e.body.rung === "morning" && !e.body.revises);
  expect(mornings).toHaveLength(1);
  const saved = readFileSync(join(t.dir, "proactive.json"), "utf8");
  const { f, seq } = looseOf(a);
  expect(saved).toContain(f.findId);
  // The first core goes (an update's hand-over): the second takes over at its next tick, reading
  // what the first wrote, and says no second note for the same morning.
  a.p.stop();
  await b.advance(6 * MIN);
  expect(b.notes().filter((e) => e.body.rung === "morning" && !e.body.revises)).toHaveLength(1);
  // It holds the first's find: a reply to it is settled by this core.
  logUserMessage(b.log, b.decisions, { text: "好，理一下吧", reply: { seq, findId: f.findId } });
  await b.settle();
  // (This core's decisions never heard of a card the first asked: the Log says it was settled.)
  expect(b.log.read({ stream: "channel", kinds: ["decision_resolved"] }).map((x) => x.body as Bodies["decision_resolved"]).find((x) => x.decisionId === f.decisionId)).toMatchObject({ option: "reply", by: "user" });
  expect(b.states().filter((s) => s.findId === f.findId).map((s) => s.state)).toContain("passed");
  expect(readFileSync(join(t.dir, "proactive.json"), "utf8")).toContain(f.findId);
  a.decisions.stop();
  a.log.close();
});

test("C: the morning said today is in the Log; a state file that lost it says no second note", async () => {
  const t = tempDir();
  dirs.push(t.cleanup);
  const a = offerRig({ dir: t.dir });
  await a.p.lookNow(40);
  await a.advance(H + 2 * MIN);
  expect(a.notes().filter((e) => e.body.rung === "morning")).toHaveLength(1);
  a.stop();
  // As if the other core's write dropped it: the record of this morning is gone from the file.
  const path = join(t.dir, "proactive.json");
  const st = JSON.parse(readFileSync(path, "utf8")) as { mornings: unknown[]; morningDay?: string };
  st.mornings = [];
  delete st.morningDay;
  await Bun.write(path, JSON.stringify(st));
  const b = rig({ mode: "useful", dir: t.dir, start: MORNING + H + 10 * MIN, wider: async () => [], spotter: async () => ({ spots: [], tokens: 0 }) });
  rigs.push(b);
  await b.p.morning();
  await b.advance(10 * MIN);
  expect(b.notes().filter((e) => e.body.rung === "morning")).toHaveLength(1);
});
