// Regression test for #428: mutual recursion between isReviewTask(), apps.list(),
// apps.keptKeepBy(), and keeps.sheets() when a GitHub source, a Keep-linked app,
// and an active task_loop without `needs` coexist on startup.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { openLog } from "../src/log.ts";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function seedRecursionFixture(dir: string) {
  writeFileSync(
    join(dir, "task-sources.json"),
    JSON.stringify({
      sources: [{ id: "src_gh", kind: "github", whenNew: "take", whenDone: "close", addedAt: "2026-12-01T00:00:00.000Z" }],
      seen: { src_gh: [] },
      offered: {},
      told: {},
      learned: {},
      seenReview: { src_gh: [] },
    }),
  );

  const log = openLog({ path: join(dir, "ducter.db"), persona: "default" });
  log.append({
    stream: "routine:rt_board",
    origin: "system",
    kind: "routine",
    body: {
      routineId: "rt_board",
      name: "Board sync",
      brief: "Sync the board",
      trigger: { kind: "time", every: "hours", hours: 3, time: "09:00", zone: "personal", tz: "UTC" },
      triggerWords: "Every 3 h from 9:00 (follows your time zone)",
      reports: "on_change",
      effect: "read_only",
      budget: { monthTokens: 20_000_000 },
      state: "paused",
      pausedBy: "user",
      pauseReason: "asked",
      createdAt: "2026-12-01T00:00:00.000Z",
      reviewAt: "2027-01-01T00:00:00.000Z",
    } as Bodies["routine"],
  });
  log.append({
    stream: "keep:kp_board",
    origin: "system",
    kind: "keep",
    body: {
      keepId: "kp_board",
      persona: "default",
      title: "Board sync",
      said: "Sync the board",
      from: { kind: "routine", routineId: "rt_board" },
      run: "fresh",
      wakes: [{ kind: "at", words: "Every 3 h from 9:00" }],
      life: "paused",
      createdAt: "2026-12-01T00:00:00.000Z",
      made: "keep_make",
    } as Bodies["keep"],
  });

  // Active task_loop whose task_open has no `needs` field and has completed at least one round.
  log.append({
    stream: "task:t_loop",
    origin: "system",
    kind: "task_open",
    body: {
      taskId: "t_loop",
      title: "Update all devices",
      project: "",
      place: { kind: "none" },
      harness: "codex",
      brief: "Check versions on every device.",
    } as Bodies["task_open"],
  });
  log.append({
    stream: "task:t_loop",
    origin: "system",
    kind: "task_state",
    body: { taskId: "t_loop", attention: "blocked", residency: "parked" } as Bodies["task_state"],
  });
  log.append({
    stream: "task:t_loop",
    origin: "system",
    kind: "task_loop",
    body: {
      taskId: "t_loop",
      state: "on",
      everyMs: 900_000,
      reason: "check again",
      since: "2026-12-04T01:00:00.000Z",
    } as unknown as Bodies["task_loop"],
  });
  log.append({
    stream: "task:t_loop",
    origin: "task",
    kind: "report",
    body: { taskId: "t_loop", state: "done", summary: "Round 1 checked versions.", questions: [], evidence: [] } as Bodies["report"],
  });
  log.append({
    stream: "keep:kp_loop",
    origin: "system",
    kind: "keep",
    body: {
      keepId: "kp_loop",
      persona: "default",
      title: "Update all devices",
      said: "Check versions on every device.",
      from: { kind: "loop", taskId: "t_loop" },
      run: "same",
      wakes: [{ kind: "every", everyMs: 900_000 }],
      life: "on",
      createdAt: "2026-12-04T01:00:00.000Z",
      made: "task_loop",
    } as Bodies["keep"],
  });

  // Legacy review loop task (no `needs`, linked to a `kind: "reviews"` app) with a review_report.
  log.append({
    stream: "task:t_rev",
    origin: "system",
    kind: "task_open",
    body: {
      taskId: "t_rev",
      title: "Legacy PR review loop",
      project: "",
      place: { kind: "none" },
      harness: "codex",
      brief: "Watch open PRs.",
    } as Bodies["task_open"],
  });
  log.append({
    stream: "task:t_rev",
    origin: "system",
    kind: "task_state",
    body: { taskId: "t_rev", attention: "blocked", residency: "parked" } as Bodies["task_state"],
  });
  log.append({
    stream: "task:t_rev",
    origin: "system",
    kind: "task_loop",
    body: {
      taskId: "t_rev",
      state: "on",
      everyMs: 1_800_000,
      reason: "check reviews",
      since: "2026-12-02T00:00:00.000Z",
    } as unknown as Bodies["task_loop"],
  });
  log.append({
    stream: "task:t_rev",
    origin: "task",
    kind: "task_event",
    body: {
      taskId: "t_rev",
      role: "tool",
      tool: {
        name: "ducter__review_report",
        input: { prs: [{ ref: "example/repo#1", changed: true, notes: ["check edge case"] }] },
        ok: true,
      },
    } as Bodies["task_event"],
  });
  log.append({
    stream: "task:t_rev",
    origin: "task",
    kind: "report",
    body: { taskId: "t_rev", state: "done", summary: "Checked 1 PR.", questions: [], evidence: [] } as Bodies["report"],
  });
  log.close();

  const writeApp = (id: string, meta: Record<string, unknown>, html: string) => {
    const appDir = join(dir, "apps", id);
    mkdirSync(appDir, { recursive: true });
    writeFileSync(join(appDir, "meta.json"), JSON.stringify({ id, persona: "default", made: "2026-12-01T00:00:00.000Z", updated: "2026-12-02T00:00:00.000Z", version: 1, size: html.length, ...meta }));
    writeFileSync(join(appDir, "index.html"), html);
  };

  writeApp("a_board", { name: "Board", keep: { id: "kp_board", title: "Board sync" } }, "<!doctype html><p>board</p>");
  writeApp("a_loop", { name: "Loop status", keep: { id: "kp_loop", title: "Update all devices" } }, "<!doctype html><p>loop</p>");
  writeApp("a_reviews", { name: "Reviews", kind: "reviews", task: { id: "t_rev", title: "Legacy PR review loop" } }, "<!doctype html><p>reviews</p>");
}

describe("#428: isReviewTask / apps.list / keeps.sheets cycle", () => {
  test("onHand, keeps.sheets, and apps.list terminate without stack overflow and preserve legacy reviews and kept-Keep live state", () => {
    const t = tempDir();
    stops.push(t.cleanup);
    seedRecursionFixture(t.dir);

    const core = startCore({
      dataDir: t.dir,
      port: 0,
      batchMs: 5,
      keeps: { endAsk: async () => ({}) },
      deviceProbes: {
        cua: async () => ({ missing: "test" }),
        harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }],
        kind: async () => "laptop",
      },
    });
    stops.push(() => core.stop());

    const sheets = core.keeps!.sheets("default");
    expect(sheets.map((s) => s.id)).toContain("kp_loop");
    expect(sheets.map((s) => s.id)).toContain("kp_board");

    const revKeep = core.keeps!.all().find((k) => k.from.kind === "loop" && k.from.taskId === "t_rev");
    expect(revKeep).toBeDefined();
    const revSheet = sheets.find((s) => s.id === revKeep!.keepId);
    expect(revSheet?.reviews?.waiting).toBe(1);
    expect(revSheet?.reviews?.again).toBe(1);
    expect(revSheet?.reviews?.drafted).toBe(1);

    const apps = core.apps.list("default");
    const board = apps.find((a) => a.id === "a_board");
    expect(board?.live?.kept?.keep).toBe("kp_board");
    expect(board?.live?.kept?.state).toBe("paused");
    const loopApp = apps.find((a) => a.id === "a_loop");
    expect(loopApp?.live?.kept?.keep).toBe("kp_loop");
    expect(loopApp?.live?.kept?.state).toBe("resting");

    const hand = core.tasks.onHand();
    expect(hand.keeps?.some((k) => k.id === "kp_loop")).toBe(true);
  });
});
