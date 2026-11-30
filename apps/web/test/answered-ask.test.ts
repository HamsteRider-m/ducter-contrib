// D712 (the author's home, 0.1.117, 2026-11-30 09:55): after the person answered a task's question
// with 好 (Go), the header kept 「1 个待你处理」 and the pill kept 「有 1 个待你处理」 until the task
// had actually posted the comments. An answered ask leaves the web's needs-you count the moment the
// home's answer snapshot lands: the question is closed (openAsks no longer holds it, D481) and the
// task reads as working on the Go — the count and every needs-you surface drop at once.
import { describe, expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";

const now = Date.now();
const iso = (ms: number) => new Date(now + ms).toISOString();

const card = (id: string, attention: string, o: Record<string, unknown> = {}) => ({
  taskId: id,
  persona: "default",
  title: "接手 100gle 的三个 PR",
  project: "",
  place: { kind: "none" as const },
  harness: "claude-code",
  attention,
  residency: "parked",
  openedAt: iso(-60 * 60_000),
  updatedAt: iso(-5 * 60_000),
  ...o,
});
const truth = (state: string, o: Record<string, unknown> = {}) => ({ state, since: iso(-5 * 60_000), ...o });

const QUESTION = "确认把以下 3 条接手留言发到 nowledge-co/mem 的 #11590、#11591、#11593 吗？";

async function home() {
  const { A } = await import("../src/app.ts");
  const o = await import("../src/onhand.tsx");
  const { Store } = await import("../src/store.ts");
  // Other files stub A's methods as own properties (thinking, receive…); drop them so this home runs
  // the real ones (the same pollution fix as offline-d543's page()).
  const proto = Object.getPrototypeOf(A);
  for (const k of Object.keys(A)) if (typeof proto[k] === "function") delete (A as unknown as Record<string, unknown>)[k];
  A.S = new Store();
  // thinking() reads these off A itself, not the store: a message another file left pending reads as thinking.
  A.pending = [];
  A.brainNow = undefined;
  A.L = strings("zh");
  A.send = () => {};
  A.S.welcomed = true;
  // The question is open: the decision is in the conversation, the truth says needs-you, and the
  // home's openAsks holds it (D481's one source of truth for "open").
  A.receive({
    t: "events",
    events: [
      { seq: 1, ts: iso(-6 * 60_000), persona: "default", stream: "channel", origin: "user", kind: "user_msg", body: { text: "接手 100gle 的三个 PR，留言发到 #11590、#11591、#11593。" } },
      { seq: 2, ts: iso(-5 * 60_000), persona: "default", stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d1", taskId: "t1", question: QUESTION, goLabel: "好，发", defaultOption: "hold", reversible: false } },
    ],
  } as never);
  A.receive({
    t: "on_hand",
    onHand: {
      tasks: [
        card("t1", "needs_you", { pendingDecisionId: "d1", pendingDecision: { decisionId: "d1", taskId: "t1", question: QUESTION, goLabel: "好，发", defaultOption: "hold", reversible: false, askedAt: iso(-5 * 60_000) }, waitsFor: QUESTION, truth: truth("needs_you", { needs: "question", waitsFor: QUESTION }) }),
      ],
      counts: { needs_you: 1, working: 0, waiting: 0, done_today: 0 },
      waiters: [],
      groups: [],
      truth: {
        needsYou: [truth("needs_you", { taskId: "t1", needs: "question", waitsFor: QUESTION })],
        working: [],
        waiting: [],
        stopped: [],
        done: [],
        failed: [],
        asOf: 42,
        at: iso(0),
      },
      openAsks: { ids: ["d1"], asOf: 42 },
    },
  } as never);
  return { A, o };
}

describe("D712: the web's count drops the moment the answer lands", () => {
  test("the answer snapshot closes the question: count 0, the task working, no needs-you surface", async () => {
    const { A, o } = await home();
    expect(A.needsCount()).toBe(1);
    expect(o.stateCounts("")).toEqual([1, 0, 0, 0]);
    expect(o.headLine("")).toBe(A.L.t("onhand.say.needs.one"));
    expect(o.needsYouItems("")).toHaveLength(1);

    expect(A.S.openDecisions()).toHaveLength(1);
    // The person answers on the card; the home sends the resolution and the answer snapshot: its
    // truth lists the task working (D712: it is acting on the Go), and openAsks no longer holds the
    // question (D481), so this window closes it at once.
    A.receive({
      t: "events",
      events: [{ seq: 3, ts: iso(-4 * 60_000), persona: "default", stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d1", option: "go", by: "user" } }],
    } as never);
    A.receive({
      t: "on_hand",
      onHand: {
        tasks: [card("t1", "working", { truth: truth("working") })],
        counts: { needs_you: 0, working: 1, waiting: 0, done_today: 0 },
        waiters: [],
        groups: [],
        truth: {
          needsYou: [],
          working: [truth("working", { taskId: "t1" })],
          waiting: [],
          stopped: [],
          done: [],
          failed: [],
          asOf: 43,
          at: iso(0),
        },
        openAsks: { ids: [], asOf: 43 },
      },
    } as never);

    // Count and every needs-you surface drop at once; the task reads as working.
    expect(A.needsCount()).toBe(0);
    expect(o.stateCounts("")).toEqual([0, 1, 0, 0]);
    expect(o.headLine("")).toBe(A.L.t("onhand.line.working"));
    expect(o.needsYouItems("")).toHaveLength(0);
    // The question is closed as answered (D481): no open decision, no pending card on the task.
    expect(A.S.openDecisions().length).toBe(0);
    expect(A.S.pendingDecision("t1")).toBeUndefined();
    expect(A.S.board().counts.needs_you).toBe(0);
    expect(A.S.board().counts.working).toBe(1);
    A.S.tasks.clear();
  }, 30_000);

  // D712: "thinking" is a partner turn really under way (the home's activity fact), never
  // "the person just said something". Answering a task's own ask wakes no turn: no indicator and
  // no waiting line. Answering a partner-level ask does wake it: the activity arrives and shows.
  test("the answer leaves no thinking line; a partner-level ask's answer shows one", async () => {
    const { A } = await home();
    expect(A.thinking()).toBe(false);
    const at = new Date().toISOString();
    // The task's own ask answered on the card (its chip / Go): nothing wakes the partner.
    A.receive({ t: "events", events: [{ seq: 3, ts: at, persona: "default", stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d1", option: "go", by: "user" } }] } as never);
    expect(A.thinking()).toBe(false);
    expect(A.S.activity).toBeUndefined();
    // The partner's own ask answered: its turn starts, so its activity says it is thinking.
    A.receive({ t: "events", events: [
      { seq: 10, ts: at, persona: "default", stream: "channel", origin: "partner", kind: "decision", body: { decisionId: "p1", question: "要把这个加进日历吗？", goLabel: "加进去", defaultOption: "hold", reversible: true } },
      { seq: 11, ts: at, persona: "default", stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "p1", option: "go", by: "user" } },
    ] } as never);
    A.receive({ t: "activity", activity: { step: "thinking", since: at, stepSince: at } } as never);
    expect(A.thinking()).toBe(true);
  }, 30_000);
});