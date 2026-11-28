// D508, D685 fix (the lead's shot): a finished task's result offers what its live PR allows, never
// what the report once offered. A merged or closed PR is never merged again and is not a draft; an
// open PR offers the merge only when it is ready. At most it offers 看 PR / See PR. The head chip
// and the outcome read the same truth (`prOf` / `headPrs`, D679's one rule).
import { describe, expect, test } from "bun:test";
import type { TaskCard, TaskPR } from "@ducter/protocol";
import { strings } from "../src/i18n.ts";

const at = "2026-11-29T10:00:00Z";
const place = { kind: "repo", device: "local", repoPath: "/r/mem", branch: "ducter/x", baseBranch: "main", hasRemote: true } as const;
const pr = (over: Partial<TaskPR>): TaskPR => ({ pr: "nowledge-co/mem#11302", url: "https://github.com/nowledge-co/mem/pull/11302", state: "open", at, ...over });
const card = (prs: TaskPR[] | undefined, hasRemote = true): TaskCard =>
  ({
    taskId: "t1",
    persona: "default",
    title: "Fix the 403",
    project: "mem",
    place: { ...place, hasRemote },
    harness: "claude-code",
    attention: "done",
    openedAt: at,
    updatedAt: at,
    lastReport: { state: "done", summary: "Fixed: #11302 merged.", branch: { commits: 2, files: 2 }, evidence: [] },
    ...(prs ? { prs } : {}),
  }) as TaskCard;

async function task(c: TaskCard) {
  const { A } = await import("../src/app.ts");
  A.L = strings("zh");
  A.S.welcomed = true;
  A.S.apply({ t: "on_hand", onHand: { tasks: [c], counts: { needs_you: 0, working: 0, waiting: 0, done_today: 1 }, waiters: [] } } as any);
  return A.S.tasks.get(c.taskId)!;
}

function walk(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const x of v) walk(x, out);
  else if (v && typeof v === "object") {
    const p = (v as { props?: Record<string, unknown> }).props;
    if (p && typeof p.label === "string") out.push(p.label);
    if (p) for (const x of Object.values(p)) if (typeof x !== "string" && typeof x !== "function") walk(x, out);
  }
  return out;
}

describe("a result reads its live PR (D508, D685)", () => {
  test("merged: no merge, no draft PR; at most 看 PR", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ state: "merged" })]));
    expect(outcomeActions(t)).toEqual({ pr: "https://github.com/nowledge-co/mem/pull/11302", merge: false, draft: false });
    const labels = walk((await import("../src/views.tsx")).ResultActions({ task: t }));
    expect(labels).not.toContain("合进 main");
    expect(labels).not.toContain("查看草稿 PR");
    expect(labels).toContain("看 PR");
  });

  test("closed: no merge, no draft", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ state: "closed" })]));
    expect(outcomeActions(t).merge).toBe(false);
    expect(outcomeActions(t).draft).toBe(false);
  });

  test("open but not ready (failing): no merge, no draft", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ standing: { at, checks: { total: 12, passed: 11, failed: ["Windows"], pending: [] } } })]));
    expect(outcomeActions(t)).toMatchObject({ merge: false, draft: false });
  });

  test("open and ready: the merge, never a draft", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ standing: { at, checks: { total: 12, passed: 12, failed: [], pending: [] }, approvedBy: ["hawkingrei"], merge: "clean" } })]));
    expect(outcomeActions(t)).toMatchObject({ merge: true, draft: false });
  });

  test("no PR: the report's draft offer and the merge stay, as today", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    expect(outcomeActions(await task(card(undefined)))).toMatchObject({ merge: true, draft: true });
    expect(outcomeActions(await task(card(undefined, false)))).toMatchObject({ merge: true, draft: false });
  });
});
