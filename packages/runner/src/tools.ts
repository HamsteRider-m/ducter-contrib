// Task-role Ducter MCP tools: report_to_main and checkpoint. Core serves them at /mcp; this
// registers the handlers. Call once at wiring time (main.ts) unless core registers its own.
import { ASK_NOTE_MAX, ASKS_MAX, MEDIA_LIMITS, TASK_STEP_ACTIONS, type AskReport, type Attention, type Bodies, type BranchChanges, type EvidenceRef, type FolderSummary, type MediaRef, type Question, type RememberNote } from "@ducter/protocol";
import type { CoreApi } from "@ducter/protocol/src/internal.ts";
import { letGoPr, prIdentity } from "@ducter/protocol/src/owned.ts";
import { directTurn } from "./direct.ts";
import { normalizePicks, pickKey, PICK_LIMITS } from "@ducter/protocol/src/picks.ts";
import { DEVICE_CODE_MINUTES, deviceFlowIn } from "@ducter/protocol/src/device-signin.ts";

const SUMMARY_MAX = 600;
const STATES = ["progress", "needs_input", "blocked", "done", "failed"] as const;
/** D602: the tool's states: a report's, and dropped (put down at the person's word; never a report). */
const TOOL_STATES = [...STATES, "dropped"] as const;
const LET_GO_WHY = ["duplicate", "unneeded"] as const;
const EVIDENCE_KINDS = ["ci", "diff", "file", "url", "log", "test"] as const;

const ATTENTION: Record<Bodies["report"]["state"], Attention> = {
  progress: "working",
  needs_input: "needs_you",
  blocked: "blocked",
  done: "done_claimed",
  failed: "failed",
};

export const reportToMainSchema = {
  type: "object",
  properties: {
    state: { type: "string", enum: TOOL_STATES, description: "progress | needs_input | blocked | done | failed | dropped (the user asked in your box to stop it)" },
    let_go: {
      type: "array",
      description: "Open PRs you own that your work no longer goes on in: Ducter stops watching them; they stay open on GitHub.",
      items: { type: "object", properties: { pr: { type: "string", description: "owner/repo#123" }, why: { type: "string", enum: LET_GO_WHY } }, required: ["pr", "why"] },
    },
    handoff: {
      type: "object",
      description: "Only when this task was opened for work a helper (a Keep with an address) was handed, and the work is outside what it takes or cannot be done: Ducter sends it back to whoever handed it over, with why. returned = it tried and sends it back; declined = out of its scope. Leave it out for a normal report.",
      properties: {
        back: { type: "string", enum: ["returned", "declined"] },
        why: { type: "string", description: "Why, in one or two plain sentences, for whoever handed the work over." },
      },
      required: ["back", "why"],
    },
    // D349: the bar itself is in the brief (the task tools' budget is tight).
    summary: { type: "string", maxLength: SUMMARY_MAX, description: "For the user, result first. At most 600 characters." },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          text: { type: "string" },
          blocking: { type: "boolean" },
          default: { type: "string", description: "What you will do if nobody answers, as a short verb in the user's language (at most 6 Chinese characters or 3 English words, no full stop): it is the label of the user's Go button, e.g. 继续 / Continue, 先填描述 / Fill in the text." },
          reversible: { type: "boolean", description: "Whether the default can be undone." },
          step: { type: "string", enum: [...TASK_STEP_ACTIONS], description: "Only when Go does exactly one of these: ci_rerun reruns your PR's checks, pr_comment comments on your PR, branch_push pushes your own branch, issue_comment comments on your issue, pr_open pushes your branch and opens your PR" },
        },
        required: ["id", "text", "blocking", "reversible"],
      },
    },
    evidence: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: EVIDENCE_KINDS },
          label: { type: "string" },
          ref: { type: "string" },
        },
        required: ["kind", "label", "ref"],
      },
    },
    asks: {
      type: "array",
      description: "Only when your brief lists the things asked: each one's state, in that order, with a short note of what came of it.",
      items: {
        type: "object",
        properties: { state: { type: "string", enum: STATES }, note: { type: "string" } },
        required: ["state"],
      },
    },
    show: {
      type: "array",
      maxItems: MEDIA_LIMITS.perReport,
      description:
        "Files the user should see with this report, as paths: a screenshot that shows the result, a picture you generated or drew, a file you made for them. They appear in the conversation. Only what shows the outcome or what they asked to see, never everything you read or tried. Paths in your working folder, the evidence folder your brief names, or where your image tool saved a picture. A file outside those is not sent: copy it into the evidence folder and report again.",
      items: { type: "string" },
    },
    picks: {
      type: "array",
      maxItems: PICK_LIMITS.offered,
      description: "Only when your brief asks you to find places for the user to visit themselves: each a link, what is asked there, why it fits them, fit 3 (strong) to 1, heat, post time (ISO), and an optional short reply they could post (never sent).",
      items: {
        type: "object",
        properties: { url: { type: "string" }, asked: { type: "string" }, why: { type: "string" }, fit: { type: "number" }, points: { type: "number" }, replies: { type: "number" }, at: { type: "string" }, draft: { type: "string" } },
        required: ["url", "asked", "why", "fit"],
      },
    },
    picks_asked: { type: "number", description: "Only if the brief asks for other than five picks" },
    remember: {
      type: "array",
      maxItems: 3,
      description: "Final reports only, and only when you learned something durable about the user (a stated preference, a convention they keep, a lasting fact about their work or people). Your partner decides what to keep; you never write to their memory. Never secrets or task plumbing.",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short, in the user's language" },
          content: { type: "string", description: "One or two self-contained sentences" },
        },
        required: ["title", "content"],
      },
    },
  },
  required: ["state", "summary"],
} as const;

/** D168: a task's remember proposals, capped (3, 80 / 400 chars); empty ones dropped. */
export function normalizeRemember(v: unknown): RememberNote[] {
  if (!Array.isArray(v)) return [];
  const clip = (x: unknown, n: number) => {
    const t = String(x ?? "").replace(/\s+/g, " ").trim();
    return t.length <= n ? t : t.slice(0, n - 1) + "…";
  };
  return v
    .map((r: any) => ({ title: clip(r?.title, 80), content: clip(r?.content, 400) }))
    .filter((r) => r.title && r.content)
    .slice(0, 3);
}

export const checkpointSchema = {
  type: "object",
  properties: {
    text: { type: "string", description: "Your own note: where the work stands, what comes next, open questions." },
    gitRef: { type: "string" },
    owns: { type: "array", items: { type: "string" }, description: "A pull request you opened or took over (owner/repo#123): its reviews, CI and pushes then wake you" },
  },
  required: ["text"],
} as const;

/**
 * A report enters the partner's turn verbatim (partner/src/render.ts) and the Log, so every part of
 * it is bounded, not only the summary (principle 5; research/48 F2). A task that sends more questions
 * or evidence than this is cut to the first ones, which is what a person could act on anyway.
 */
export const REPORT_BOUNDS = { questions: 5, questionText: 500, questionDefault: 200, id: 40, evidence: 12, label: 120, ref: 300 } as const;
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + "…");

/**
 * research/124: a small model sometimes writes the rest of its tool call into the summary string:
 * `…done.</summary>\n<parameter name="evidence">[…]`. The summary ends at the leak, and a leaked
 * argument the call didn't also pass properly (evidence, questions, remember) is taken from it when
 * it is valid JSON; anything else in the leak is dropped.
 */
export function unleakReport(args: any): any {
  const raw = typeof args?.summary === "string" ? args.summary : undefined;
  const at = raw ? raw.search(/<\/summary>|<parameter name="/) : -1;
  if (!raw || at < 0) return args;
  const out = { ...args, summary: raw.slice(0, at) };
  for (const m of raw.slice(at).matchAll(/<parameter name="(\w+)">([\s\S]*?)(?=<\/parameter>|<parameter name="|$)/g)) {
    const [, name, value] = m;
    if (!["evidence", "questions", "remember"].includes(name!) || (Array.isArray(out[name!]) && out[name!].length)) continue;
    try {
      const v = JSON.parse(value!.trim());
      if (Array.isArray(v)) out[name!] = v;
    } catch {
      /* not JSON: dropped */
    }
  }
  return out;
}

/**
 * D-PENDING: the threads already picked for this task's routine (every earlier run's report) and by
 * this task itself, by pickKey: a routine never shows the same thread on two days.
 */
export function seenPicks(core: Pick<CoreApi, "log" | "tasks">, taskId: string): Set<string> {
  const seen = new Set<string>();
  const add = (id: string) => {
    for (const e of core.log.read({ stream: `task:${id}`, kinds: ["report"], limit: 200 })) for (const p of (e.body as Bodies["report"]).picks ?? []) seen.add(pickKey(p.url));
  };
  add(taskId);
  const routineId = core.tasks.get(taskId)?.fromRoutine?.routineId;
  if (!routineId) return seen;
  const runs = new Set<string>();
  for (const e of core.log.read({ kinds: ["routine_run"], limit: 5000 })) {
    const r = e.body as Bodies["routine_run"];
    if (r.routineId === routineId && r.taskId && r.taskId !== taskId) runs.add(r.taskId);
  }
  for (const id of [...runs].slice(-60)) add(id);
  return seen;
}

export function normalizeReport(taskId: string, raw: any, o: { seenPicks?: ReadonlySet<string> } = {}): Bodies["report"] {
  const args = unleakReport(raw);
  const state = STATES.includes(args?.state) ? (args.state as Bodies["report"]["state"]) : "progress";
  let summary = String(args?.summary ?? "").trim();
  if (summary.length > SUMMARY_MAX) summary = summary.slice(0, SUMMARY_MAX - 1) + "…";
  const B = REPORT_BOUNDS;
  const questions: Question[] = Array.isArray(args?.questions)
    ? args.questions.slice(0, B.questions).map((q: any, i: number) => ({
        id: cut(String(q?.id ?? `q${i + 1}`), B.id),
        text: cut(String(q?.text ?? ""), B.questionText),
        blocking: Boolean(q?.blocking),
        default: q?.default != null ? cut(String(q.default), B.questionDefault) : undefined,
        reversible: Boolean(q?.reversible),
        // D601: the kind of step its Go is, in the task's word; one Ducter doesn't know is dropped.
        ...(TASK_STEP_ACTIONS.includes(q?.step) ? { step: q.step } : {}),
      }))
    : [];
  const evidence: EvidenceRef[] = Array.isArray(args?.evidence)
    ? args.evidence.slice(0, B.evidence).map((e: any) => ({
        kind: EVIDENCE_KINDS.includes(e?.kind) ? e.kind : "log",
        label: cut(String(e?.label ?? ""), B.label),
        ref: cut(String(e?.ref ?? ""), B.ref),
        // never the task's own `check`: only Ducter sets it
      }))
    : [];
  // D599: a question that holds a known CLI's sign-in page and code gets the card's shape (Open, Copy,
  // settled by the CLI's own check), whatever its words say; the words are not shown on that card.
  if (state === "needs_input" && !questions.length && deviceFlowIn(summary)) questions.push({ id: "sign_in", text: summary, blocking: true, reversible: false });
  if (state === "needs_input" || questions.some((q) => q.blocking))
    for (const q of questions) {
      const f = deviceFlowIn(q.text);
      if (f) q.deviceSignIn = { service: f.service, url: f.url, ...(f.code ? { code: f.code } : {}), until: new Date(Date.now() + DEVICE_CODE_MINUTES * 60_000).toISOString(), cli: f.cli };
    }
  const remember = normalizeRemember(args?.remember);
  // D602: the PRs it lets go, by identity, each once.
  const letGo: NonNullable<Bodies["report"]["letGo"]> = [];
  for (const x of Array.isArray(args?.let_go) ? args.let_go.slice(0, 10) : []) {
    const pr = prIdentity(String(x?.pr ?? ""));
    if (pr && !letGo.some((y) => y.pr === pr)) letGo.push({ pr, why: (LET_GO_WHY as readonly string[]).includes(x?.why) ? x.why : "unneeded" });
  }
  // D426: its word on each of the things asked, in the brief's order.
  const asks: AskReport[] = Array.isArray(args?.asks)
    ? args.asks.slice(0, ASKS_MAX).map((a: any) => ({ state: (STATES as readonly string[]).includes(a?.state) ? a.state : state, ...(a?.note ? { note: cut(String(a.note), ASK_NOTE_MAX) } : {}) }))
    : [];
  // D-PENDING: picks kept as Ducter keeps them: checked, one per thread, none picked before, ranked, cut.
  const picks = normalizePicks(args?.picks, { seen: o.seenPicks, asked: args?.picks_asked });
  return { taskId, state, summary, questions, evidence, ...(remember.length ? { remember } : {}), ...(asks.length ? { asks } : {}), ...(letGo.length ? { letGo } : {}), ...(picks.length ? { picks } : {}) };
}

/** D206: the paths a report shows, cut to the limit; empty ones dropped. */
export function normalizeShow(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const paths = v.map((x) => (typeof x === "string" ? x : typeof x?.path === "string" ? x.path : "").trim()).filter((p) => p && p.length <= 1024);
  return [...new Set(paths)].slice(0, MEDIA_LIMITS.perReport);
}

export interface TaskToolOptions {
  /** D439: a document the report shows is checked page by page (core's doc-check.ts): words back
   *  to the task once instead of reporting, else what is still so (and the media paired: an Office
   *  file with its PDF). Absent: every report as it is. */
  docCheck?(taskId: string, body: Bodies["report"]): Promise<{ again?: string; againFound?: string; doc?: Bodies["report"]["doc"]; media?: MediaRef[] } | undefined>;
  /** D437: another AI's one look before a result goes out (core's fresh-look.ts): true when it
   *  took the report (it logs it itself, now or after the task's fix). Absent: every report as it is. */
  freshLook?: { take(taskId: string, body: Bodies["report"], also?: { words: string; found: string }): boolean; readonly heldWords: string; readonly heldWithDocWords?: string; waiting?(taskId: string): boolean };
  /** D206: copies the files a report shows into the home's media store (the runner's shown):
   *  what could be shown, and a line for each that couldn't. */
  shown?(taskId: string, paths: string[]): Promise<{ media: MediaRef[]; refused: string[]; evidenceDir?: string } | undefined>;
  /** What the task's branch holds that its base doesn't, checked when a done or failed report
   *  lands (the runner's branchChanges). Clients offer Merge / Open draft PR only when it has some. */
  branchChanges?(taskId: string): Promise<BranchChanges | undefined>;
  /** A done report's evidence with `check` set where Ducter can check it (the runner's
   *  checkEvidence): a commit on the task branch, a file in its place. */
  checkEvidence?(taskId: string, evidence: EvidenceRef[]): Promise<EvidenceRef[] | undefined>;
  /** D142: a non-git folder task's changes and until when they can be undone (the runner's
   *  folderReport, which also starts the copy's 7 days). The partner's result says it. */
  folderChanges?(taskId: string): Promise<FolderSummary | undefined>;
}

/** The branch check must never hold a report up: past this it is left unknown. */
const BRANCH_CHECK_MS = 3_000;

async function inTime<T>(p: Promise<T | undefined>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((r) => (timer = setTimeout(() => r(undefined), BRANCH_CHECK_MS)));
  try {
    return await Promise.race([p.catch(() => undefined), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function branchOf(opts: TaskToolOptions, taskId: string): Promise<BranchChanges | undefined> {
  return opts.branchChanges ? inTime(opts.branchChanges(taskId)) : undefined;
}

/**
 * D349: the runs in a summary that read as a task's own notes, not as words for a person: Latin
 * letters and digits glued in turns ("5requests4mentions", "16checks15success1preuninstallrunning",
 * "1307exec1304pass3skip"). Seen live on a Codex watcher whose checkpoints, then reports, became a
 * ledger. A hash, a version, a path, a URL or an identifier (with _ - . / :) is never one, nor a
 * short name like "Round58", "P2", "H264" or "iPhone15".
 */
export function gluedRuns(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/[A-Za-z0-9_./:#@+-]+/g)) {
    const w = m[0];
    if (w.length < 10 || /[_./:#@-]/.test(w)) continue;
    if (/^[0-9a-f]+$/i.test(w)) continue; // a hash or a hex number
    const groups = w.match(/[A-Za-z]+|[0-9]+/g) ?? [];
    if (groups.length >= 4 || (groups.length === 3 && /^\d/.test(w))) out.push(w);
  }
  return out;
}

/** Notes, not words: two glued runs or more (one could be a model name). */
export const crammed = (summary: string) => gluedRuns(summary).length >= 2;

/** Words as compared for "the same report": no spacing, punctuation or case. */
const flatWords = (s: string) => s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");

/** Near-identical: the same words, or character pairs that overlap by 85% or more (Dice). */
export function nearlySame(a: string, b: string): boolean {
  const x = flatWords(a);
  const y = flatWords(b);
  if (x === y) return true;
  if (x.length < 2 || y.length < 2) return false;
  const pairs = (s: string) => {
    const m = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) m.set(s.slice(i, i + 2), (m.get(s.slice(i, i + 2)) ?? 0) + 1);
    return m;
  };
  const px = pairs(x);
  const py = pairs(y);
  let both = 0;
  for (const [k, n] of px) both += Math.min(n, py.get(k) ?? 0);
  return (2 * both) / (x.length - 1 + (y.length - 1)) >= 0.85;
}

/**
 * D339: a blocked or failed report that says what the task's last report said, with nothing from
 * the person in the task since (no message of theirs). Questions, pictures and evidence make it new.
 */
export function sameWaitAgain(core: CoreApi, taskId: string, body: Bodies["report"]): boolean {
  if (body.state !== "blocked" && body.state !== "failed") return false;
  if (body.questions?.length || body.media?.length || body.evidence?.length) return false;
  const evs = core.log.read({ stream: `task:${taskId}`, kinds: ["report", "task_event"], limit: 400 });
  for (let i = evs.length - 1; i >= 0; i--) {
    const e = evs[i]!;
    if (e.kind === "task_event") {
      const b = e.body as Bodies["task_event"];
      if (b.role === "user" && b.from === "user") return false;
      continue;
    }
    const r = e.body as Bodies["report"];
    return r.state === body.state && !r.questions?.length && nearlySame(r.summary ?? "", body.summary ?? "");
  }
  return false;
}

export function registerTaskTools(core: CoreApi, opts: TaskToolOptions = {}): void {
  // D349: tasks already asked once to write a crammed summary again; the second one goes as it is.
  const askedPlain = new Set<string>();
  core.mcp.register(
    "task",
    "report_to_main",
    "Report to Ducter (the user's partner): when done, failed, blocked, or needing a decision. The only way to reach the user, except a reply to their own message in this task.",
    reportToMainSchema,
    async (args, ctx) => {
      if (!ctx.taskId) throw new Error("report_to_main requires a task token");
      const body = normalizeReport(ctx.taskId, args, { seenPicks: Array.isArray(args?.picks) ? seenPicks(core, ctx.taskId) : undefined });
      // D585: made in a turn the person opened with their own words in the task: they read it there.
      if (directTurn.is(core, ctx.taskId)) body.direct = true;
      const open = core.tasks.get(ctx.taskId)?.pendingDecision;
      if (open && body.state === "done") {
        // Live (desktop run): a task reported done before the user answered its own question,
        // so a later Go re-woke a finished task. Its question has to be answered first.
        throw new Error(
          `Your question "${open.question}" is still open: the user hasn't answered it. Don't report done yet. End your turn now; the answer will arrive as a message.`,
        );
      }
      // D349: a summary that reads as the task's own notes goes back once, before anything is kept.
      if (crammed(body.summary) && !askedPlain.has(ctx.taskId)) {
        askedPlain.add(ctx.taskId);
        const runs = gluedRuns(body.summary).slice(0, 3).join(", ");
        return `Not sent yet: this summary reads as your own notes (${runs}), and the user reads it as it is. Call report_to_main again with the same state, written for them in their language: the result in one plain sentence, then at most a few short lines, ordinary spacing, numbers with their units, and none of your own counters, round numbers or ids.`;
      }
      const persona = core.tasks.get(ctx.taskId)?.persona;
      // D602: what it lets go is let go now, whatever the report's state (each PR's next owned_news).
      const at = new Date().toISOString();
      const notOwned = (body.letGo ?? []).filter((x) => letGoPr(core.log, ctx.taskId!, x.pr, x.why, at, persona) === "not owned").map((x) => x.pr);
      const notLetGo = notOwned.length ? ` Not let go (Ducter doesn't watch it for you): ${notOwned.join(", ")}.` : "";
      if (args?.state === "dropped") {
        // D602: only the person puts a task down unfinished (code guards it; the model judges that they
        // asked): in a turn they opened with their own words in this task's box.
        if (!directTurn.is(core, ctx.taskId)) {
          return `Not dropped: only the user puts a task down unfinished, from this task's own box. If the work can't go on, report "failed" and say why; if it needs their decision, "needs_input".${notLetGo}`;
        }
        const card = core.tasks.get(ctx.taskId);
        core.tasks.setState(ctx.taskId, "dropped", card?.residency ?? "hot", cut(body.summary, 300));
        return `Dropped: the task is put down, as they asked. Tell them so in your reply, with what is left (an open PR stays open on GitHub), then end your turn.${notLetGo}`;
      }
      if (body.state === "done" || body.state === "failed") {
        const branch = await branchOf(opts, ctx.taskId);
        if (branch) body.branch = branch;
        const folder = opts.folderChanges ? await inTime(opts.folderChanges(ctx.taskId)) : undefined;
        if (folder) body.folder = folder;
      }
      // D206: what the task shows the user, copied in before the report is logged (the Log keeps refs).
      const show = normalizeShow(args?.show);
      let refused: string[] = [];
      let evidenceDir: string | undefined;
      if (show.length && opts.shown) {
        const r = await opts.shown(ctx.taskId, show).catch((err) => ({ media: [] as MediaRef[], refused: show.map((path) => `${path}: ${String((err as Error)?.message ?? err)}`), evidenceDir: undefined }));
        if (r?.media.length) body.media = r.media;
        refused = r?.refused ?? [];
        evidenceDir = r?.evidenceDir;
      }
      // #309: every file refused means the user would read "attached" with nothing there. The report
      // is not sent; the task gets the absolute folder and one more try. Nothing is logged.
      if (show.length && refused.length === show.length && !body.media?.length) {
        const where = evidenceDir ? ` Copy them into ${evidenceDir} (your evidence folder)` : " Copy them into your evidence folder";
        return `Not sent yet: none of the files in show could be attached, so the user has not seen this report: ${refused.join("; ")}.${where} and call report_to_main again. Nothing was sent.`;
      }
      // #309: a partial refusal goes out with the files that did arrive, and the fact that others did not.
      if (refused.length) body.notShown = refused;
      // D439: a document to send is checked page by page before the user sees it; what it finds goes
      // back to the task once (it fixes it in this turn), what is still so after that rides on the report.
      // D450: when another AI also reads this result, what both find goes back in one message (one
      // round, not two), and the fix's report goes on with what is left of both.
      let docAgain: { words: string; found: string } | undefined;
      if (body.media?.length && opts.docCheck) {
        const dc = await opts.docCheck(ctx.taskId, body).catch(() => undefined);
        if (dc?.media) body.media = dc.media;
        if (dc?.doc) body.doc = dc.doc;
        // A round of the look already waits for this fix: the document's findings only ride on it.
        if (dc?.again && !opts.freshLook?.waiting?.(ctx.taskId)) {
          if (!opts.freshLook) return dc.again + (refused.length ? ` Not shown: ${refused.join("; ")}.` : "");
          docAgain = { words: dc.again, found: dc.againFound ?? dc.again };
        }
      }
      // The mechanical check of done? -> done; a check that can't finish in time leaves refs unchecked.
      if (body.state === "done" && body.evidence.length && opts.checkEvidence) {
        const checked = await inTime(opts.checkEvidence(ctx.taskId, body.evidence));
        if (checked?.length === body.evidence.length) body.evidence = checked;
      }
      const card = core.tasks.get(ctx.taskId);
      // D609: a helper's task sends the work back with why (returned or declined) before the report:
      // the sender hears it once, in its own place, and the auto outcome that follows is not a second word.
      let backNote = "";
      const back = args?.handoff as { back?: unknown; why?: unknown } | undefined;
      if (back && (back.back === "returned" || back.back === "declined") && typeof back.why === "string" && back.why.trim()) {
        const r = await core.handoffs?.finishForTask(ctx.taskId, back.back, { why: back.why.trim().slice(0, 600), say: true });
        backNote = r ? " The work was handed back to whoever gave it to you, with your reason." : " There was no open hand-off to hand back; nothing was sent.";
      }
      // D339: the same wait said again, with no word from the person since, is not a new report: on
      // hel a phone task said 在等 three times in a row after a Stop (once per note it was told).
      if (!docAgain && sameWaitAgain(core, ctx.taskId, body)) {
        core.tasks.setState(ctx.taskId, ATTENTION[body.state], card?.residency ?? "hot");
        return "Already reported: this says the same as your last report, and the user hasn't written since, so nothing new was sent to them. End your turn now; any answer will arrive as a new message.";
      }
      // D437: a result that changed code, or something a Go would send, is read once by another AI first.
      // D587: never a plain done of a turn the person opened in the task: they read it as it came,
      // and a look's message would be a turn they never asked for (one with an ask is still read).
      const plainDirect = body.direct && body.state === "done" && !body.questions.some((q) => q.blocking) && !opts.freshLook?.waiting?.(ctx.taskId);
      if (!plainDirect && opts.freshLook?.take(ctx.taskId, body, docAgain)) {
        const notShown = refused.length ? ` Not shown: ${refused.join("; ")}.` : "";
        return `${docAgain && opts.freshLook.heldWithDocWords ? opts.freshLook.heldWithDocWords : opts.freshLook.heldWords}${notShown}`;
      }
      // The look won't read it: the document's findings go back as the tool's answer (D439).
      if (docAgain) return docAgain.words + (refused.length ? ` Not shown: ${refused.join("; ")}.` : "");
      core.log.append({ persona, stream: `task:${ctx.taskId}`, origin: "task", kind: "report", body });
      // No reason text: task_state.reason is user-facing copy (decisions.ts sets blocked/failed ones).
      core.tasks.setState(ctx.taskId, ATTENTION[body.state], card?.residency ?? "hot");
      const notShown = refused.length ? ` Not shown: ${refused.join("; ")}.` : "";
      return body.state === "progress"
        ? `Reported.${notShown}${notLetGo}${backNote} Keep working.`
        : `Reported.${notShown}${notLetGo}${backNote} End your turn now; any answer will arrive as a new message.`;
    },
  );
  core.mcp.register("task", "checkpoint", "Record where the work stands after a meaningful step.", checkpointSchema, async (args, ctx) => {
    if (!ctx.taskId) throw new Error("checkpoint requires a task token");
    const persona = core.tasks.get(ctx.taskId)?.persona;
    // D483: what it owns, as identities (owner/repo#123); anything else isn't a PR and is left out.
    const owns = [...new Set((Array.isArray(args?.owns) ? args.owns : []).map((r: unknown) => prIdentity(String(r))).filter((r: string | undefined): r is string => !!r))].slice(0, 10) as string[];
    core.log.append({
      persona,
      stream: `task:${ctx.taskId}`,
      origin: "task",
      kind: "checkpoint",
      body: { taskId: ctx.taskId, text: String(args?.text ?? "").slice(0, 4000), gitRef: args?.gitRef ? String(args.gitRef) : undefined, ...(owns.length ? { owns } : {}) },
    });
    return owns.length ? `Checkpoint saved. Ducter watches ${owns.join(", ")} for you: new reviews and comments, CI finishing and pushes wake you with the news.` : "Checkpoint saved.";
  });
}
