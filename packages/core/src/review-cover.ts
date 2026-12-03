// D-PENDING: which live Keep already reviews pull requests where a new review request is. On hel
// (2026-12-03), hawkingrei asked for wey-gu's review on nowledge-co/mem#12223 while the Keep
// 「nowledge-co 自动 PR 评审」 reviewed nowledge-co's PRs every round; the GitHub to-do source still
// put up an urgent offer "a new one in your to-dos, shall I start it?". Coverage is read from what
// the Keep's rounds actually reviewed (facts, never its words): the refs a round reported with
// review_report, a `gh pr review` it ran (its -R / --repo, read by the command's grammar), and a
// report's evidence linking a pull request review. A request is covered when such a Keep is on and
// its rounds reviewed pull requests of the same GitHub owner.
import type { Bodies, KeepBody } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import { shellWords } from "@ducter/protocol/src/outward.ts";

/** How many of a Keep's newest rounds are read for what they reviewed. */
const ROUNDS = 12;
/** How many events of one round are read. */
const READ_MAX = 3000;

const ownerOf = (repo: string | undefined) => repo?.split("/")[0]?.trim().toLowerCase() || undefined;
const REVIEW_URL = /^https:\/\/github\.com\/([^/\s]+)\/[^/\s]+\/pull\/\d+#pullrequestreview-\d+/;
const PR_URL = /^https:\/\/github\.com\/([^/\s]+)\/[^/\s]+\/pull\/\d+/;

/** The repository a `gh pr review` names: `-R owner/repo`, `--repo owner/repo`, `--repo=owner/repo`, or the PR's URL. */
export function ghReviewOwners(cmd: string): string[] {
  const out: string[] = [];
  for (const w of shellWords(cmd)) {
    for (let i = 0; i + 2 < w.length; i++) {
      if (!(w[i] === "gh" || w[i]!.endsWith("/gh")) || w[i + 1] !== "pr" || w[i + 2] !== "review") continue;
      const rest = w.slice(i + 3);
      for (let k = 0; k < rest.length; k++) {
        const a = rest[k]!;
        const repo = a === "-R" || a === "--repo" ? rest[k + 1] : a.startsWith("--repo=") ? a.slice(7) : a.startsWith("-R") && a.length > 2 ? a.slice(2) : undefined;
        const o = repo ? ownerOf(repo) : PR_URL.exec(a)?.[1]?.toLowerCase();
        if (o) out.push(o);
      }
    }
  }
  return out;
}

/** The GitHub owners (lowercase) whose pull requests one task reviewed. */
export function reviewedOwners(log: LogStore, taskId: string): Set<string> {
  const owners = new Set<string>();
  for (const e of log.read({ stream: `task:${taskId}`, fromSeq: 0, limit: READ_MAX, kinds: ["task_event", "report"] })) {
    if (e.kind === "report") {
      for (const ev of (e.body as Bodies["report"]).evidence ?? []) {
        const o = ev.kind === "url" ? REVIEW_URL.exec(ev.ref)?.[1] : undefined;
        if (o) owners.add(o.toLowerCase());
      }
      continue;
    }
    const tool = (e.body as Bodies["task_event"]).tool;
    if (!tool) continue;
    const input = tool.input as { prs?: { ref?: unknown }[]; command?: unknown; cmd?: unknown } | undefined;
    if (/(^|__)review_report$/.test(tool.name)) {
      for (const p of Array.isArray(input?.prs) ? input.prs : []) {
        const o = typeof p?.ref === "string" ? ownerOf(p.ref.split("#")[0]) : undefined;
        if (o) owners.add(o);
      }
      continue;
    }
    const cmd = typeof input?.command === "string" ? input.command : typeof input?.cmd === "string" ? input.cmd : undefined;
    if (cmd && cmd.includes("review")) for (const o of ghReviewOwners(cmd)) owners.add(o);
  }
  return owners;
}

/** A Keep's newest rounds: a routine's run tasks, or a loop's own task. */
function roundsOf(log: LogStore, k: KeepBody): string[] {
  if (k.from.kind === "loop") return [k.from.taskId];
  if (k.from.kind !== "routine") return [];
  const runs = log.read({ stream: `routine:${k.from.routineId}`, fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["routine_run"] });
  const ids: string[] = [];
  for (let i = runs.length - 1; i >= 0 && ids.length < ROUNDS; i--) {
    const b = runs[i]!.body as Bodies["routine_run"];
    if (b.state === "started" && b.taskId && !ids.includes(b.taskId)) ids.push(b.taskId);
  }
  return ids;
}

/** The live Keep that covers a review request on `ref` ("owner/repo#123"), if one does. */
export function createReviewCover(o: { log: LogStore; keeps: () => KeepBody[] | undefined }): (ref: string) => { keepId: string; title: string } | undefined {
  return (ref) => {
    const owner = ownerOf(ref.split("#")[0]);
    if (!owner) return undefined;
    for (const k of o.keeps() ?? []) {
      if (k.life !== "on") continue;
      for (const taskId of roundsOf(o.log, k)) if (reviewedOwners(o.log, taskId).has(owner)) return { keepId: k.keepId, title: k.title };
    }
    return undefined;
  };
}
