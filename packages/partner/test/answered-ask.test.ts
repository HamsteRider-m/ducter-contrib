// D712 (the author's home, 0.1.117, 2026-11-30 09:55): after the person answered a task's question
// with 好 (Go), the partner was woken and spoke a status of that same work from *before* the Go
// (「接手留言还没确认发出。」), then a minute later the task's report made it say the opposite.
// A task's own question answered is carried out by that task: the partner waits for the task's
// report (or says nothing). It is never woken to speak a pre-Go status of the action.
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, PartnerActivity, TaskCard } from "../../protocol/src/index.ts";
import type { Runner } from "../../protocol/src/internal.ts";
import { createPartner, isTrigger } from "../src/partner.ts";
import { FakeClock, fakeCore, fakeRunner, type Script } from "./fakes.ts";

const FS = { home: "/Users/w", isDir: (p: string) => p.startsWith("/Users/w/dev/foo"), isRepo: (p: string) => p === "/Users/w/dev/foo" };

function setup(script: Script) {
  const clock = new FakeClock();
  const fc = fakeCore(clock, mkdtempSync(join(tmpdir(), "ducter-answered-ask-")));
  const acts: (PartnerActivity | null)[] = [];
  fc.core.activity = { set: (a) => void acts.push(a) };
  const fr = fakeRunner(script);
  fr.bindCards(fc.cards);
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, onError: () => {}, fs: FS, memory: undefined });
  const decisionOf = (id: string): Bodies["decision"] | undefined =>
    fc.core.log
      .read({ stream: "channel", kinds: ["decision"], limit: 500 })
      .map((e) => e.body as Bodies["decision"])
      .find((d) => d.decisionId === id);
  return { fc, fr, partner, decisionOf, acts };
}

const question = "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？";

/** A task's question, with the task card it belongs to. */
function taskAsk(fc: ReturnType<typeof fakeCore>) {
  fc.cards.set("t1", {
    taskId: "t1",
    persona: "p1",
    title: "接手 100gle 的三个 PR",
    project: "",
    place: { kind: "none" },
    harness: "claude-code",
    attention: "needs_you",
    residency: "parked",
    openedAt: "2026-11-30T09:50:00Z",
    updatedAt: "2026-11-30T09:55:00Z",
    lastReport: { taskId: "t1", state: "needs_input", summary: "接手留言还没确认发出。", questions: [{ id: "q", text: question, blocking: true }], evidence: [] },
  } as TaskCard);
  fc.core.tasks.setState("t1", "needs_you", "parked");
  return fc.core.log.append({
    stream: "channel",
    origin: "partner",
    kind: "decision",
    body: { decisionId: "d1", taskId: "t1", question, goLabel: "好，发", defaultOption: "hold", reversible: false },
  });
}

test("a task's Go is not a partner wake: no stale pre-Go status line", async () => {
  let turns = 0;
  const lines: string[] = [];
  const { fc, partner, decisionOf, acts } = setup(async (_i, s) => {
    turns++;
    const line = "PR Babysitter 已接手 100gle 的三个 PR；接手留言还没确认发出。";
    lines.push(line);
    s.say(line);
    s.end();
  });
  taskAsk(fc);
  const resolved = fc.core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d1", option: "go", by: "user" } });
  // Code's rule: a task's own answer wakes nobody; the task's report is the wake.
  expect(isTrigger(resolved, decisionOf)).toBe(false);
  partner.onTrigger(resolved);
  await partner.idle();
  await Bun.sleep(5);
  expect(turns).toBe(0);
  expect(lines).toEqual([]);
  expect(acts).toEqual([]); // no turn, so no presence for the clients to draw
  expect(fc.events.filter((e) => e.stream === "channel" && e.origin === "partner" && e.kind === "ai_msg")).toHaveLength(0);
});

test("the partner's own ask still wakes it: the answer is its own to carry out", async () => {
  let turns = 0;
  const { fc, partner, decisionOf, acts } = setup(async (_i, s) => {
    turns++;
    s.say("好，这就去办。");
    s.end();
  });
  // No taskId: the partner asked, and the answer is for the partner to act on.
  fc.core.log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: "p1", question: "要把这个加进日历吗？", goLabel: "加进去", defaultOption: "hold", reversible: true } });
  const resolved = fc.core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "p1", option: "go", by: "user" } });
  expect(isTrigger(resolved, decisionOf)).toBe(true);
  partner.onTrigger(resolved);
  await partner.idle();
  expect(turns).toBe(1);
  // The turn really started, so the presence is set (and cleared when it ends).
  expect(acts[0]).toMatchObject({ step: "thinking" });
  expect(acts.at(-1)).toBeNull();
});