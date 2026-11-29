// D508, D685 fix (the lead's shot): a finished task's result offers what its live PR allows, never
// what the report once offered. A merged or closed PR is never merged again and is not a draft; an
// open PR offers the merge only when it is ready. At most it offers 看 PR / See PR. The head chip
// and the outcome read the same truth (`prOf` / `headPrs`, D679's one rule).
// D685 (9): one PR control per outcome. The outcome's PR actions are the one place its PR stands;
// when the outcome offers 看 PR / 看草稿 PR (or the merge beside them), the proof line above the
// actions does not repeat the same PR as a bare link. Without a PR action the bare link stays —
// it is all the outcome offers.
import { describe, expect, test } from "bun:test";
import type { TaskCard, TaskPR } from "@ducter/protocol";
import type { Task } from "../src/store.ts";
import { strings } from "../src/i18n.ts";

const at = "2026-11-29T10:00:00Z";
const place = { kind: "repo", device: "local", repoPath: "/r/mem", branch: "ducter/x", baseBranch: "main", hasRemote: true } as const;
const PR_URL = "https://github.com/nowledge-co/mem/pull/11302";
const pr = (over: Partial<TaskPR>): TaskPR => ({ pr: "nowledge-co/mem#11302", url: PR_URL, state: "open", at, ...over });
// The report's evidence names the PR it made; without the outcome's own actions, the proof line
// draws it as the bare 「PR ›」 link (the duplicate D685 (9) drops when the outcome has a PR action).
const prEvidence = [{ kind: "url", label: "PR", ref: PR_URL }];
const card = (prs: TaskPR[] | undefined, hasRemote = true, evidence = prEvidence): TaskCard =>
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
    lastReport: { state: "done", summary: "Fixed: #11302 merged.", branch: { commits: 2, files: 2 }, evidence },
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

/** The outcome block's controls, in order: the proof line's bare links, then the action buttons.
 *  A link is its words (the qlink's text child), a button its label (Btn). */
async function outcomeControls(task: Task): Promise<string[]> {
  const { ProofLine, ResultActions } = await import("../src/views.tsx");
  const { resultEvidence } = await import("../src/store.ts");
  const collect = (x: unknown, out: string[] = []): string[] => {
    if (Array.isArray(x)) for (const y of x) collect(y, out);
    else if (x && typeof x === "object") {
      const p = (x as { props?: Record<string, unknown> }).props;
      if (p) {
        if (typeof p.label === "string" && p.label) out.push(p.label);
        else if (typeof p.children === "string" && p.children.trim()) out.push(p.children.trim());
        for (const y of Object.values(p)) if (typeof y !== "string" && typeof y !== "function") collect(y, out);
      }
    }
    return out;
  };
  return [...collect(ProofLine({ task, evs: resultEvidence(task) })), ...collect(ResultActions({ task }))];
}

describe("a result reads its live PR (D508, D685)", () => {
  test("merged: no merge, no draft PR; one PR control (看 PR), no bare link", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ state: "merged" })]));
    expect(outcomeActions(t)).toEqual({ pr: PR_URL, merge: false, draft: false });
    // D685 (9): the outcome's proof carries the report's bare 「PR」 evidence; the 看 PR action is
    // the one place the PR stands, so the bare link is dropped — exactly one PR control remains.
    expect(await outcomeControls(t)).toEqual(["看 PR"]);
    const labels = walk((await import("../src/views.tsx")).ResultActions({ task: t }));
    expect(labels).not.toContain("合进 main");
    expect(labels).not.toContain("查看草稿 PR");
  });

  test("closed: no merge, no draft", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ state: "closed" })]));
    expect(outcomeActions(t).merge).toBe(false);
    expect(outcomeActions(t).draft).toBe(false);
    expect(await outcomeControls(t)).toEqual(["看 PR"]);
  });

  test("open but not ready (failing): no merge, no draft", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ standing: { at, checks: { total: 12, passed: 11, failed: ["Windows"], pending: [] } } })]));
    expect(outcomeActions(t)).toMatchObject({ merge: false, draft: false });
    expect(await outcomeControls(t)).toEqual(["看 PR"]);
  });

  test("open and ready: the merge and the PR's own link, never the bare one again", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    const t = await task(card([pr({ standing: { at, checks: { total: 12, passed: 12, failed: [], pending: [] }, approvedBy: ["hawkingrei"], merge: "clean" } })]));
    expect(outcomeActions(t)).toMatchObject({ merge: true, draft: false });
    // 合并 stands; the report's bare 「PR」 link is dropped (the 看 PR action opens the same PR).
    const c = await outcomeControls(t);
    expect(c).toContain("看 PR");
    expect(c).toContain("合进 main");
    expect(c).not.toContain("PR");
  });

  test("no PR: no PR control — the report's draft offer and the merge stay, as today", async () => {
    const { outcomeActions } = await import("../src/views.tsx");
    // No PR anywhere: no live card PR, and no PR the report names either.
    const none = card(undefined, true, []);
    expect(outcomeActions(await task(none))).toMatchObject({ merge: true, draft: true });
    expect(outcomeActions(await task(card(undefined, false, [])))).toMatchObject({ merge: true, draft: false });
    // Without a live PR there is no 看 PR and no bare PR link — only the branch's own actions.
    expect(await outcomeControls(await task(none))).toEqual(["开草稿 PR", "合进 main"]);
  });
});
