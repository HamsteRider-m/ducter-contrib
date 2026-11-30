// D712 (the author's home, 0.1.117, 2026-11-30 09:55): a task asked whether to post three
// hand-over comments and the person answered 好 (Go). The header kept 「1 个待你处理」 until the
// task had actually posted them, because the answered report was still read as a question
// (`questionFor`'s last-report fallback) — and the task read as a rest, never as working on the
// answer. An answered ask leaves needs-you the moment the person answers (decision_resolved), and
// the task reads as working while it carries the Go out: the living card says 在做, never the
// pre-Go status. The task's own report revises that one card; it never stacks a second line.
import { afterEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, Runner, TaskCard } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function boot(): { core: Core; told: { taskId: string; text: string }[] } {
  const t = tempDir();
  const core = startCore({ dataDir: join(t.dir, "data"), port: 0, push: false, batchMs: 5 });
  stops.push(t.cleanup, () => core.stop());
  core.settings.set({ language: "zh" });
  core.setPartner({ onTrigger: () => {} });
  const told: { taskId: string; text: string }[] = [];
  core.setRunner({
    harness: { start: async () => Promise.reject(new Error("no model")), available: async () => [] },
    openTask: async (): Promise<TaskCard> => Promise.reject(new Error("no")),
    send: async (taskId: string, text: string) => (told.push({ taskId, text }), { delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  return { core, told };
}

/** A task that asked the person and then rested (its process parked while it waits for them). */
function askedTask(core: Core, question: string): Bodies["decision"] {
  core.log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: "接手 100gle 的三个 PR", brief: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem" }, harness: "claude-code" } });
  core.tasks.setState("t1", "working", "hot");
  core.log.append({
    stream: "task:t1",
    origin: "task",
    kind: "report",
    body: { taskId: "t1", state: "needs_input", summary: "接手留言还没确认发出。", evidence: [], questions: [{ id: "q", text: question, blocking: true, default: "好，发", reversible: true }] },
  } as never);
  // The question was not answered at once: its process parked; the person answers from the card.
  core.tasks.setState("t1", "needs_you", "parked");
  return core.log.read({ stream: "channel", kinds: ["decision"], limit: 20 }).map((e) => e.body as Bodies["decision"]).at(-1)!;
}

/** The latest living card (subject card) per key, as both clients keep it. */
function subjectCards(core: Core): { key: string; taskId?: string; state: string; line?: string }[] {
  const byKey = new Map<string, { key: string; taskId?: string; state: string; line?: string }>();
  for (const e of core.log.read({ stream: "channel", kinds: ["subject_card"], limit: 500 })) byKey.set((e.body as { card: { key: string } }).card.key, (e.body as { card: never }).card);
  return [...byKey.values()];
}

describe("D712: an answered ask leaves needs-you at once, and the task acts on the Go", () => {
  test("the Go drops the count and reads working, even before the turn is hot", async () => {
    const { core, told } = boot();
    const question = "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？";
    const d = askedTask(core, question);

    // The question is owed: one needs-you, the task's own words.
    const before = core.tasks.onHand();
    expect(before.counts.needs_you).toBe(1);
    expect(before.truth!.needsYou.map((x) => x.taskId)).toEqual(["t1"]);

    // The person taps Go.
    core.decisions.decide(d.decisionId, "go");
    // The answer drops from needs-you at once: the report is answered, not still a question. The
    // task reads as working on it even before its next turn starts (its process is still parked).
    const at = core.tasks.onHand();
    expect(at.counts.needs_you).toBe(0);
    expect(at.counts.working).toBe(1);
    expect(at.truth!.needsYou).toHaveLength(0);
    expect(at.truth!.working.map((x) => x.taskId)).toEqual(["t1"]);
    const card = at.tasks.find((c) => c.taskId === "t1")!;
    expect(card.truth?.state).toBe("working");
    expect(card.truth?.waitsFor).toBeUndefined();
    expect(card.pendingDecision).toBeUndefined();
    expect(card.acting).toBe(true);

    // The Go went to the task: it is acting on the answer, never a fresh question to the person.
    await Bun.sleep(5);
    expect(told.map((x) => x.taskId)).toEqual(["t1"]);
    expect(told[0]!.text).toContain("Go");
    // The runner wakes it with the answer, as any wake does: still working, and the living card
    // says 在做 with no pre-Go status while the Go is being carried out.
    core.tasks.setState("t1", "working", "provisioning");
    core.tasks.setState("t1", "working", "hot");
    await Bun.sleep(5);
    const live = subjectCards(core).filter((c) => c.taskId === "t1").at(-1)!;
    expect(live).toBeTruthy();
    expect(live.state).toBe("working");
    expect(live.line ?? "").not.toContain("还没");
    expect(core.tasks.onHand().counts.needs_you).toBe(0);
  });

  test("the task's own report revises that one card; the pre-Go line is replaced, never stacked", async () => {
    const { core } = boot();
    const d = askedTask(core, "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？");
    core.decisions.decide(d.decisionId, "go");
    core.tasks.setState("t1", "working", "provisioning"); // the runner wakes it with the answer
    core.tasks.setState("t1", "working", "hot");
    await Bun.sleep(5);
    const answered = subjectCards(core).filter((c) => c.taskId === "t1").at(-1)!;
    expect(answered.state).toBe("working");
    expect(answered.line ?? "").not.toContain("还没");

    // The task posts the comments and reports: the same subject's card takes the new line.
    core.log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "progress", summary: "三条接手留言都已发出。#11590、#11591、#11593 都留好了。", questions: [], evidence: [] } } as never);
    await Bun.sleep(5);
    const after = subjectCards(core);
    const mine = after.filter((c) => c.taskId === "t1");
    expect(new Set(mine.map((c) => c.key)).size).toBe(1); // one living card, one place
    expect(mine.at(-1)!.state).toBe("working");
    expect(mine.at(-1)!.line).toContain("都已发出");
    expect(mine.at(-1)!.line ?? "").not.toContain("还没");
    expect(core.tasks.onHand().counts.needs_you).toBe(0);
    expect(core.tasks.onHand().counts.working).toBe(1);
  });

  test("a reply or a default answer drops it too; a new question asks again", async () => {
    const { core } = boot();
    const d = askedTask(core, "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？");
    core.decisions.decide(d.decisionId, "reply", "先发 #11590");
    expect(core.tasks.onHand().counts.needs_you).toBe(0);
    // A fresh report that asks again is a fresh needs-you.
    core.log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "needs_input", summary: "#11591 的仓库没有权限，换成 fork 吗？", evidence: [], questions: [{ id: "q2", text: "换成你的 fork 吗？", blocking: true }] } } as never);
    expect(core.tasks.onHand().counts.needs_you).toBe(1);
    expect(core.tasks.onHand().truth!.needsYou[0]!.waitsFor).toContain("fork");
  });
});
