// D679 (D677 part 3): an opened coding task's header is built around its pull request. The
// branch gives way to a PR chip (#11064 and where it stands in a word or two, "+1" when it holds
// more) that opens the same working-copy panel (task-info.tsx), the branch in its tooltip and in
// the panel. Beside it the one verb its state calls for, each an existing path: 到 GitHub 合并 when
// the PR is ready (the person's own merge on GitHub is the Go; Ducter never merges a PR from
// here), 开草稿 PR when a finished branch has changes and no PR (task_action open_pr), 看改动 when
// there are changes to see (the workbench's Changes). 工作台 is its panel toggle again (beside the
// conversation, wide; a sheet on a phone). The Mac draws the same (views/taskhead.go).
import { prOf, prSaid, type PrPhase, type PrSaid, type TaskPR } from "@ducter/protocol/src/pr-state.ts";
import { useRef, useState } from "preact/hooks";
import { A } from "./app.ts";
import { Btn, Chev } from "./controls.tsx";
import { spoken } from "./format.ts";
import { hasPR, prWords } from "./onhand-pr.tsx";
import { canIntegrate, finished, noRemote, placeOf, title, type Task } from "./store.ts";
import { TaskInfo } from "./task-info.tsx";
import { benchable, benchShown, BenchToggle, dataOf, openBenchAt } from "./workbench.tsx";
import { walkOrder } from "./onhand.tsx";
import { shortTitle } from "./transcript.tsx";
import { cutAtWord } from "@ducter/protocol";

const t = (k: string, ...a: unknown[]) => A.L.t(k, ...a);

/** The PR the header speaks of (an open one it carries, else the newest) and how many more it holds. */
export function headPrs(task: Task): { pr: TaskPR; more: number } | undefined {
  const prs = task.card?.prs;
  const pr = prOf(prs);
  return pr ? { pr, more: (prs?.length ?? 1) - 1 } : undefined;
}

/** "#11064" from "owner/repo#11064". */
export const headPrNum = (id: string) => (id.includes("#") ? `#${id.split("#").at(-1)}` : id);

/** A PR's phase in the chip's few words: 已合并, 检查 11/12, 要改, 草稿, 可合并. */
export function prChipWord(s: PrSaid): string {
  if (s.phase === "checks" && s.checks?.total) return t("head.pr.checks.n", s.checks.passed, s.checks.total);
  return t(`head.pr.${s.phase}`);
}

/** The chip word's tone: done for merged and ready, bad for what needs fixing, else quiet. */
export function prChipTone(phase: PrPhase): "done" | "bad" | "" {
  if (phase === "merged" || phase === "ready") return "done";
  if (phase === "failing" || phase === "changes" || phase === "conflict") return "bad";
  return "";
}

/** A pull request's drawn mark (D484): two branches meeting, never a font glyph. */
const PrMark = () => (
  <svg class="info-mk" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="4" cy="3.5" r="1.6" />
    <circle cx="4" cy="12.5" r="1.6" />
    <circle cx="12" cy="12.5" r="1.6" />
    <path d="M4 5.1v5.8M12 10.9V6.5c0-1.1-.9-2-2-2H7.5" />
  </svg>
);

/** The PR chip: the working-copy button (D220) in the branch's place, opening the same panel. */
export function PrChip({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const h = headPrs(task);
  if (!h) return null;
  const s = prSaid(h.pr);
  const branch = (placeOf(task) as { branch?: string }).branch;
  const words = prWords(task, s);
  const tip = [h.pr.pr, words, branch ? t("head.pr.branch", branch) : ""].filter(Boolean).join("\n");
  const name = spoken(A.L, h.pr.pr, words, h.more ? t("head.pr.others", h.more) : "", branch ? t("head.pr.branch", branch) : "");
  const tone = prChipTone(s.phase);
  return (
    <span class="info-anchor">
      <button ref={btn} class={`info-btn pr-chip${open ? " on" : ""}`} aria-label={name} aria-expanded={open} aria-haspopup="dialog" title={tip} onClick={() => setOpen(!open)}>
        <PrMark />
        <span class="pr-n">{headPrNum(h.pr.pr)}</span>
        <span class={`pr-w${tone ? ` ${tone}` : ""}`}>{prChipWord(s)}</span>
        {h.more > 0 && <span class="pr-more">{t("head.pr.more", h.more)}</span>}
        <Chev />
      </button>
      {open && <TaskInfo task={task} onClose={() => (setOpen(false), btn.current?.focus())} />}
    </span>
  );
}

/** Which verb the task's state calls for, if any. */
export function headVerb(task: Task): "merge" | "open_pr" | "changes" | undefined {
  if (task.acting) return undefined;
  const h = headPrs(task);
  if (h) {
    if (h.pr.state === "open" && !h.pr.letGo && prSaid(h.pr).phase === "ready") return "merge";
  } else if (finished(task) && canIntegrate(task) && !noRemote(task) && !task.card?.integrated && !(task.acted?.ok && task.acted.action === "merge") && !hasPR(task)) {
    return "open_pr";
  }
  const live = dataOf(task.id).changes;
  const files = live ? live.files.length + live.more : (task.card?.changes?.files ?? 0);
  if (files > 0 && benchable(task) && benchShown.taskId !== task.id) return "changes";
  return undefined;
}

/** The verb as a button: each an existing path. */
export function TaskVerb({ task }: { task: Task }) {
  const v = headVerb(task);
  if (!v) return null;
  if (v === "merge") {
    const h = headPrs(task)!;
    return <Btn kind="secondary" size="sm" class="head-verb" label={t("onhand.prs.merge")} about={title(task)} onClick={() => window.open(h.pr.url || h.pr.pr, "_blank", "noopener")} />;
  }
  if (v === "open_pr") return <Btn kind="secondary" size="sm" class="head-verb" label={t("result.pr")} about={title(task)} onClick={() => A.taskAction(task.id, "open_pr")} />;
  return <Btn kind="text" size="sm" class="head-verb" label={t("head.verb.changes")} about={title(task)} onClick={() => openBenchAt(task, "changes")} />;
}

/** The bar's actions for an opened task: its PR (else nothing: the branch is in the panel), its
 *  verb, the workbench. A phone's one-column bar keeps its own two (D484); the chip goes in the head. */
export function TaskHeadActs({ task }: { task: Task }) {
  return (
    <>
      <PrChip task={task} />
      <TaskVerb task={task} />
      <BenchToggle task={task} />
    </>
  );
}

/** A neighbour's short title, cut at a word's end. */
export function neighbourTitle(id: string): string {
  const x = A.S.tasks.get(id);
  return x ? cutAtWord(shortTitle(title(x)), 36) : "";
}

/** The tasks before and after this one in On hand's order. */
export function neighbours(id: string): { prev?: string; next?: string } {
  const o = walkOrder(id);
  const i = o.indexOf(id);
  if (i < 0) return {};
  return { prev: o[i - 1], next: o[i + 1] };
}

