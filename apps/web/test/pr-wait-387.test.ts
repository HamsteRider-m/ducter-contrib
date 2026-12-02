// Issue #387 (D-PENDING): a finished task whose PR is open and green waits on a reviewer. Core says so
// (D508, D661: `waiting`, named), and the row must keep saying it after half an hour: the client never
// ages a wait core named into a stop of its own. Only a stop is aged, by core or by the same clock.
// And a stop's last words about CI yield to what Ducter read of that PR on GitHub. The Mac's
// pr_wait_387_test.go checks the same.
import { describe, expect, test } from "bun:test";
import type { TaskCard } from "@ducter/protocol";
import { truthOf } from "../../../packages/core/src/truth.ts";
import { strings } from "../src/i18n.ts";

const now = Date.now();
const iso = (ms: number) => new Date(now + ms).toISOString();
const MIN = 60_000;

const checks = (pending: string[]) => ({ total: 4, passed: 4 - pending.length, failed: [], pending });
const pr42 = (pending: string[], o: Record<string, unknown> = {}) => ({ pr: "acme/app#42", url: "https://github.com/acme/app/pull/42", state: "open", at: iso(-2 * MIN), standing: { at: iso(-2 * MIN), checks: checks(pending), ...o } });

/** A card as core sends it: its facts, and core's own truth of them (`truthOf`, the one function). */
function card(id: string, attention: string, o: Record<string, unknown> = {}): TaskCard {
  const c = {
    taskId: id,
    persona: "default",
    title: `Task ${id}`,
    place: { kind: "none" },
    harness: "codex",
    attention,
    residency: "warm",
    openedAt: iso(-3 * 60 * MIN),
    updatedAt: iso(-45 * MIN),
    ...o,
  } as unknown as TaskCard;
  return { ...c, truth: truthOf({ now, card: c }) };
}

async function board(tasks: TaskCard[]) {
  const { A } = await import("../src/app.ts");
  const o = await import("../src/onhand.tsx");
  const b = await import("../src/onhand-brief.tsx");
  const { Store } = await import("../src/store.ts");
  A.S = new Store();
  A.L = strings("en");
  A.send = () => {};
  A.S.welcomed = true;
  A.receive({ t: "on_hand", onHand: { tasks, counts: { needs_you: 0, working: 0, waiting: 0, done_today: 0 }, waiters: [], missed: [] } } as any);
  return { A, o, b };
}

const green = "All 4 CI checks passed on PR #42, waiting for review.";

describe("a wait core named never ages into a stop (issue #387)", () => {
  test("a finished task whose green PR waits on a reviewer stays in Waiting after 45 minutes", async () => {
    const done = card("pr", "done", { prs: [pr42([])], lastReport: { taskId: "pr", state: "done", summary: green, questions: [], evidence: [] } });
    expect(done.truth?.state).toBe("waiting"); // core: #42 is waiting for a review
    const { A, o } = await board([done]);
    const x = A.S.tasks.get("pr")!;
    expect(o.stoppedWait(x)).toBe(false);
    expect(o.waitsForYou(x)).toBe(false);
    const parts = o.boardParts(o.lensLanes(""));
    expect(parts.stopped.map((t) => t.id)).toEqual([]);
    expect(parts.waiting.map((t) => t.id)).toContain("pr");
  });

  test("a task between rounds stays in Waiting after 45 minutes", async () => {
    const r = card("rounds", "blocked", { rounds: { every: "1h", nextAt: iso(15 * MIN) } });
    expect(r.truth?.state).toBe("waiting");
    const { A, o } = await board([r]);
    expect(o.stoppedWait(A.S.tasks.get("rounds")!)).toBe(false);
  });

  test("a real stop still stops: aged by core, or fresh in the snapshot and aged by the clock", async () => {
    const aged = card("aged", "blocked", { lastReport: { taskId: "aged", state: "blocked", summary: "PR #43 is up; CI is still running.", questions: [], evidence: [] } });
    expect(aged.truth?.needs).toBe("stopped");
    // A snapshot made 20 minutes after it stopped said "stopped"; 25 minutes later it is a stop.
    const fresh = { ...card("fresh", "blocked"), truth: { state: "stopped" as const, since: iso(-45 * MIN) } };
    const { A, o, b } = await board([aged, fresh]);
    expect(o.stoppedWait(A.S.tasks.get("aged")!)).toBe(true);
    expect(o.stoppedWait(A.S.tasks.get("fresh")!)).toBe(true);
    // Nobody has read #43 yet: its own words are all there is, and they say CI.
    const n = b.stuckOf(A.S.tasks.get("aged")!);
    expect(n.line).toBe(A.L.t("onhand.stuck.pr_ci", "43"));
    expect(n.ci).toBe(true);
  });
});

describe("a stop's words about CI yield to what Ducter read (issue #387)", () => {
  test("green, merged or closed on GitHub: never 'waiting on CI', and Continue does not ask it to check CI", async () => {
    const { A, b } = await board([]);
    expect(b.lastWords(green, green, [pr42([])] as any)).toEqual({ line: A.L.t("onhand.stuck.pr", "42"), pr: "42" });
    expect(b.lastWords(green, green, [{ ...pr42(["build"]), state: "merged" }] as any).ci).toBeFalsy();
    // Checks still running on GitHub: CI is what it waits on, whatever its words said.
    expect(b.lastWords("Opened PR #42.", "Opened PR #42.", [pr42(["build"])] as any)).toEqual({ line: A.L.t("onhand.stuck.pr_ci", "42"), pr: "42", ci: true });
    // Another PR read, or #42 not read yet: the words stay the guess.
    expect(b.lastWords(green, green, [{ ...pr42([]), pr: "acme/app#7" }] as any).ci).toBe(true);
    expect(b.lastWords(green, green, [{ ...pr42([]), standing: undefined }] as any).ci).toBe(true);
  });

  test("a stopped task whose PR GitHub shows green offers a plain Continue", async () => {
    const stop = card("s", "blocked", { prs: [pr42([])], lastReport: { taskId: "s", state: "blocked", summary: green, questions: [], evidence: [] } });
    const { A, b } = await board([stop]);
    const n = b.stuckOf(A.S.tasks.get("s")!);
    expect(n.kind).toBe("stopped");
    expect(n.line).toBe(A.L.t("onhand.stuck.pr", "42"));
    expect(n.ci).toBe(false);
  });
});
