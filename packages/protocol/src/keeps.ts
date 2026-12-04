// D511: 照看 / Looking after (code name Keep). One object for work Ducter keeps on for the person: the
// person asked once, and Ducter acts again later, more than once or until something holds, without
// being asked again. A routine (D114), a task in rounds (D427, `task_loop`) and a helper (D494/D507)
// are each a Keep seen with different parameters (design/standing-work.md §4). The mechanisms under
// it (the scheduler, the loop keeper, the helper's Bridge address, a PR's looks) stay as they are; a
// Keep names one of them as its `from` and holds what they don't: the person's words, its goal, when
// it speaks, its life.
//
// On the Log: `keep` snapshots on stream keep:<id>, the latest wins (as routines). Code owns facts and
// invariants (a wake fired, a round reported, the person paused it); the model owns meaning (whether
// the goal holds, whether a round's result is news): principle 21.

import type { OngoingHealth } from "./past.ts";
import type { PrSaid } from "./pr-state.ts";
import type { HelperMem } from "./helpers.ts";
import type { ReviewStanding } from "./task-sources.ts";
import type { Place, RoutineTrigger } from "./index.ts";

/** How a round runs: one task across rounds (a loop), a fresh task each round (a routine), a task per item (a helper). */
export type KeepRun = "same" | "fresh" | "perItem";

/** on (its health aside), paused (its wakes held), done (its goal met, with evidence), stopped (by the person). */
export type KeepLife = "on" | "paused" | "done" | "stopped";

/** What brings it back. */
export type KeepWake =
  /** A rhythm (D427): from one round's wake to the next. */
  | { kind: "every"; everyMs: number }
  /** Times on the clock (D114), in words (每天 08:00 · 跟着你的时区). */
  | { kind: "at"; words: string }
  /** An arrival: work handed to its address by the person's other agents (D494). */
  | { kind: "arrives" }
  /** A watched fact changed (a PR's CI or reviews, a page, a price), in words; none: the PRs it holds. */
  | { kind: "changes"; words?: string };

/** The mechanism a Keep runs on (principle 16: kept as code). */
export type KeepFrom = { kind: "loop"; taskId: string } | { kind: "routine"; routineId: string } | { kind: "helper"; helperId: string };

/**
 * D650 (private research, 2026-11-27 §3.8): one read Ducter can run itself to test a Keep's end. A pull request
 * merged or closed, an issue closed, or a date passed: facts, never a sentence's meaning.
 */
export type KeepEndLook = { kind: "pr"; ref: string; what: "merged" | "closed" } | { kind: "issue"; ref: string; what: "closed" } | { kind: "date"; at: string };

/**
 * D650: a Keep's end as the cheap model read it once from the person's words (principle 21): one
 * short sentence in their language AND a look Ducter can run, or `none`. A standing rule or a
 * this-round ask is never an end (it stays in `said`); a failed reading is shown as no end, never
 * guessed. A `date` look needs no sentence's meaning and is tested by the clock.
 */
export interface KeepEnd {
  at: string;
  /** until: a testable end (sentence + look); none: their words give none; failed: nothing was read. */
  said: "until" | "none" | "failed";
  /** The end in the person's language ("#11230 合并时结束"), when there is one. */
  sentence?: string;
  /** The read Ducter runs; absent on none/failed, and on an end the person gave that only a round can judge. */
  look?: KeepEndLook;
}

/** How a Keep came to be: made as one (keep_make), or carried over on start from an older record. */
export type KeepMade = "keep_make" | "task_loop" | "routine" | "helpers.json";

/** D620: a Keep's doorbell, on when this is present. The token is never here: it lives in the
 *  home's 0600 doorbells file, and the Log holds only when it was turned on. */
export interface KeepBell {
  /** When this URL was made (turning it on, or the last regenerate). */
  at: string;
}

/** One Keep as the home keeps it (`keep` on stream keep:<keepId>). */
export interface KeepBody {
  keepId: string;
  /** D312: the partner it is for; absent: the default partner. */
  persona?: string;
  /** A short name in the person's language (a helper keeps its own name). */
  title: string;
  /** The person's words, verbatim (or, carried over, the words its record kept). */
  said: string;
  from: KeepFrom;
  run: KeepRun;
  wakes: KeepWake[];
  /** The goal that ends it, in the person's words (judged by the model on facts, never by code).
   *  D650: kept as the sentence the head shows; `end` is the reading with what a read can test. */
  until?: string;
  /** D650: its end, read once from the person's words; `until` holds the sentence while it stands. */
  end?: KeepEnd;
  /** When it speaks, in the person's words (什么时候出声). */
  speaks?: string;
  /** Its limits in words (每天最多接 10 个). */
  limits?: string;
  life: KeepLife;
  /** Paused until this time (absent: until resumed). */
  pausedUntil?: string;
  /** Done: the model's recorded judgment that the goal holds, with its evidence. */
  met?: { at: string; evidence: string };
  createdAt: string;
  /** When it ended (done or stopped). */
  endedAt?: string;
  made: KeepMade;
  /** D650: it has stalled and asked the person once (the ask is in 待你处理). `round`: the newest
   *  round at the ask; after Six more rounds the same question is asked again. */
  stall?: { at: string; round: string; n: number };
  /** Carried over on start from `made`'s older record (D511's migration), never changing that record. */
  migratedAt?: string;
  /** D533: the last time the person (or the partner) changed it: from then on each round is told its rules as they are now. */
  editedAt?: string;
  /** D540: a one-off ask for its next round only, in the person's words ("这一轮先审 #551"): the
   *  round's wake carries it first, then it is gone. Never its goal (`until`). */
  next?: { text: string; at: string };
  /** D593: the one-off ask the round under way took from `next`: said again to that round if its
   *  context is compacted, and gone at the next wake. Never carried into a second round. */
  now?: { text: string; at: string };
  /** D620: its doorbell (a secret URL off this home). Absent: off. The token is not here. */
  bell?: KeepBell;
  /** D676 (research/247 §5.5): the one pull request or issue it looks after (`owner/repo#n`),
   *  when it is about one: a second keep_make on it returns this Keep instead of a second. */
  pr?: string;
  /** D-PENDING (research/266): the file in a repository its rules are declared in, once the person
   *  adopted it: which blob this home applied, and what waits (a widening's Go, a broken file). The
   *  file is the truth of what is wanted; the Log stays the truth of what happened. */
  spec?: import("./keep-spec.ts").KeepSpecBinding;
}

/** One thing a Keep holds now: a task at work on it, with the PR it owns and where that PR stands. */
export interface KeepItem {
  taskId: string;
  title: string;
  /** work: at it; rest: between rounds; you: something waits for the person; ready: its PR can merge (the merge is theirs). */
  at: "work" | "rest" | "you" | "ready";
  /** What waits for the person, in the task's words. */
  yours?: string;
  /** owner/repo#n, once the task declared it (D483). */
  pr?: string;
  /** D508: where that PR stands. */
  said?: PrSaid;
}

/** One round: one wake, what it did, and whether it spoke. Facts only; `did` is the round's own line. */
export interface KeepRound {
  at: string;
  /** time: its rhythm or its clock; arrival: work handed to it; change: a watched fact changed; now: the
   *  person's Look now; ring: a doorbell rung from outside (D620); first: its first look;
   *  edit (D533, not a wake): the person or the partner changed it, `edit` says what. */
  woke: "time" | "arrival" | "change" | "now" | "ring" | "first" | "edit";
  /** What woke it, in words where there are some (#11030's CI; Codex). */
  wokeWhat?: string;
  /** D560: `wokeWhat` is a condition that came true (a check's or a judged wait's words, a condition
   *  routine's trigger), said as it stands, never with "changed" stuck on. */
  wokeMet?: true;
  /** D560: what changed on a pull request, read from the wait's own command (`gh pr view N --json
   *  <one field>`, `gh pr checks N`), never from words: #11093 有新提交. */
  wokePr?: PrWake;
  /** What happened, in one line to the person in their language: the cheap model's reading of the
   *  round's report, judged once and recorded (principle 21); absent until it has, never the raw
   *  report. A helper's arrival says the piece of work it took. */
  did?: string;
  /** The task's report as it wrote it (to Ducter), shown only behind 看细节 / Details. */
  report?: string;
  /** silent; told: its result went to the person; asked: it waits for the person's answer. */
  spoke: "silent" | "told" | "asked";
  /** D711: this run is waiting for the person right now (needs_you or an open question):
   *  the page says 等你 and what it asks once, and its hour's skips fold behind it. `decisionId`:
   *  the ask, when it is a question — the page shows it in 待你处理, so the round needs only 问了你. */
  waiting?: { decisionId?: string; question?: string };
  state: "running" | "done" | "failed" | "skipped";
  taskId?: string;
  /** D550: the round changed something by its own structured word (a review_report marking a PR
   *  changed); never read from its words. */
  changed?: true;
  /** D533: a change to the Keep, as a line among its rounds (你改了：每 45 分钟 → 每小时). */
  edit?: KeepEditLine;
}

/** D533: what a person can change on a Keep's page, each with its own control. */
export type KeepField = "said" | "title" | "every" | "at" | "until" | "speaks" | "limits" | "cap" | "where" | "agent" | "address";

/** D533: one field changed, from and to as the page says them (every: minutes; agent: a harness id;
 *  where: a computer's name; at: its words; cap: a number; the rest their words). Absent: none. */
export interface KeepEdit {
  field: KeepField;
  from?: string;
  to?: string;
  /** D593: from and to are only the part that changed of a long text, with a few words around it
   *  ("…不巡查100gle分派、部署…" to "…不部署…"), never both full texts. */
  cut?: true;
}

/** D533: one change: who made it and what changed; undo: it put back the change before it.
 *  D-PENDING: `by: "file"`, the file it is bound to changed (`file.commit` names the commit), or
 *  it was bound to one (`file.bound`), or the file was deleted and the Keep stopped (`file.gone`). */
export interface KeepEditLine {
  by: "you" | "partner" | "file";
  edits: KeepEdit[];
  undo?: true;
  file?: { commit?: string; bound?: { repo: string; path: string }; gone?: true };
}

/** D533: the cap a person may set on a Keep with an address: pieces of work a day before it asks. */
export const KEEP_CAP_MIN = 1;
export const KEEP_CAP_MAX = 30;
/** D533: a Keep's own words: a title or an address, a rule's words, the person's words. */
export const KEEP_TITLE_MAX = 48;
export const KEEP_RULE_MAX = 200;
export const KEEP_SAID_MAX = 2000;
/** D620: a doorbell's label (the caller's "about" header) is at most this many printable
 *  characters; it is shown to the person, never read into the model. */
export const BELL_ABOUT_MAX = 60;
/** D620: rings this close together wake one round. */
export const BELL_COALESCE_MS = 60_000;
/** D620: a ring counts for a round this soon after it (the shared round's wake). */
export const BELL_JOIN_MS = 2 * 60_000;
/** D620: the most rings one Keep takes a minute; past it, 429. */
export const BELL_RATE_MAX = 20;
export const BELL_RATE_WINDOW_MS = 60_000;

/** A Keep on On hand: one sheet under 看守中 / Looking after (the home's one model of its state). */
export interface KeepSheet {
  id: string;
  title: string;
  /** D654 (private research, 2026-11-27 §3.2): the project its task's folder belongs to, from core. */
  projectKey?: string;
  projectName?: string;
  persona?: string;
  life: KeepLife;
  run: KeepRun;
  wakes: KeepWake[];
  until?: string;
  /** D650: its end as the head says it: a testable sentence (with the look code runs), never a rule. */
  end?: { sentence: string; look?: KeepEndLook };
  /** The model read the person's words as giving no end (没有终点). Neither this nor `until`: say nothing. */
  noEnd?: true;
  /** D650: how many rounds it has run (the head's 第 5 轮), edits not counted. */
  roundsRun: number;
  /** D650: why it is paused when Ducter paused it, in words (a budget, a sign-in), never a reason code. */
  pausedWhy?: string;
  /** D661 (private research, 2026-11-27 §3.3): who paused it. A person's pause is not an ask; a system pause is. */
  pausedBy?: "user" | "partner" | "system";
  /** D661: a routine's id, so a paused routine and its one decision are one item. */
  routineId?: string;
  /** What it holds now (each item's task, what waits for the person first). */
  items: KeepItem[];
  /** Every task this Keep owns now: a client stands them under the sheet, never in 在做 or 在等;
   *  one that waits for the person stays in 等你 with the Keep's name. */
  taskIds: string[];
  /** How many things wait for the person (each is answered in 等你; the sheet only says the count). */
  asks: number;
  /** Its rhythm, when it has one. */
  everyMs?: number;
  /** Its clock, in words, when it has one (a routine's trigger words). */
  cadence?: string;
  /** When it wakes next (absent while a round runs, paused, or when it wakes on arrivals only). */
  nextAt?: string;
  /** A round runs now. */
  running?: boolean;
  /** How it keeps time, when not on time (D427/D429). */
  health?: OngoingHealth;
  /** Its last change in one sentence: the latest round that did something. */
  line?: { at: string; text: string };
  /** How many of its rounds have their line yet: a client asks for the page again when it grows. */
  lines?: number;
  /** D394: a review loop's standing after its last round. */
  reviews?: ReviewStanding;
  /** Rounds (or pieces of work taken) in the last 7 days. */
  week: number;
  pausedUntil?: string;
  /** Its address in Bridge (a helper): a detail of the Keep, never its home. */
  address?: { name: string; mem: HelperMem; detail?: string; /** D604: the Spaces it receives in, by label, once read. */ spaces?: string[] };
  /** D620: its doorbell is on (the URL is never in a sheet; only a page may reveal it once). */
  bell?: KeepBell;
  since: string;
  endedAt?: string;
}

/** A Keep's own page (keep_result): the sheet, the person's words, its rules, every round. */
export interface KeepPage extends KeepSheet {
  said: string;
  speaks?: string;
  limits?: string;
  met?: { at: string; evidence: string };
  /** Newest first. */
  rounds: KeepRound[];
  /** Where its rounds run and who does them. */
  where?: { deviceName?: string; harness?: string };
  /** The questions of its tasks still open (each answered in place, the same card as in 等你). */
  decisions: string[];
  /** D407: the small app it fills. */
  app?: { id: string; name: string };
  /** D533: what the person may change here in place, each with its control (the rest by talking). */
  editable: KeepField[];
  /** D533: its clock, for 什么时候醒's editor (a Keep on a schedule). */
  at?: Extract<RoutineTrigger, { kind: "time" }>;
  /** D533: pieces of work it takes in a day before it asks (a Keep with an address). */
  cap?: number;
  /** D533: the computer its rounds go to ("local": the home) and the agent, when one was named; absent: Ducter picks. */
  device?: string;
  agent?: string;
  /** D609: every hand-off this Keep (a helper) has held, its states included: 手上的事 grouped by state. */
  handoffs?: import("./handoff.ts").HandoffLine[];
  /** D620: its doorbell; `url` only in the one page that reveals it (never in a sheet). */
  bell?: KeepBell & { url?: string };
  /** D-PENDING: where its rules live (a file in a repository) and at which commit; `url` opens it there. */
  spec?: KeepSpecFact;
}

/** D-PENDING: the one fact a bound Keep's page shows: the file and the commit it runs on. */
export interface KeepSpecFact {
  repo: string;
  path: string;
  /** The short commit it runs on (absent when the read didn't name one). */
  commit?: string;
  url: string;
  /** A newer version of the file waits: for the keeper's Go (it widens), or to be fixed (it doesn't read). */
  waits?: "go" | "broken";
}

/** What 暂停 / Pause, 恢复 / Resume, 立即运行 / Run now and 结束看守 / End (D592) do to a Keep. */
export type KeepAction = { action: "pause"; until?: string } | { action: "resume" } | { action: "look_now" } | { action: "stop" };

/** D511: the receipt card under the partner's words when a Keep was made (the first-made moment). */
export interface KeepCard {
  id: string;
  title: string;
  /** Its four lines, each its own row: when it wakes, when it speaks, until when, where. */
  when: string;
  speaks?: string;
  until?: string;
  where?: string;
  /** The first round's result, when it ran at once. */
  first?: string;
  /** The first Keep ever: the one line on where it lives. */
  firstEver?: boolean;
  /** Undone (撤销): the card says so and offers nothing more. */
  undone?: boolean;
}

/** D511: how a Keep reads at its right edge: when it wakes next, or why it doesn't. */
export function keepBeat(k: Pick<KeepSheet, "life" | "nextAt" | "running" | "wakes">): "running" | "next" | "arrives" | "paused" | "ended" | "none" {
  if (k.life === "done" || k.life === "stopped") return "ended";
  if (k.life === "paused") return "paused";
  if (k.running) return "running";
  if (k.nextAt) return "next";
  return k.wakes.some((w) => w.kind === "arrives") ? "arrives" : "none";
}

/**
 * D550: a quiet round, from its structured outcome only, never its words (principle 21; the rule
 * D544 folds an opened round task by): its rhythm or its clock woke it (not a watched change, work
 * handed to it, the person's Look now or its first look), it ended done (not running, failed or
 * skipped), it said nothing (not told, not asked) and changed nothing (no review_report marked a
 * PR changed). A change to the Keep (D533) is never quiet.
 */
export function quietRound(r: KeepRound): boolean {
  return r.woke === "time" && r.spoke === "silent" && r.state === "done" && !r.changed && !r.edit;
}

/** D550: a run of quiet rounds — or, D711, a run of skipped ones with the same reason — as
 *  one row: its rounds (newest first), the newest's and the oldest's time. */
export interface RoundFold {
  /** quiet: 又看过 {n} 次，都没有变化，{from} 到 {to} (D550); skipped: 跳过了 {n} 次：{reason} (D711). */
  kind: "quiet" | "skipped";
  fold: KeepRound[];
  from: string;
  to: string;
}

/** D711: a firing that didn't run (the previous round was still going, the month's usage, a
 *  missed time). Its reason is `did`, Ducter's own words; consecutive ones with the same reason
 *  are one row, never one row an hour. */
export function skippedRound(r: KeepRound): boolean {
  return r.state === "skipped";
}

/**
 * D550: the rounds as drawn, newest first: every run of two or more consecutive quiet rounds,
 * anywhere in the list, is one fold (又看过 {n} 次，都没有变化，{from} 到 {to}), opened in place. The
 * newest round is never folded when it is quiet; a lone quiet round stands as itself.
 * D711: consecutive skipped rounds with the same reason fold the same way, the newest
 * included (the reason is one fact, whether it happened once or fifteen times).
 */
export function foldRounds(rounds: KeepRound[]): ({ round: KeepRound } | RoundFold)[] {
  const out: ({ round: KeepRound } | RoundFold)[] = [];
  const newest = rounds.findIndex((r) => r.woke !== "edit");
  let run: KeepRound[] = [];
  let kind: RoundFold["kind"] | undefined;
  const close = () => {
    if (run.length >= 2 && kind) out.push({ kind, fold: run, from: run.at(-1)!.at, to: run[0]!.at });
    else for (const r of run) out.push({ round: r });
    run = [];
    kind = undefined;
  };
  const same = (r: KeepRound) => (kind === "quiet" ? true : kind === "skipped" && (run.at(-1)?.did ?? "") === (r.did ?? ""));
  rounds.forEach((r, i) => {
    const k: RoundFold["kind"] | undefined = i !== newest && quietRound(r) ? "quiet" : skippedRound(r) ? "skipped" : undefined;
    if (k && kind === k && same(r)) return void run.push(r);
    close();
    if (k) (kind = k), run.push(r);
    else out.push({ round: r });
  });
  close();
  return out;
}

// ---------- the home's Keeps, as the partner uses them (core/src/keeps.ts) ----------

export interface KeepMakeInput {
  title: string;
  /** The person's words, verbatim. */
  said: string;
  /** What each round does, self-contained. */
  brief: string;
  /** What brings it back: times on the clock, a watched fact, or an address other agents hand work to. */
  wake: { at?: Extract<RoutineTrigger, { kind: "time" }>; watch?: Extract<RoutineTrigger, { kind: "condition" }>; address?: true };
  whenWords?: string;
  until?: string;
  speaks?: string;
  limits?: string;
  place?: Place;
  effect?: "read_only" | "drafts";
  /** The first round now (the model's call: a fare has a value today, a weekly report doesn't); a watch always looks once. */
  lookNow?: boolean;
  persona?: string;
  /** D676: the one pull request or issue it is about (`owner/repo#n` or its link), when it is. */
  pr?: string;
}

export interface KeepChange {
  title?: string;
  until?: string;
  speaks?: string;
  limits?: string;
  /** A new rhythm in minutes (a task in rounds). */
  everyMinutes?: number;
  /** New times on the clock (a Keep on a schedule). */
  at?: Extract<RoutineTrigger, { kind: "time" }>;
  /** D533: the person's own words, edited (their rules change only through a proposal they took). */
  said?: string;
  /** D533: pieces of work a day before it asks (a Keep with an address), KEEP_CAP_MIN..KEEP_CAP_MAX. */
  cap?: number;
  /** D533: the computer its rounds go to: "local", a worker's id, or "auto" (Ducter picks). */
  where?: string;
  /** D533: who does its rounds: an agent (a harness), or "auto". */
  agent?: string;
  /** D533: its name in Bridge, the one other agents find it by. */
  address?: string;
  /** A gesture: pause (until a time), resume, look now, stop. */
  act?: KeepAction;
  /** D540: a one-off ask for its next round only (a task in rounds); empty clears it. */
  next?: string;
  /** D593: a standing instruction from now on, in the person's words ("以后只发 /lgtm", "不用再看
   *  100gle"): added to `said`, so every round hears it first. Never a one-off ask, never its end. */
  also?: string;
  /** D598: a piece of work handed to a Keep that takes work as it comes (a helper), in the person's
   *  words ("把 mem#11393 交给 Babysitter"): written to its address on this home, so one of its tasks
   *  takes it at once. Not an edit of its rules. */
  hand?: string;
  /** D620: its doorbell: on (make one if it has none), off, or new (a fresh URL; the old one
   *  stops working at once). One optional field; the URL is never in a tool result. */
  bell?: "on" | "off" | "new";
}

/** D620: what a doorbell changes: the URL, only in the frame that made it (a page's own
 *  turn-on or regenerate). Never in a sheet, a list or a partner tool's answer. */
export interface KeepBellUrl {
  url: string;
}

/** D533: what a change did: each field from and to, and the change that puts it back (Undo). */
export type KeepChanged = { ok: true; keep: KeepBody; edits: KeepEdit[]; undo?: KeepChange; bell?: KeepBellUrl } | { ok: false; error: string; /** D-PENDING: refused because this rule lives in the Keep's file. */ file?: import("./keep-spec.ts").KeepSpecBinding };

/** D533: the rules the cheap model read from the person's edited words, shown as a diff before one Go. */
export type KeepProposal = { ok: true; said: string; change: KeepChange; edits: KeepEdit[] } | { ok: false; said: string; error: string };

export interface KeepsApi {
  /** Every Keep, ended ones too. */
  all(): KeepBody[];
  get(id: string): KeepBody | undefined;
  /** The Keep a task is a round or an item of. */
  ofTask(taskId: string): { id: string; name: string } | undefined;
  /** A task a Keep ran one of its rounds in (a routine's run): its page holds it, not On hand's lanes or Past's list. */
  isRound(taskId: string): boolean;
  /** On hand's 看守中: this partner's Keeps on or paused. */
  sheets(persona: string): KeepSheet[];
  /** Ended ones, newest first (已结束 / Ended). */
  ended(persona: string): KeepSheet[];
  page(id: string): KeepPage | undefined;
  act(id: string, a: KeepAction): Promise<{ ok: boolean; message?: string }>;
  /** `already`: a Keep stood on the same `pr` and is returned (extended), not a second (D676). */
  make(input: KeepMakeInput): Promise<{ ok: true; keep: KeepBody; card: KeepCard; already?: true } | { ok: false; error: string }>;
  /** One path for the partner's keep_change and the person's edit on the page (D533): checked in code, recorded as a line among its rounds. */
  change(id: string, c: KeepChange, o?: { by?: "you" | "partner" | "file"; undo?: boolean; /** by file: the commit it came from. */ commit?: string }): Promise<KeepChanged>;
  /**
   * D620: a ring from outside, by its secret token (a hash in the home's 0600 doorbells
   * file). It never reads a body: at most `label`, the caller's declared "about", is kept on the
   * ring's round. `ok` also covers a ring that was coalesced, absorbed by a round under way, or
   * ignored because the Keep isn't on; only a token that isn't one of ours is `notfound`.
   */
  ring(token: string, label?: string): Promise<"ok" | "notfound" | "limited" | "held">;
  /** D620: the URL a page may reveal once (a partner turned it on), and it is spent. */
  takeBell(id: string): KeepBellUrl | undefined;
  /** D533: the person's edited words read once by the cheap model into the rules they change (nothing applied). */
  propose(id: string, said: string): Promise<KeepProposal>;
  /** Every mechanism's record without a Keep gets one; every Keep's life follows its mechanism. */
  sync(): { made: number; changed: number };
  /** The one-line answer for one Keep in the person's language (keep_list's `say`). */
  say(id: string): string;
  stop(): void;
}

/** D560: what changed on one pull request, read from a wait's command: its number and which kind of change. */
export interface PrWake {
  pr: string;
  what: "commits" | "checks" | "reviews" | "comments" | "state";
}

// gh's own JSON field names (`gh pr view --json`), by the change each stands for.
const PR_FIELDS: Record<string, PrWake["what"]> = {
  headRefOid: "commits",
  commits: "commits",
  statusCheckRollup: "checks",
  reviews: "reviews",
  latestReviews: "reviews",
  reviewDecision: "reviews",
  reviewRequests: "reviews",
  comments: "comments",
  state: "state",
  mergedAt: "state",
  closed: "state",
  isDraft: "state",
  mergeable: "state",
  mergeStateStatus: "state",
};

/**
 * D560: what a wait on a pull request watches, from its argv alone: `gh pr view <n> --json <fields of
 * one kind>` (that kind) or `gh pr checks <n>` (its checks). Fields of several kinds, another command or
 * no number: undefined, and the round says the wait's own words instead.
 */
export function prWakeOf(argv: readonly string[] | undefined): PrWake | undefined {
  if (!argv || argv[0] !== "gh" || argv[1] !== "pr" || !/^\d+$/.test(argv[3] ?? "")) return undefined;
  const pr = `#${argv[3]}`;
  if (argv[2] === "checks") return { pr, what: "checks" };
  if (argv[2] !== "view") return undefined;
  const i = argv.indexOf("--json");
  const fields = i >= 0 ? (argv[i + 1] ?? "").split(",").map((f) => f.trim()).filter(Boolean) : [];
  const kinds = [...new Set(fields.map((f) => PR_FIELDS[f]).filter((k): k is PrWake["what"] => !!k))];
  return kinds.length === 1 ? { pr, what: kinds[0]! } : undefined;
}
