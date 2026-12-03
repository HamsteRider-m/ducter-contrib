import { randomBytes, randomUUID } from "node:crypto";
import { docAsk, pathUnder, tailLines, lookStepOf, HARNESS_IDS, HARNESSES as HARNESS_INFO, accountKey, moreAccounts, harnessName, isImage, kindWords, sizeWords, type MediaRef, type FileOpenError, type Attention, type Bodies, type BranchChanges, type CantStart, type Delivery, type EvidenceRef, type FolderChanges, type FolderSummary, type HeldMsg, type UndoConfirm, type LogEvent, type MoveRefused, type MoveWhy, type Place, type Question, type Residency, type TaskCard, type TaskNeeds, type WhereAsk } from "@ducter/protocol";
import { UNTRUSTED_ENV, untrustedEnvValue, untrustedOf } from "@ducter/protocol/src/untrusted.ts";
import type { CoreApi, HarnessEvent, HarnessPort, HarnessSession, MoveBehind, Runner, SendFile, SendImage, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { ADOPTED, APPS_HEADING, handedNote, outsideOver, NUDGE, backgroundEnded, type BackgroundEnd, PRECOMPACT_NOTE, REOPENED, RESUME_AFTER_RESTART, ON_ANOTHER_ACCOUNT, SAVE_BEFORE_COMPACT, afterCompaction, briefTurn, knownTurn, recalledFacts, othersTurn, OTHERS_MAX, handedBack, handedOver, kickoff, movedOver, noCopyAnswer, seedThen, startedAfresh, freshRound, freshRoundAfter, taskBrief, type CarryOver } from "./brief.ts";
import { HARNESS_FACTS, resolveModel, resolveWindows, saveBeforeAt } from "@ducter/protocol/src/harness-facts.ts";
import { createOarHarnessPort, INVENTORY_MS } from "./oar.ts";
import { compositeHarnessPort, type AcpAgentsPort } from "./acp-harness.ts";
import type { AcpPermission } from "@ducter/protocol/src/acp.ts";
import { cwdOf, expandHome, moveProblem, planMove, planPlace, provisionPlace, startProblem, type ResolvedPlace } from "./places.ts";
import { RESUME_OPEN_MS, slowOpen } from "./open-wait.ts";
import { TIDY_DROPPED_MS, TIDY_FINISHED_MS, copyVerdict, taskVerdict, type CopyFacts, type TaskTidyFacts, type TidyPlan, type TidyRow, type TidyVerdict, type TidyWhy, type TidyWindows } from "@ducter/protocol/src/tidy.ts";
import { browserSidecar, codexComputerBrief, computerUseGuard, type BrowserGuardHit, type BrowserOptions, type BrowserSidecar, type BrowserTool, type SidecarInput } from "./browser.ts";
import { checkEvidence } from "./evidence.ts";
import { PREVIEW_MAX, preview } from "./normalize.ts";
import { archiveWorktree, copyFacts, branchChanges, mergeTaskBranch, openDraftPr, pushForMove, remoteBranchAt, type ActionResult, type PrOptions } from "./integrate.ts";
import { branchRules, nameBranch } from "./branch-name.ts";
import { DEVICE_BACK, DeviceOfflineError, deviceOf, isOffline, localFolderOps, remoteOps, type PlaceOps } from "./remote.ts";
import { createFolderStore, type CantKeep } from "./folder.ts";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { existsSync } from "node:fs";
import { readShown, shownCode } from "./shown.ts";
import { limitHit, mergeLimits, type FailedOutcome } from "./limit-hit.ts";
import { carrySession } from "./account-carry.ts";
import { accountHome } from "@ducter/protocol/src/accounts.ts";
import { wbHost, WbFail } from "./workbench.ts";
import { userEditsNote } from "./brief.ts";
import { MEM_PLUGIN_IDS } from "@ducter/protocol/src/mem-plugins.ts";
import { fill, words, type LangTag } from "@ducter/protocol/src/lang.ts";
import { directTurn, withDirectNote } from "./direct.ts";
import { slashKeepsFirst } from "./slash-first.ts";
import { questionFor, turnEndAttention } from "@ducter/protocol/src/turn-end.ts";

/** task_state reason for a task whose worker dropped; clients render it as "<device> 连不上 / Can't reach <device>". */
export const unreachableReason = (device: string) => `device:unreachable:${device}`;
/** #309: a worker's scratch cwd names its data folder (`<dataDir>/scratch/<taskId>`). */
function dataDirFromCwd(cwd: string, taskId: string): string | undefined {
  const m = new RegExp(`^(.*)[\\/]scratch[\\/]${taskId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`).exec(cwd);
  return m?.[1];
}

/** D157: a task waits for a computer that said it was going to sleep: 在等 · MacBook 睡着了. */
export const asleepReason = (device: string) => `device:asleep:${device}`;
/** D538: heavy work waits for room on that computer (its memory free, its heavy tasks under its share). */
export const roomReason = (device: string) => `device:room:${device}`;
/** D538: how often a task waiting for room looks again. */
export const ROOM_LOOK_MS = 15_000;

type HarnessId = SessionSpec["harness"];
// Who said words to a task the runner sends (never "agent": that is a subagent's own record, D813).
type From = Exclude<NonNullable<Bodies["task_event"]["from"]>, "agent">;
const HARNESSES: readonly HarnessId[] = HARNESS_IDS;

export interface RunnerOptions {
  harness?: HarnessPort; // default: OAR beside the person's ACP agent plugins
  /** issue #343: the installed ACP agent plugins (kind `agent`); absent: OAR only. */
  agents?: AcpAgentsPort;
  /** D394: a task's own round runs in a fresh session once the last one compacted (default on). */
  freshRounds?: boolean;
  /** D538: how often a task waiting for room looks again (tests). */
  roomLookMs?: number;
  /** D-PENDING: where the person's own sign-in of an agent keeps its sessions (tests: a scratch folder; default the agent's usual folder). */
  accountHome?: (harness: string, slot: number | undefined) => string | undefined;
  /** D-PENDING, tests: how a session file is carried between account folders (default account-carry.ts). */
  carry?: typeof carrySession;
  defaultHarness?: HarnessId;
  defaultModel?: string; // default env DUCTER_TASK_MODEL; else the harness default
  gh?: string; // GitHub CLI binary (tests)
  isolateUserConfig?: boolean; // tasks keep the user's own harness setup by default (system.md)
  partnerName?: string; // default core.persona.name
  newId?: () => string;
  now?: () => Date;
  browser?: BrowserOptions; // browser places: env gate and test seams
  taskModel?: string; // default model when the partner passes none (default env DUCTER_TASK_MODEL)
  /** How long a worker may be gone before its working tasks show as waiting (D52: 2 min). */
  offlineGraceMs?: number;
  /**
   * How long an idle session stays warm before it is parked: the harness process is closed and
   * the next input resumes it by session id (focus-window-states: warm -> parked, 15 min).
   * Without it every task that ever ran kept its harness process until the main restarted.
   * 0 = never park. Default env DUCTER_PARK_IDLE_MS, else 15 min.
   */
  parkIdleMs?: number;
  /**
   * The archive horizon: a finished task idle this long is archived (focus-window-states,
   * default 3 days, D514; env DUCTER_ARCHIVE_IDLE_MS). 0 = never. Checked at start and every
   * archiveSweepMs (default 1 h).
   */
  archiveIdleMs?: number;
  /** D514: how long a dropped task keeps its working copy for Undo (default 7 days; env DUCTER_DROP_UNDO_MS). */
  dropUndoMs?: number;
  archiveSweepMs?: number;
  /**
   * D266: after a turn ended without a report while background work ran, how long the last
   * background task's end waits for the harness's own follow-up turn before the report nudge
   * goes (Claude Code starts one when a background task ends). Default 60 s.
   */
  backgroundSettleMs?: number;
  /**
   * D266: a background task the harness says nothing more about for this long stops holding the
   * session open (a shell that never ends must not pin a harness process forever). Default 12 h;
   * env DUCTER_BACKGROUND_CEILING_MS.
   */
  backgroundCeilingMs?: number;
}

/** Runner plus test/ops helpers that are not part of the contract. */
export interface RunnerExt extends Runner {
  /** D206: copies the files a report shows into the home's media (report_to_main `show`). */
  shown(taskId: string, paths: string[]): Promise<{ media: MediaRef[]; refused: string[]; evidenceDir?: string }>;
  /** Resolves when the task's session is started and its first turn sent (or provisioning failed). */
  whenStarted(taskId: string): Promise<void>;
  /** Native session id of a task (for resume), if started. */
  sessionId(taskId: string): string | undefined;
  /** Resume (or start) the session of a finished or dropped task and tell it to carry on. */
  reopen(taskId: string): Promise<{ delivered: Delivery }>;
  undrop(taskId: string): Promise<ActionResult>;
  merge(taskId: string): Promise<ActionResult>;
  openPr(taskId: string, pr?: PrOptions): Promise<ActionResult>;
  /** D780: push the task's own branch (never the base, never --force), as Ducter. */
  pushBranch(taskId: string): Promise<ActionResult>;
  /** What the task's branch holds that its base doesn't; undefined when not a repo task or unknown. */
  branchChanges(taskId: string): Promise<BranchChanges | undefined>;
  /** A done report's evidence with `check` set where it can be checked here (evidence.ts); a worker's task: unchecked. */
  checkEvidence(taskId: string, evidence: EvidenceRef[]): Promise<EvidenceRef[]>;
  /** Archives finished tasks idle past the archive horizon now; returns their ids (the timer runs it too). */
  sweepArchive(): Promise<string[]>;
  /** D514: what the tidy would do with every copy now; changes nothing. */
  tidyPlan(): Promise<TidyPlan>;
  /** D142: a non-git folder task's changes against the copy kept before it wrote. */
  folderChanges(taskId: string, opts?: { files?: boolean }): Promise<FolderChanges | undefined>;
  /** D142: the task reported done or failed: its 7 days start, and what it changed (for the report). */
  folderReport(taskId: string): Promise<FolderSummary | undefined>;
  undoFolder(taskId: string, opts?: { path?: string; force?: boolean }): Promise<{ ok: boolean; message: string; confirm?: UndoConfirm }>;
  keepFolder(taskId: string): Promise<{ ok: boolean; message: string }>;
  /** Alias of dispose, called by main on shutdown. */
  stop(): Promise<void>;
  /** Close all sessions and stop listening. */
  dispose(): Promise<void>;
}

/** What starting a task needs once its place is ready (open, or a computer that came back). */
/** D168: how long a task's first turn waits for its memories (a Cloud search takes ~4 s). */
const RECALL_MS = 6_000;
/** D339: how long words wait for a stopped turn's end before they go anyway. */
const STOP_SETTLE_MS = 15_000;
/** D282: how much of a task's own history a switch to another agent carries (the rest is in the Log). */
const CARRY_CHECKPOINTS = 6;
/** D394: the agents whose rounds start afresh (research/158); pi keeps its one session. */
const FRESH_ROUND_HARNESSES = new Set(["codex", "claude-code"]);
/** D394: a rest this long outlives any prompt cache (Anthropic's 5 min or 1 h, OpenAI's minutes): resuming saves nothing. */
const FRESH_AFTER_REST_MS = 30 * 60_000;
const CARRY_SAID = 5;
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + "…");

interface StartCtx {
  body: Bodies["task_open"];
  later: boolean;
  briefIn: string | Promise<string>;
  /** D206: the pictures an early brief carries, settled with it. */
  mediaIn?: Promise<MediaRef[]>;
  title: string;
  persona: string;
  partnerName: string;
  /** D415: words said to a task that never started: they go with its first turn, after the brief. */
  then?: string;
}

interface TaskRt {
  id: string;
  persona: string;
  /** D472: a start again is under way (its place asked, its launch not settled): a second 再试一次 is the same one. */
  restarting?: boolean;
  card: TaskCard;
  /** #309: the Ducter data folder on the computer that holds the working copy. */
  dataDir?: string;
  /** What a session starts with: `base` plus the browser's parts (withBrowser), rebuilt in startSession. */
  spec: SessionSpec;
  /** The spec without any browser parts: who does it, the brief, the place's cwd. */
  base: SessionSpec;
  session?: HarnessSession;
  /**
   * D549: the agent's own words when its process ended before it did anything (no turn, no
   * words, no tool): what the card says ("Claude Code exited as it started: … root …"), never
   * the TypeError a send to the gone session would throw.
   */
  exitedEarly?: string;
  /** D549: its first start (open, restart) is under way: an early exit is that start's failure. */
  launching?: boolean;
  sessionId?: string;
  loggedSessionId?: string;
  /** Moved to another agent (D89) and no session there yet: the harness it came from. */
  handedFrom?: string;
  /** D282: each agent's last native session on this task, in this place: switching back resumes it. */
  past?: Record<string, string>;
  /**
   * D778 (fencing): how many times the task moved to another agent or computer (its `switched`
   * steps in the Log). A session's MCP token carries the number it started under; a call from an
   * older one (a worker back with the session it had before the move) is refused, said once.
   */
  gen?: number;
  /** The generations whose late calls were already said in the steps (once each). */
  fencedSaid?: Set<number>;
  /** D282: switched back to an agent whose own session resumes: its first turn says what happened since. */
  backFrom?: string;
  /** D282: the model or effort changed mid-turn: the session reopens (resumed) before the next turn. */
  retune?: boolean;
  /** The archive horizon kept its worktree (leftovers) at this card updatedAt: don't retry until it changes. */
  archiveKeptAt?: string;
  running: boolean; // our view: a turn is in flight
  reportedThisTurn: boolean;
  /** D394: this turn armed a wait of the task's own that is still armed: it rests, owing no report. */
  restsThisTurn?: Set<string>;
  nudged: boolean;
  stallNoted: boolean;
  /** D585: this turn was opened by the person's own words in the task; `before` is where the card stood. */
  personTurn?: { before: Attention };
  /** D585: where the card stood when the person's words came (send), for the turn they open. */
  askedFrom?: Attention;
  /** D477: what the agent did, as facts for whoever judges a stop (tool calls ended, its last words). */
  toolCalls?: number;
  lastWords?: string;
  interruptRequested?: boolean; // the user stopped the current turn
  /**
   * D339: a turn being stopped (an interrupt sent while it worked, its end not yet in): words sent
   * meanwhile wait here and become the next turn once it has ended. Steered or queued into a turn
   * that is ending, they were lost or ran as a turn the runner didn't know of (a phone's Stop: its
   * note to the task, and the person's next words, got no answer).
   */
  stopping?: { since: number; words: { text: string; from: From; clientId?: string; media?: MediaRef[] }[]; timer?: ReturnType<typeof setTimeout> };
  dropped: boolean;
  attention: Attention;
  residency: Residency;
  started: Promise<void>;
  sidecar?: BrowserSidecar; // browser place
  guard?: (tool: BrowserTool) => BrowserGuardHit | undefined; // Codex Computer Use outside a browser place (D130)
  sidecarInput?: SidecarInput; // what built it (a native browser that says no is rebuilt on cua-driver)
  retired?: HarnessSession; // a session closed on purpose mid-turn: its late events are ignored
  ops: PlaceOps; // where the place lives: this machine or a worker (remote.ts)
  resumeOnBack?: boolean; // its worker dropped mid-work: resume when the worker is back
  offlineTimer?: ReturnType<typeof setTimeout>;
  parkTimer?: ReturnType<typeof setTimeout>;
  offlineOff?: () => void;
  /** D293: when its worker's socket dropped while the worker keeps the session (its grace). */
  awaySince?: number;
  /** D293: the reconnecting note was said for this drop (so "back" is said too). */
  awaySaid?: boolean;
  awayFrom?: Residency;
  /**
   * D266: the harness's own background work in this session (its background shells, Monitor,
   * background subagents), by its task id: what it is and when the harness last said anything
   * of it. Counted from the events, so a worker's session counts the same.
   */
  bg?: Map<string, { what?: string; seen: number }>;
  /** D266: a turn ended without a report while background work ran: the nudge waits for it. */
  bgOwed?: boolean;
  /** D515: background jobs that ended since the last turn, what the wake turn says. */
  bgDone?: BackgroundEnd[];
  /** D521: the jobs the person asked to stop from Ducter (their end says who stopped them). */
  bgStopping?: Set<string>;
  bgSettle?: ReturnType<typeof setTimeout>;
  /** D266: merged while background work ran: archived once it ends. */
  archiveWhenQuiet?: Place;
  // D135: the harness compacted this many times; asked to save before the next one; what the
  // next turn starts with (the save ask, the brief and progress again after a compaction).
  compactions: number;
  /** D394: the compaction count when the task's last round began, and whether the next one starts afresh. */
  roundFrom?: number;
  roundArmedAt?: number;
  freshRound?: boolean;
  /** D593: the seed of a Keep's fresh round goes after its wake (what the person asks now comes first). */
  seedAfter?: boolean;
  /** D394: the next session is a round's fresh start (its seed says so, not "couldn't be resumed"). */
  roundSeed?: boolean;
  /** D297: the account's limits as this session said them last (a limit hit reads its reset here). */
  limitsSeen?: HarnessEvent["limits"];
  saveAsked: boolean;
  /**
   * #363: the person's answer (a Go, a reply on the card) that couldn't reach this task: its words
   * and the seq they were logged at. It is still their answer: it goes first with the next words
   * that reach the task (a retry, the partner's line after a switch, the computer back), and a
   * `carried` line marks it delivered then.
   */
  owed: { text: string; seq: number }[];
  prefix: string[];
  /** D325: the person's words held for after this turn, in order (logged whole as task_held). */
  held: HeldMsg[];
  /** D325: steers sent and not yet seen by the agent: the seq of the words logged, the words, and
   *  the input id OAR carried (the agent's echo names it where it keeps one). */
  steers: { seq: number; text: string; id: string }[];
  context?: number; // the harness's last context reading
  /** D288: the window the harness reads against; the last reading logged for the meter; the
   *  first reading after a compaction is owed (its size after); a /compact asked mid-turn. */
  window?: number;
  loggedContext?: number;
  afterOwed?: boolean;
  compactAfterTurn?: boolean;
  /** D288: this turn is the person's own Compact now on Claude Code (`/compact` typed as a turn):
   *  it owes no report, so no nudge after it, and a finished task stays finished (live run,
   *  research/108: the nudge made a done task redo its work and the partner say it again). */
  compactTurn?: boolean;
  /** D142: the folder couldn't be copied; the task asked first. text: the turn held until the answer. */
  gated?: { text: string };
  /** D142: the user let it change the folder without a copy. */
  direct?: boolean;
  lang?: LangTag; // the language the user reads its reports in (D292: any tag)
  /** D157: waiting for its computer (asleep or can't be reached) before it ever started. */
  waiting?: StartCtx;
  /** D538: it waits for room on its computer: the look that starts it when there is. */
  roomTimer?: ReturnType<typeof setInterval>;
  /** D157: the user moved it to another computer; its next session starts with movedOver. */
  movedFrom?: { from: string; to: string; repo: boolean; /** D505: Ducter moved it for the person's sign-in there. */ signIn?: { site: string; uses: "chrome" | "ducter"; always?: boolean } };
  /** D299: carried on from a session the person ran outside Ducter, by another agent: its first session starts with outsideOver. */
  outsideOver?: boolean;
  /** D809: what a handed-over session left for any new session of it: its own compaction summary, its standing goal. */
  outsideSeed?: { summary?: string; ongoing?: string };
}

/** The turn after a browser driver switch (D130): same task, now on Ducter's own browser. */
export const SWITCHED_TO_CUA =
  "Claude in Chrome is not connected, so Ducter moved you to its own browser: the `browser` MCP server, as \"Your browser\" in your instructions now describes. Do not use the Claude in Chrome tools again. Carry on with the task from where you were.";

/** D282: a slash command in the task's composer that Ducter itself runs. */
export type Slash = { cmd: "model"; arg: string } | { cmd: "effort"; arg: string } | { cmd: "compact" };

/**
 * D282: which of the person's slash commands Ducter runs, by agent. `/model <name>` and
 * `/effort <level>` everywhere (Ducter's in-place switch, so the card stays true and the meaning
 * is the same on every agent); a bare `/compact` on Codex, whose app-server takes no slash
 * commands (its compaction is OAR's). Everything else, Claude Code's own `/compact`, `/review`,
 * `/context`, the person's commands and skills among them, goes to the agent as typed (Claude
 * Code runs them headless: research/92 §4).
 */
export function slashOf(text: string, harness: string): Slash | undefined {
  const m = /^\/(model|effort|compact)(?:[ \t]+(\S+))?[ \t]*$/i.exec(text.trim());
  if (!m) return undefined;
  const cmd = m[1]!.toLowerCase();
  // D288: every agent but Claude Code (whose own /compact runs headless, instructions and all)
  // compacts through OAR's manual compaction (Codex thread/compact/start, pi its compact()).
  if (cmd === "compact") return !m[2] && harness !== "claude-code" ? { cmd: "compact" } : undefined;
  return m[2] ? { cmd: cmd as "model" | "effort", arg: m[2] } : undefined;
}

/**
 * A task's spec with its browser's parts (D62, D126, D130): the browser brief (its Go, untrusted
 * page and own-window rules), the cua-driver sidecar, and per harness a setup that leaves the
 * user's own config out: Claude Code `exclude`, its own built-ins kept but the two that start
 * agents (D240); Codex the clean setup that keeps its own browser and Computer Use plugins (its
 * subagents off, D240); pi its clean flags (its project's own AGENTS.md kept, D241); DeepSeek
 * Harness a home of Ducter's for the task, its own tools kept (D241). Every Codex task without
 * Codex's own browser gets the Computer Use rules (its Computer Use stays on).
 */
export function withBrowser(base: SessionSpec, sc: BrowserSidecar | undefined, partnerName: string): SessionSpec {
  const spec: SessionSpec = { ...base, mcp: [...base.mcp] };
  const h = spec.harness;
  if (sc) {
    spec.appendSystemPrompt = (spec.appendSystemPrompt ?? "") + sc.brief;
    if (sc.mcp) spec.mcp.push(sc.mcp);
    if (h === "claude-code") Object.assign(spec, sc.claude);
    if (h === "codex" || h === "deepseek-harness") spec.userConfiguration = "exclude";
    if (h === "pi") spec.isolateUserConfig = true;
  }
  if (h === "codex" && sc?.driver !== "native" && sc?.driver !== "ducter") spec.appendSystemPrompt = (spec.appendSystemPrompt ?? "") + codexComputerBrief(partnerName, !!base.appendSystemPrompt?.includes(APPS_HEADING));
  return spec;
}

/**
 * D157: the place on the computer the ranking picked. A repo or a folder stays on its own computer;
 * work that browses gets a browser place there (its profile kept); anything else a place-less one.
 */
export function placeOn(p: Place | undefined, device: string, needs?: TaskNeeds): Place {
  if (p?.kind === "repo" || p?.kind === "folder") return p;
  if (p?.kind === "browser" || needs?.browse || needs?.signedIn) return { kind: "browser", device, profile: p?.kind === "browser" ? p.profile : "default" };
  return { kind: "none", device };
}

/** D142: the ask before a task changes a folder Ducter couldn't copy (a report from the runner). */
const WRITE_WORDS = {
  zh: {
    where: {
      cloud: "这个文件夹在{detail}里同步",
      network: "这个文件夹在网络盘上",
      external: "这个文件夹在外接硬盘上",
      too_big: "这个文件夹太大了{detail}",
      missing: "这个文件夹找不到了",
      copy_failed: "这个文件夹复制不了",
      holds_ducter: "这个文件夹里装着 Ducter 自己的数据",
    },
    cloudNone: "网盘",
    cloudDetail: " {detail} ",
    bigDetail: "（{detail}）",
    summary: "动手之前先问你：{where}，没法先留一份，改了就改不回去。",
    question: "直接改这个文件夹里的文件吗？改完没法改回去。",
  },
  en: {
    where: {
      cloud: "this folder syncs with {detail}",
      network: "this folder is on a network drive",
      external: "this folder is on an external drive",
      too_big: "this folder is too big to copy{detail}",
      missing: "the folder isn't there",
      copy_failed: "the folder couldn't be copied",
      holds_ducter: "this folder holds Ducter's own data",
    },
    cloudNone: "a cloud drive",
    cloudDetail: "{detail}",
    bigDetail: " ({detail})",
    summary: "Before changing anything: {where}, so Ducter can't keep a copy to undo with. Changes made there can't be undone.",
    question: "Change the files in this folder directly, with no way to undo?",
  },
};
export function askBeforeWriting(why: CantKeep, detail: string | undefined, lang: LangTag | undefined): { summary: string; question: string } {
  const w = words(WRITE_WORDS, lang);
  const d = why === "cloud" ? (detail ? fill(w.cloudDetail, { detail }) : w.cloudNone) : why === "too_big" && detail ? fill(w.bigDetail, { detail }) : "";
  return { summary: fill(w.summary, { where: fill(w.where[why], { detail: d }) }), question: w.question };
}

/** D157: the where ask's one line (askWhere). */
const WHERE_WORDS = {
  zh: {
    pin: "{agent} 只在 {dev} 上，它现在连不上。等它，还是换个来做？",
    asleep: "{dev} 睡着了。等它醒了{chrome}做，还是现在在 {other} 上做？",
    chrome: "用你的 Chrome ",
  },
  en: {
    pin: "{agent} is only on {dev}, and it can't be reached. Wait, or have someone else do it?",
    asleep: "{dev} is asleep. Wait{chrome}, or do it on {other} now?",
    chrome: " and use your Chrome there",
  },
};

const FINISHED: Attention[] = ["done_claimed", "done", "failed", "dropped"];
/** D585: where a card goes back to after the person's own turn in the task ends with no report. */
const BACK_AFTER_ASKED = new Set<Attention>(["done", "done_claimed", "failed", "blocked", "needs_you"]);
/** D515: how long an agent that takes no turn of its own after background work ends is left before the wake (its events settle). */
const BG_WAKE_NOW_MS = 1500;

const REPORT_ATTENTION: Record<Bodies["report"]["state"], Attention> = {
  progress: "working",
  needs_input: "needs_you",
  blocked: "blocked",
  done: "done_claimed",
  failed: "failed",
};

export function shortId(): string {
  // 8 chars of base32-ish lowercase; collision-safe enough for one persona's task list.
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(8), (b) => alphabet[b % alphabet.length]).join("");
}

/**
 * #371: a repo's path carried to another computer when its origin isn't known: the home folder as
 * ~ (macOS, Linux and Windows homes alike), with / between its parts.
 */
export function portablePath(p: string): string {
  if (/^[A-Za-z]:[\\/]/.test(p)) return p.replace(/^[A-Za-z]:[\\/]Users[\\/][^\\/]+(?=[\\/]|$)/i, "~").replace(/\\/g, "/");
  return p.replace(/^\/(Users|home)\/[^/]+(?=\/|$)/, "~");
}

const sentence = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** #371: what a move from origin's copy of a branch leaves on the computer it leaves, in plain words. */
export function behindLine(b: MoveBehind): string {
  const sha = b.sha.slice(0, 7);
  const parts = [`${sentence(b.why)} Origin has ${b.branch} at ${sha}.`];
  if (b.unknown) parts.push(`${b.from} can't be reached, so whether it holds newer commits isn't known; anything newer stays on ${b.from}.`);
  if (b.ahead) parts.push(`${b.from} has commits on it after that which origin doesn't; they stay on ${b.from}.`);
  if (b.uncommitted) parts.push(`Its uncommitted changes stay on ${b.from} too.`);
  return parts.join(" ");
}

export function createRunner(core: CoreApi, opts: RunnerOptions = {}): RunnerExt {
  const oar = createOarHarnessPort({ dataDir: core.dataDir });
  const harness = opts.harness ?? (opts.agents ? compositeHarnessPort(oar, opts.agents) : oar);
  /** issue #343: an ACP agent plugin's own name for the card's who line ("" for a built-in). */
  const agentNameOf = (h: string) => opts.agents?.get(h)?.name.en ?? "";
  /** issue #343, D772: a person's own ACP agent can take the task: one of the home's (its
   *  plugin is here), or a worker's (its id, on a task placed there: the worker's own port launches
   *  it after its own checks, or says plainly why not). Never a built-in's id. */
  const acpAgentOn = (h: string, device?: string): boolean =>
    !!opts.agents?.get(h) || (!!device && device !== "local" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(h) && !(HARNESSES as readonly string[]).includes(h));
  // D151: a server's browser places run on Ducter's own browser, held by core.
  const browserOpts: BrowserOptions = { ...opts.browser, ...(opts.browser?.ducter ?? core.browser ? { ducter: opts.browser?.ducter ?? core.browser } : {}) };
  const now = opts.now ?? (() => new Date());
  const newId = opts.newId ?? shortId;
  const tasks = new Map<string, TaskRt>();
  // D778 (fencing): a call from a session the task moved on from (another agent or computer
  // took it: a worker back with the session it had, a closing process's last report) is refused,
  // and said once in the task's steps. The task's own session is never touched by it.
  core.mcp.setTaskFence?.((taskId, gen, tool) => {
    const t = tasks.get(taskId);
    if (!t || gen >= (t.gen ?? 0)) return undefined;
    if (!(t.fencedSaid ??= new Set()).has(gen)) {
      t.fencedSaid.add(gen);
      logEvent(t, { role: "system", from: "runner", text: `refused ${tool} from the session this task left when it moved`, raw: { fenced: { gen, now: t.gen, tool } } });
    }
    return "This session no longer does this task: it was moved to another agent or computer, which carries on with it. Nothing you send here reaches the user. Stop now and don't call Ducter's tools again.";
  });
  let disposed = false;
  const graceMs = opts.offlineGraceMs ?? Number(process.env.DUCTER_OFFLINE_GRACE_MS || 120_000);
  const freshRounds = opts.freshRounds ?? process.env.DUCTER_FRESH_ROUNDS !== "0";
  const parkMs = opts.parkIdleMs ?? Number(process.env.DUCTER_PARK_IDLE_MS || 15 * 60_000);
  // D514: a finished task's copy goes after 3 idle days, a dropped one's after Undo's 7 (protocol tidy.ts).
  const archiveIdleMs = opts.archiveIdleMs ?? Number(process.env.DUCTER_ARCHIVE_IDLE_MS ?? TIDY_FINISHED_MS);
  const windows: TidyWindows = { finishedMs: archiveIdleMs, droppedMs: opts.dropUndoMs ?? Number(process.env.DUCTER_DROP_UNDO_MS ?? TIDY_DROPPED_MS) };
  const bgSettleMs = opts.backgroundSettleMs ?? 60_000;
  const bgCeilingMs = opts.backgroundCeilingMs ?? Number(process.env.DUCTER_BACKGROUND_CEILING_MS || 12 * 3600_000);
  // D142: copies of non-git folders, kept 7 days after their task finished. Swept hourly.
  const folders = createFolderStore({ root: join(core.dataDir, "snapshots"), now: () => now().getTime() });
  const sweepFolders = () => {
    try {
      folders.sweep();
    } catch (err) {
      console.warn("[runner] folder sweep failed:", (err as Error).message);
    }
  };
  sweepFolders();
  // D214: the workbench for the tasks on this machine; what the user changed in each task's files
  // since its last turn, said to it with the next one.
  const bench = wbHost({ dataDir: core.dataDir, folders: { changes: (id, o) => folders.changes(id, o), undo: (id, o) => folders.undo(id, o) } });
  // D813: the sessions a task's agent ran in (its live one, the ones before a switch), newest
  // first; for a task the runner holds no state of, from its Log's "session started" lines.
  const agentSessions = (taskId: string, t: TaskRt | undefined): { harness: string; id: string }[] => {
    const out: { harness: string; id: string }[] = [];
    const add = (harness: string | undefined, id: string | undefined) => {
      if (harness && id && !out.some((x) => x.harness === harness && x.id === id)) out.push({ harness, id });
    };
    if (t) {
      add(t.base.harness, t.sessionId ?? t.loggedSessionId);
      for (const [h, id] of Object.entries(t.past ?? {})) add(h, id);
    }
    if (!out.length) {
      const evs = core.log.read({ stream: stream(taskId), kinds: ["task_event"], limit: 50_000 });
      for (let i = evs.length - 1; i >= 0; i--) {
        const raw = (evs[i]!.body as Bodies["task_event"]).raw as { sessionId?: unknown; harness?: unknown } | undefined;
        if (typeof raw?.sessionId === "string") add(typeof raw.harness === "string" ? raw.harness : core.tasks.get(taskId)?.harness, raw.sessionId);
      }
    }
    return out;
  };
  const userEdits = new Map<string, Map<string, "edited" | "reverted">>();
  // #295: what the user changed goes after a /command they typed, so the command stays first.
  const takeEdits = (taskId: string, text: string): string => {
    const e = userEdits.get(taskId);
    if (!e?.size) return text;
    userEdits.delete(taskId);
    return slashKeepsFirst(text, userEditsNote([...e].map(([path, how]) => ({ path, how }))));
  };
  const folderTimer = setInterval(sweepFolders, 60 * 60_000);
  (folderTimer as { unref?: () => void }).unref?.();
  const localOps: PlaceOps = {
    plan: (place, id, title, move) => (move ? planMove(place!, id, title, core.dataDir, move) : planPlace(place, id, title, core.dataDir)),
    provision: (r) => provisionPlace(r),
    harness,
    merge: (place) => mergeTaskBranch(place),
    push: (place) => pushForMove(place),
    remoteBranch: (place, branch) => remoteBranchAt(place, branch),
    openPr: (place, pr) => openDraftPr(place, { gh: opts.gh, ...pr }),
    changes: (place) => branchChanges(place),
    archive: (place, o) => archiveWorktree(place, core.dataDir, o),
    copyFacts: (place) => copyFacts(place, core.dataDir),
    branchRules: async (place) => (place.kind === "repo" ? branchRules(expandHome(place.repoPath)) : undefined),
    folder: localFolderOps(folders),
    shown: async (a) => readShown(a, { dataDir: core.dataDir }),
    wb: (a) => bench.op(a),
  };
  /** D157: a browser place's browser, on the computer the place is on (a worker builds its own). */
  const sidecarFor = async (ops: PlaceOps, input: SidecarInput): Promise<BrowserSidecar | undefined> =>
    input.place.kind !== "browser" ? undefined : ops.device && ops.browser ? ops.browser(input) : browserSidecar(input, browserOpts);

  /** A paired worker's ops when the place names one; any other name (e.g. "mac") is this machine. */
  /** The computer a task's place is on, as #386's carry names it (undefined: the home). */
  const devOf = (ops: PlaceOps) => (ops.device ? { id: ops.device.id, name: ops.device.name } : undefined);

  /** D807: a place names its computer by id; a name a caller passed becomes that computer's id. */
  function byId<P extends Place | undefined>(place: P): P {
    const d = deviceOf(place);
    const id = d ? idOfWorker(d) : undefined;
    return id && id !== d ? ({ ...place, device: id } as P) : place;
  }
  /** The id of the worker a device word names, when that id reaches the same worker. */
  function idOfWorker(device: string): string | undefined {
    const id = core.workers?.link(device)?.id;
    return id && core.workers?.link(id)?.id === id ? id : undefined;
  }

  function opsFor(place: Place | undefined): PlaceOps {
    const device = deviceOf(place);
    const link = device ? core.workers?.link(device) : undefined;
    return link ? remoteOps(link, { ...(browserOpts.ducter ? { ducter: browserOpts.ducter } : {}) }) : localOps;
  }

  const unsubscribe = core.log.subscribe((e: LogEvent) => {
    if (e.kind === "bridge_msg") {
      // D448: a turn that ends waiting for another agent's answer to its agent_message (the card
      // up, or the message gone) has said what comes next: no nudge for a report. The answer is its next turn.
      const b = e.body as Bodies["bridge_msg"];
      const t = b.direction === "out" && b.by === "task" && b.taskId ? tasks.get(b.taskId) : undefined;
      if (t?.running && b.opId && (b.state === "pending" || b.state === "sending" || b.state === "sent")) (t.restsThisTurn ??= new Set()).add(`bm:${b.opId}`);
      return;
    }
    if (e.kind === "waiter") {
      // D394: a turn that ends resting on its own wait (wait_for) has said what comes next: a
      // round that found nothing new owes no report, so it is never nudged into "nothing new".
      const w = e.body as Bodies["waiter"];
      const t = w.taskId ? tasks.get(w.taskId) : undefined;
      if (!t) return;
      if (w.state === "armed" && t.running) (t.restsThisTurn ??= new Set()).add(w.waiterId);
      if (w.state === "armed" && w.wakes === "task") t.roundArmedAt = Date.parse(e.ts);
      else if (w.state !== "armed") t.restsThisTurn?.delete(w.waiterId);
      // D394: the task's own round is due. After a long rest (the agent's prompt cache is long
      // cold, so resuming re-reads every earlier round at full price) or once its session
      // compacted since the last round began, the round starts in a fresh session from the brief
      // and its latest saved progress, not the long one (research/158).
      if (w.state === "fired" && w.wakes === "task" && !w.limit) {
        const rested = w.at && t.roundArmedAt ? Date.parse(w.at) - t.roundArmedAt : 0;
        if (freshRounds && FRESH_ROUND_HARNESSES.has(t.base.harness) && (rested >= FRESH_AFTER_REST_MS || t.compactions > (t.roundFrom ?? 0))) t.freshRound = true;
        t.roundFrom = t.compactions;
      }
      return;
    }
    if (e.kind === "task_event") {
      // D437: the report went to another AI's look first (core logs it after): it was reported.
      const look = lookStepOf((e.body as { taskId: string; raw?: unknown }).raw);
      const t = look && (look.phase === "looking" || look.phase === "checking") ? tasks.get((e.body as { taskId: string }).taskId) : undefined;
      if (t) t.reportedThisTurn = true;
      return;
    }
    if (e.kind !== "report") return;
    const body = e.body as Bodies["report"];
    const t = tasks.get(body.taskId);
    if (!t) return;
    t.reportedThisTurn = true;
    t.attention = REPORT_ATTENTION[body.state] ?? t.attention;
  });

  const stream = (id: string) => `task:${id}`;
  const taskWindows = () => (core.settings?.get().windows ?? resolveWindows(undefined, process.env).windows).tasks;

  function setState(t: TaskRt, attention: Attention, residency: Residency, reason?: string, waitsFor?: string) {
    if (t.attention === attention && t.residency === residency && !reason && !waitsFor) return;
    t.attention = attention;
    t.residency = residency;
    core.tasks.setState(t.id, attention, residency, reason, undefined, waitsFor);
  }

  /** D415: its agent never started (it failed first): no session id ever, not carried from another. */
  function neverStarted(t: TaskRt): boolean {
    return !t.sessionId && !t.handedFrom && !Object.keys(t.past ?? {}).length && !t.outsideOver;
  }

  /** Attention as core sees it (reports/decisions may have moved it), else our own view. */
  function currentAttention(t: TaskRt): Attention {
    return core.tasks.get(t.id)?.attention ?? t.attention;
  }

  function logEvent(t: TaskRt, ev: Omit<Bodies["task_event"], "taskId">) {
    // D778 (fencing): a move to another agent or computer starts a new session generation.
    if ((ev.raw as { switched?: unknown } | undefined)?.switched) t.gen = (t.gen ?? 0) + 1;
    return core.log.append({ persona: t.persona, stream: stream(t.id), origin: "task", kind: "task_event", body: { taskId: t.id, ...ev } });
  }

  function isBusy(t: TaskRt): boolean {
    const s = t.session;
    if (s) {
      try {
        return Boolean(s.busy());
      } catch {
        /* fall through */
      }
    }
    return t.running;
  }

  /**
   * D266: the harness's background work still running in this session. A task the harness has
   * said nothing of for bgCeilingMs stops counting (said once in the task's log): a background
   * job that never ends must not keep a harness process forever.
   */
  function bgLive(t: TaskRt): number {
    if (!t.bg?.size) return 0;
    const at = now().getTime();
    for (const [id, b] of t.bg)
      if (bgCeilingMs > 0 && at - b.seen >= bgCeilingMs) {
        t.bg.delete(id);
        logEvent(t, { role: "system", from: "runner", text: `background work quiet for ${Math.round(bgCeilingMs / 3600_000)} h${b.what ? ` (${b.what})` : ""}; no longer keeping the session open for it`, raw: { backgroundCeiling: true, bgId: id, ...(b.what ? { bgWhat: b.what } : {}) } });
      }
    return t.bg.size;
  }

  /** D266: one background report from the harness (normalize.ts): counted, logged as a step. */
  function onBackground(t: TaskRt, ev: HarnessEvent) {
    const b = (ev.raw as { background?: { id?: string; act?: string; what?: string; type?: string; tool?: string; stop?: boolean } & Omit<BackgroundEnd, "act" | "what"> }).background;
    if (!b?.id) return;
    const wasLive = bgLive(t);
    if (b.act === "started") (t.bg ??= new Map()).set(b.id, { ...(b.what ? { what: b.what } : {}), seen: now().getTime() });
    else if (t.bg?.delete(b.id)) {
      // D515: what ended, for the wake turn (its output's tail, the harness's summary or output file).
      const end: BackgroundEnd = { act: b.act === "failed" ? "failed" : b.act === "stopped" ? "stopped" : "ended", ...(b.what ? { what: b.what } : {}) };
      if (typeof b.exitCode === "number") end.exitCode = b.exitCode;
      for (const k of ["output", "summary", "outputFile"] as const) if (typeof b[k] === "string" && b[k]) end[k] = b[k];
      if (end.act === "stopped" && t.bgStopping?.has(b.id)) end.by = "person";
      (t.bgDone ??= []).push(end);
    }
    const by = b.act !== "started" && t.bgStopping?.delete(b.id) && b.act === "stopped" ? "person" : undefined;
    // D521: logged with its id, the tool that started it, whether it can be stopped and its output's
    // tail, so core folds the task's background list from the Log (protocol background.ts).
    const said = typeof b.output === "string" && b.output.trim() ? { output: tailLines(b.output) } : typeof b.summary === "string" && b.summary.trim() ? { summary: b.summary.slice(0, 500) } : {};
    logEvent(t, { role: "system", text: preview(ev.text ?? "", 500), raw: { background: { id: b.id, act: b.act, ...(b.type ? { type: b.type } : {}), ...(b.tool ? { tool: b.tool } : {}), ...(b.what ? { what: b.what } : {}), ...(typeof b.exitCode === "number" ? { exitCode: b.exitCode } : {}), ...said, ...(b.stop ? { stop: true } : {}), ...(by ? { by } : {}) } } });
    const live = bgLive(t);
    if (live > 0 || wasLive === 0 || t.dropped || isBusy(t)) return;
    // The last one ended between turns: the session may idle and park again.
    if (t.archiveWhenQuiet) {
      const place = t.archiveWhenQuiet;
      t.archiveWhenQuiet = undefined;
      void archiveAfterMerge(t, place);
      return;
    }
    // D515: a finished task that owes nothing isn't woken for a job it left running.
    const wake = t.bgOwed || !FINISHED.includes(currentAttention(t));
    if (t.session) {
      setState(t, currentAttention(t), "warm");
      if (!wake) armPark(t); // a wake's turn (or the harness's own) parks it after
    }
    if (!wake) {
      t.bgDone = undefined;
      return;
    }
    // Claude Code starts a turn of its own when a background task ends; that turn's end decides
    // (a turn's end clears this timer). An agent that takes none (Codex's background terminals,
    // harness-facts `background.ownTurn`) is woken with what ended, at once; one not known to, after
    // bgSettleMs. The wake's own turn then decides as any turn's does (D515, research/222).
    const own = HARNESS_FACTS[t.spec.harness as HarnessId]?.background.value.ownTurn ?? "unknown";
    clearTimeout(t.bgSettle);
    t.bgSettle = setTimeout(
      () => {
        t.bgSettle = undefined;
        if (t.dropped || isBusy(t) || bgLive(t) > 0 || !t.session) return;
        t.bgOwed = false;
        const ends = t.bgDone ?? [];
        t.bgDone = undefined;
        void sendTurn(t, backgroundEnded(ends), "runner").catch((err) => logEvent(t, { role: "system", text: `background wake failed: ${preview(String(err), 500)}` }));
      },
      own === "no" ? Math.min(bgSettleMs, BG_WAKE_NOW_MS) : bgSettleMs,
    );
  }

  /** D394: the long session is let go (kept on disk, its id in the Log); the next turn seeds a new one. */
  async function startRoundAfresh(t: TaskRt) {
    t.freshRound = false;
    if (isBusy(t) || bgLive(t) > 0 || t.gated) return;
    const s = t.session;
    t.session = undefined;
    t.running = false;
    if (t.sessionId) (t.past ??= {})[t.base.harness] = t.sessionId;
    t.sessionId = undefined;
    t.handedFrom = t.backFrom = undefined;
    t.roundSeed = true;
    t.prefix = t.prefix.filter((p) => !p.startsWith("Your context was just compacted"));
    clearTimeout(t.parkTimer);
    logEvent(t, { role: "system", from: "runner", text: "a fresh session for this round", raw: { fresh: "round" } });
    if (s) await s.close().catch(() => {});
  }

  /** Idle and warm: park it after parkMs (the next input resumes it by session id). */
  function armPark(t: TaskRt) {
    clearTimeout(t.parkTimer);
    t.parkTimer = undefined;
    if (!(parkMs > 0)) return;
    t.parkTimer = setTimeout(() => void park(t), parkMs);
  }
  async function park(t: TaskRt) {
    t.parkTimer = undefined;
    const s = t.session;
    // Only a session that can be resumed: without its id, closing it would lose the task.
    if (!s || !t.sessionId || t.dropped || isBusy(t)) return;
    // D266: closing it would kill its background shells and subagents with the process.
    if (bgLive(t) > 0 || t.bgSettle) return armPark(t);
    if (t.archiveWhenQuiet) {
      const place = t.archiveWhenQuiet;
      t.archiveWhenQuiet = undefined;
      return archiveAfterMerge(t, place);
    }
    t.session = undefined; // first: input arriving from now on resumes instead of using it
    t.running = false;
    setState(t, currentAttention(t), "parked");
    await s.close().catch(() => {});
  }

  // ---------- D142: a folder that isn't a git repo ----------
  const folderOf = (t: TaskRt): string | undefined => {
    const p = core.tasks.get(t.id)?.place ?? t.card.place;
    return p.kind === "folder" ? p.path : undefined;
  };

  /** Keep a copy of the folder before the task writes (once; a kept or undone one is taken
   *  again). Why it couldn't, or undefined when there is one (or the user said go without). */
  async function keepCopy(t: TaskRt): Promise<{ why: CantKeep; detail?: string } | undefined> {
    const f = folderOf(t);
    if (!f || t.direct) return undefined;
    try {
      const r = await t.ops.folder.prepare(t.id, f);
      if (r.ok) {
        if (r.fresh) logEvent(t, { role: "system", from: "runner", raw: { folder: { copy: r.method } } });
        return undefined;
      }
      return { why: r.why, ...(r.detail ? { detail: r.detail } : {}) };
    } catch (err) {
      if (isOffline(err)) throw err;
      return { why: "copy_failed", detail: preview(err instanceof Error ? err.message : String(err), 200) };
    }
  }

  /** The folder can't be copied: hold the turn and ask first, in a plain sentence (the partner
   *  says it in its own words). Hold is the default; Go or a reply sends the held turn (send). */
  function askFirst(t: TaskRt, cant: { why: CantKeep; detail?: string }, text: string) {
    t.gated = { text };
    t.running = false;
    const a = askBeforeWriting(cant.why, cant.detail, t.lang);
    logEvent(t, { role: "system", from: "runner", raw: { folder: { ask: cant.why, ...(cant.detail ? { detail: cant.detail } : {}) } } });
    core.log.append({
      persona: t.persona,
      stream: stream(t.id),
      origin: "task",
      kind: "report",
      body: { taskId: t.id, state: "needs_input", summary: a.summary, questions: [{ id: "folder", text: a.question, blocking: true, reversible: false }], evidence: [] },
    });
    setState(t, "needs_you", t.session ? "warm" : "parked");
  }

  /** issue #343: hold an ACP permission request as a question for the person (Go/Hold), never approve. */
  function askAcpPermission(t: TaskRt, p: import("@ducter/protocol/src/acp.ts").AcpPermission) {
    const names = p.options.map((o) => o.name).filter(Boolean);
    const text = [p.title, p.description, names.length ? names.join(" / ") : ""].filter(Boolean).join("\n");
    logEvent(t, { role: "system", from: "runner", text: `agent asks: ${p.title}`, raw: { acp: { permission: { title: p.title, ...(p.description ? { description: p.description } : {}), options: p.options.map((o) => o.kind) } } } });
    core.log.append({
      persona: t.persona,
      stream: stream(t.id),
      origin: "task",
      kind: "report",
      body: { taskId: t.id, state: "needs_input", summary: text, questions: [{ id: "acp-permission", text, blocking: true, reversible: false }], evidence: [] },
    });
    setState(t, "needs_you", t.session ? "warm" : "parked");
  }

  /** Returns false when the turn was held for the folder question (askFirst). */
  async function sendTurn(t: TaskRt, text: string, from: From, logged = false, media?: MediaRef[], conversation = false): Promise<boolean> {
    clearTimeout(t.parkTimer);
    if (folderOf(t) && !t.gated) {
      const cant = await keepCopy(t);
      if (cant) {
        if (!logged && from !== "runner") logInput(t, text, from, "turn", undefined, media, conversation);
        askFirst(t, cant, text);
        return false;
      }
    }
    // D585: who opened this turn. The person's own words make it a conversation with them: it owes
    // no report, and where the card stood comes back when it ends without one (onTurnEnd).
    if (from === "user") {
      // D645 (private research, 2026-11-27 §3.7, B4): needs_you is owed only while a question is open. After
      // the person answered on the card, the stale state is not restored: the turn ends stopped.
      // D712: the one rule (`questionFor`) decides what counts as an open question, so an offer and
      // an answered report cannot bring the card back to needs_you by two different paths.
      const c = core.tasks.get(t.id);
      const stillAsking = !!c && !!questionFor(c);
      const was = t.askedFrom ?? currentAttention(t);
      t.personTurn = { before: was === "needs_you" && !stillAsking ? "blocked" : was };
      directTurn.start(core, t.id);
    } else {
      t.personTurn = undefined;
      directTurn.end(core, t.id);
    }
    t.askedFrom = undefined;
    t.running = true;
    setState(t, t.compactTurn ? currentAttention(t) : "working", "hot");
    await deliver(t, text, "turn", from, logged, media, undefined, conversation);
    return true;
  }

  // clientId: the client's id for a user's task_send, so core can tell a resend from a new message.
  // conversation: the partner's own words in the conversation (task_send), the one partner input
  // that may answer the person's open decision; a wake, a watcher's news and Ducter's notes do not.
  /** answer (#363): the person's answer Ducter carries (a Go, a reply on the card): not the person at work in the task. */
  const logInput = (t: TaskRt, text: string, from: From, mode: string, clientId?: string, media?: MediaRef[], conversation = false, answer = false) =>
    logEvent(t, { role: "user", from, text: preview(text, 16 * 1024), ...(clientId ? { clientId } : {}), ...(media?.length ? { media } : {}), ...(conversation ? { conversation: true as const } : {}), raw: { delivered: mode, ...(answer ? { answer: true } : {}) } });

  /**
   * D206: the pictures for the agent, as files on the home (a worker's session ships their bytes),
   * and a line for an agent that can't see them, so it never answers as if it had.
   */
  function picturesFor(t: TaskRt, media: MediaRef[] | undefined): { images: SendImage[]; note?: string } {
    const pics = (media ?? []).filter(isImage);
    if (!pics.length) return { images: [] };
    const h = t.spec.harness as HarnessId;
    if (HARNESS_INFO[h] && !HARNESS_INFO[h].images)
      return { images: [], note: `(${pics.length === 1 ? "A picture came" : `${pics.length} pictures came`} with this message, but ${harnessName(h)} can't see pictures. Say so in your report if the work needs them.)` };
    const images = pics.flatMap((m) => {
      const path = core.media?.path(m.id);
      return path ? [{ path, mediaType: m.type }] : [];
    });
    return { images };
  }

  /**
   * D259: the files (not pictures) the user sent, as one line naming each with its kind, size and
   * where it is: a copy under its own name on the home (a worker's session brings the bytes over
   * and names its own path). Every agent reads them with its own tools, whatever it can see.
   */
  function filesFor(media: MediaRef[] | undefined): { files: SendFile[]; note?: string } {
    const docs = (media ?? []).filter((m) => !isImage(m));
    if (!docs.length) return { files: [] };
    const files: SendFile[] = [];
    const words: string[] = [];
    for (const m of docs) {
      const path = core.media?.named?.(m.id) ?? core.media?.path(m.id);
      const name = m.name ?? `file-${m.id.slice(0, 12)}`;
      if (path) files.push({ path, name });
      words.push(`"${name}" (${kindWords(m)}, ${sizeWords(m.bytes)})${path ? ` at ${path}` : " (not on this computer any more)"}`);
    }
    const one = docs.length === 1;
    return {
      files,
      note: `(The user sent ${one ? "a file" : `${docs.length} files`} with this message: ${words.join("; ")}. Read ${one ? "it" : "them"} there with your own tools when the work needs ${one ? "it" : "them"}; ${one ? "it is a copy" : "they are copies"}: anything you change or make goes in your own folder.)`,
    };
  }

  /** Logs the text first (the Log is the record even if delivery fails), then delivers it. */
  async function deliver(t: TaskRt, text: string, mode: "turn" | "steer" | "queue", from: From, logged = false, media?: MediaRef[], inputId?: string, conversation = false) {
    // D135: what waits for the next turn (the save ask; the brief and progress after a
    // compaction) goes first, logged as the runner's own words. Never before a /compact (D288): it
    // has to stay the message's first word to be a command; it waits for the words after.
    // D585: the person's own words, exactly as typed, then one line saying who wrote them and where
    // they read the reply (the agent's input only: the Log keeps their words alone).
    const said = from === "user" ? withDirectNote(text) : text;
    let sent = said;
    if (mode === "turn" && t.prefix.length && !t.compactTurn) {
      const pre = t.prefix.splice(0).join("\n\n");
      logInput(t, pre, "runner", "prefix");
      // #295: what waits for the next turn (the save ask, the brief and progress after a compaction)
      // goes after a /command the person typed, so the command stays the message's first word.
      sent = slashKeepsFirst(said, pre, "\n\n---\n\n");
    }
    if (!logged) logInput(t, text, from, mode, undefined, media, conversation);
    const pics = picturesFor(t, media);
    if (pics.note) sent = `${sent}\n\n${pics.note}`;
    const docs = filesFor(media);
    if (docs.note) sent = `${sent}\n\n${docs.note}`;
    try {
      // D549: its process may have ended between the start and this send (Claude Code as root exits
      // at once): the agent's own reason, never a TypeError on the gone session.
      const s = t.session;
      if (!s) throw new Error(t.exitedEarly ?? `${harnessName(t.spec.harness)} stopped before it took the message`);
      // issue #343: an open ACP permission request is what the person's words answer (selected
      // only for one of the agent's own options; anything else cancels). It is not a task prompt.
      if ("pendingPermission" in s && (s as import("./acp.ts").AcpSession).pendingPermission()) {
        (s as import("./acp.ts").AcpSession).answerPermission(sent);
        return;
      }
      await s.send(sent, mode, pics.images.length ? pics.images : undefined, docs.files.length ? docs.files : undefined, inputId);
    } catch (err0) {
      // A send the exiting process refused ("prompt rejected: runtime exited") says the exit's own words when known.
      const err = t.exitedEarly && /runtime exited|stopped before it took/.test(String(err0)) ? new Error(t.exitedEarly) : err0;
      if (mode === "turn") t.running = false;
      logEvent(t, { role: "system", from: "runner", text: `delivery failed: ${preview(String(err), 500)}` });
      throw err;
    }
  }

  // ---------- D325: the person's held words, and their steers seen ----------

  /** The whole queue as it is now, logged (the card and every client read it from there). */
  function setHeld(t: TaskRt, held: HeldMsg[]) {
    t.held = held;
    core.log.append({ persona: t.persona, stream: stream(t.id), origin: "task", kind: "task_held", body: { taskId: t.id, held } });
  }

  /**
   * What is held goes first, in order, each logged as the person's own words, then `text`: one
   * turn carrying all of them (the agent reads them in the order they were written).
   */
  function withHeld(t: TaskRt, text: string, media?: MediaRef[]): { text: string; media?: MediaRef[] } {
    const held = t.held;
    if (!held.length) return { text, ...(media?.length ? { media } : {}) };
    setHeld(t, []);
    for (const h of held) logInput(t, h.text, "user", "turn", h.id, h.media);
    const all = [...held.flatMap((h) => h.media ?? []), ...(media ?? [])];
    return { text: [...held.map((h) => h.text), text].filter((s) => s.trim()).join("\n\n"), ...(all.length ? { media: all } : {}) };
  }

  /** The turn ended: what was held is the next turn. */
  async function drainHeld(t: TaskRt) {
    const next = withHeld(t, "");
    t.nudged = false;
    t.stallNoted = false;
    await sendTurn(t, takeEdits(t.id, next.text), "user", true, next.media);
  }

  /**
   * The agent's own echo of words it took in (OAR's user_message: Claude Code's replay, Codex's
   * userMessage item, pi's and DeepSeek Harness's user message): the steers it names, and every
   * one sent before them, were read at this step. Said once, as `read` (the seqs of the words).
   * Matched by the input id where the agent keeps it (Claude Code's uuid, Codex's clientId,
   * DeepSeek Harness's id), else by the words (pi; a worker before the id was passed).
   */
  function steerSeen(t: TaskRt, input: string, inputId?: string) {
    if (!t.steers.length) return;
    const flat = (s: string) => s.replace(/\s+/g, " ").trim();
    const said = flat(input);
    let i = inputId ? t.steers.findIndex((s) => s.id === inputId) : -1;
    if (i < 0)
      i = t.steers.findLastIndex((s) => {
        const w = flat(s.text).slice(0, 200);
        return !!w && said.includes(w);
      });
    if (i < 0) return;
    const seen = t.steers.splice(0, i + 1);
    logEvent(t, { role: "system", from: "runner", raw: { read: seen.map((s) => s.seq) } });
  }

  /** Records the native session id once known, so a restarted runner can resume it. */
  function noteSessionId(t: TaskRt, session: HarnessSession) {
    // Only the task's current session: a closing old one (after a switch) must not put its id back.
    if (t.session !== session) return;
    let id: string | undefined;
    try {
      id = session.id || undefined;
    } catch {
      /* some sessions learn their id later */
    }
    if (!id || id === t.loggedSessionId) return;
    t.sessionId = id;
    t.loggedSessionId = id;
    t.handedFrom = undefined; // the new agent has its own session now
    (t.past ??= {})[t.spec.harness] = id; // D282: switching back to this agent resumes it
    // On a worker, the cwd was planned there: record it, a restarted main resumes from it.
    logEvent(t, { role: "system", from: "runner", text: "session started", raw: { sessionId: id, harness: t.spec.harness, ...(t.ops.device ? { cwd: t.spec.cwd, device: t.ops.device.id } : {}) } });
  }

  // D312: the partner the task is for (another partner's name in its brief); else the default's.
  const partnerNameOf = (persona?: string) => opts.partnerName ?? (persona !== undefined ? core.personaFor?.(persona).name : undefined) ?? core.persona.name ?? "Ducter";

  /**
   * Before every session start (open, recovery after a restart, reopen, resume, a switch of who
   * does it): a browser place has its browser for the harness doing it now, and the spec is
   * rebuilt from `base` with it. Throws (with the reason the partner tells) when the browser is
   * unavailable.
   */
  async function prepareSpec(t: TaskRt) {
    const h = t.base.harness;
    if (t.card.place?.kind === "browser" && (!t.sidecar || t.sidecarInput?.harness !== h)) {
      const prev = t.sidecarInput?.harness === h ? t.sidecarInput : undefined;
      const input: SidecarInput = { place: t.card.place, persona: t.persona, taskId: t.id, dataDir: core.dataDir, partnerName: partnerNameOf(t.persona), harness: h, ...(prev?.forceCua ? { forceCua: true } : {}), ...(t.sidecarInput?.buy ? { buy: true } : {}) };
      const sc = await sidecarFor(t.ops, input);
      if (!sc) throw new Error("this browser place could not be prepared");
      await sc.ready();
      t.sidecar = sc;
      t.sidecarInput = input;
    }
    t.guard = h === "codex" ? (t.guard ?? computerUseGuard({ chromeOnly: true })) : undefined;
    t.spec = withBrowser(t.base, t.sidecar, partnerNameOf(t.persona));
  }

  /** `waitMs`: how long each of the open's readbacks may take (D804); a resume waits RESUME_OPEN_MS unless told. */
  async function startSession(t: TaskRt, resume: boolean, waitMs?: number) {
    await prepareSpec(t);
    // D156: its agent is being updated on this machine: start once the updater is done (at most 15 min).
    for (const end = Date.now() + 15 * 60_000; harnessHold.has(t.spec.harness) && !t.ops.device && Date.now() < end; ) await Bun.sleep(1000);
    let spec: SessionSpec = resume && t.sessionId ? { ...t.spec, resumeSessionId: t.sessionId } : t.spec;
    // D804: an agent loading a long session answers its opening readbacks late; a fresh open keeps the runtime's wait.
    const wait = waitMs ?? (spec.resumeSessionId ? RESUME_OPEN_MS : undefined);
    if (wait) spec = { ...spec, openWaitMs: wait };
    // D539: the keys copied for this task, by name; the computer it runs on reads their values (the
    // home here, a worker there: worker-host.ts). Never kept in t.spec, never in the Log.
    const refs = core.keyCopy?.refsFor(t.id) ?? [];
    if (refs.length) spec = { ...spec, keyRefs: refs };
    // D778 (fencing): after a move, the session's token names its generation, so a session
    // from before the move can be told apart (and refused) when it calls in late.
    if (t.gen) {
      const plain = core.mcp.configFor({ taskId: t.id });
      const own = core.mcp.configFor({ taskId: t.id, gen: t.gen });
      spec = { ...spec, mcp: spec.mcp.map((m) => (m.name === plain.name && "url" in m && m.url === plain.url ? own : m)) };
    }
    const session = await t.ops.harness.start(refs.length && !t.ops.device && core.keyCopy ? core.keyCopy.withKeys(spec) : spec);
    t.session = session;
    // issue #343: an ACP agent's permission request is a protocol event held for the person, never
    // answered by code. Its negotiated capabilities ride the session's own opening event.
    if ("onPermission" in session) (session as import("./acp.ts").AcpSession).onPermission((p) => askAcpPermission(t, p));
    t.exitedEarly = undefined;
    t.bg?.clear(); // D266: a new process runs none of the old one's background work
    if (!spec.resumeSessionId) (t.context = undefined), (t.saveAsked = false); // a fresh context
    noteSessionId(t, session);
    // D293: its worker dropped and holds the session for a while (away), or came back with it (back).
    session.onLink?.((s) => (t.session === session ? (s === "away" ? linkAway(t) : linkBack(t)) : undefined));
    void pump(t, session);
  }

  /**
   * D293: the worker's socket dropped but the worker keeps the session for its grace: the task is
   * reconnecting, not lost. Work in flight says so in its transcript; nothing else changes yet.
   */
  function linkAway(t: TaskRt) {
    const d = t.ops.device;
    if (!d || t.dropped || t.awaySince !== undefined) return;
    t.awaySince = Date.now();
    t.awayFrom = t.residency;
    const was = currentAttention(t);
    setState(t, was, "offline");
    t.awaySaid = t.running || was === "working" || was === "queued";
    if (t.awaySaid) logEvent(t, { role: "system", from: "runner", text: `${d.name} dropped; reconnecting`, raw: { device: d.id, name: d.name, reconnecting: true } });
  }

  /** D293: back within the grace with the session still running: nothing was lost. */
  function linkBack(t: TaskRt) {
    const d = t.ops.device;
    if (!d || t.awaySince === undefined) return;
    t.awaySince = undefined;
    if (t.awaySaid) logEvent(t, { role: "system", from: "runner", text: `${d.name} is back; carrying on`, raw: { device: d.id, name: d.name, offline: false } });
    t.awaySaid = false;
    if (!t.dropped) setState(t, currentAttention(t), t.awayFrom ?? "hot");
  }

  /** Every checkpoint the task saved, oldest first: what a new session is seeded with. */
  function progressOf(t: TaskRt): string[] {
    return core.log
      .read({ stream: stream(t.id), kinds: ["checkpoint"], limit: 10_000 })
      .map((e) => preview((e.body as Bodies["checkpoint"]).text, 2000) ?? "")
      .filter(Boolean);
  }

  /**
   * Brings a parked task's session back: by its native id when it has one; else, or when the
   * harness rejects the resume, a new session in the same task seeded from the brief (in the
   * system prompt) + every checkpoint (focus-window-states parked -> hot). Returns that seed, to
   * go before the next turn's text, or "" when the old session resumed.
   */
  async function resumeOrSeed(t: TaskRt): Promise<string> {
    let rejected: { why: string | undefined; sessionId: string; backFrom: TaskRt["backFrom"]; slow: boolean } | undefined;
    if (t.sessionId) {
      const back = t.backFrom;
      try {
        // D804: a resume waits RESUME_OPEN_MS for its opening readbacks (startSession).
        await startSession(t, true);
        t.backFrom = undefined;
        // D282: back in this agent's own earlier session: it hears what happened since.
        return back ? handedBack(harnessName(back), progressOf(t).slice(-CARRY_CHECKPOINTS), await carryOver(t)) : "";
      } catch (err) {
        if (isOffline(err)) throw err;
        const why = preview(err instanceof Error ? err.message : String(err), 300);
        // D804: the agent took too long to answer as it loaded the session. Nothing was sent
        // yet (the readbacks come before any turn); no second wait on the same session: a new one carries on.
        rejected = { why, sessionId: t.sessionId, backFrom: t.backFrom, slow: slowOpen(why ?? "") };
        t.sessionId = undefined;
        t.backFrom = undefined;
      }
    }
    if (rejected) {
      try {
        // D804: after an open that took too long, a new session of the same agent and model
        // (the brief, every checkpoint, the last report) gets the resume's wait too: the slowness
        // may be that computer's (its load) or that folder's, not only the session's.
        const seed = await seedFresh(t, rejected.slow ? RESUME_OPEN_MS : undefined);
        // #363: said only once the new session is really there; before, the line read "started a
        // new one" even when the new one failed the same way (its agent not on that computer).
        logEvent(t, rejected.slow
          ? { role: "system", from: "runner", text: `picking up the last session took too long (${rejected.why}); started a new one from the brief and saved progress`, raw: { fresh: "slow_open" } }
          : { role: "system", from: "runner", text: `could not resume the session (${rejected.why}); started a new one from the brief and saved progress`, raw: { fresh: "resume_rejected" } });
        return seed;
      } catch (err) {
        // Neither came back: the old session is still the one to resume once the cause is gone
        // (its agent installed there again), so nothing it did is lost.
        t.sessionId = rejected.sessionId;
        t.backFrom = rejected.backFrom;
        throw err;
      }
    }
    return seedFresh(t);
  }

  /** A new session in the same task, seeded from the brief (in the system prompt) and its saved progress. */
  async function seedFresh(t: TaskRt, waitMs?: number): Promise<string> {
    const progress = progressOf(t);
    const seed = t.movedFrom
      ? movedOver(t.movedFrom.from, t.movedFrom.to, progress, t.movedFrom.repo, await carryOver(t), t.movedFrom.signIn)
      : t.handedFrom
        ? t.outsideOver
          ? outsideOver(harnessName(t.handedFrom), await carryOver(t), t.outsideSeed?.summary)
          : handedOver(harnessName(t.handedFrom), progress.slice(-CARRY_CHECKPOINTS), await carryOver(t))
        : t.roundSeed
          ? core.keepNow?.(t.id)
            ? ((t.seedAfter = true), freshRoundAfter(progress.slice(-CARRY_CHECKPOINTS)))
            : freshRound(progress.slice(-CARRY_CHECKPOINTS))
          : startedAfresh(progress, (await carryOver(t)).report);
    // #363: what the seed says is kept until a session takes it (a start that failed is tried again with it).
    const kept = { roundSeed: t.roundSeed, movedFrom: t.movedFrom, outsideOver: t.outsideOver };
    t.roundSeed = undefined;
    t.movedFrom = undefined;
    t.outsideOver = undefined;
    try {
      await startSession(t, false, waitMs);
    } catch (err) {
      Object.assign(t, kept);
      throw err;
    }
    return seed;
  }

  /**
   * D282: the same agent with another model or effort. The spec changes now; the native session
   * reopens (resumed by its id) before the next turn: at once when idle, after the running turn
   * otherwise (send closes it then), so nothing the harness holds for this turn is lost.
   */
  async function retune(t: TaskRt, model: string | undefined, effort: string | undefined): Promise<{ ok: boolean; message?: string }> {
    const was = { model: t.base.model, effort: t.base.effort };
    const nextModel = model ?? t.base.model;
    // D202: the effort moves with the same model; another model runs at its own default unless one is picked.
    const nextEffort = effort ?? (nextModel === was.model ? was.effort : undefined);
    if (nextModel === was.model && nextEffort === was.effort) return { ok: true };
    t.base = { ...t.base };
    if (nextModel) t.base.model = nextModel;
    else delete t.base.model;
    if (nextEffort) t.base.effort = nextEffort;
    else delete t.base.effort;
    t.spec = { ...t.spec, ...(nextModel ? { model: nextModel } : {}), ...(nextEffort ? { effort: nextEffort } : {}) };
    if (!nextModel) delete t.spec.model;
    if (!nextEffort) delete t.spec.effort;
    t.card = { ...t.card, ...(nextModel ? { model: nextModel } : {}) };
    logEvent(t, { role: "system", from: "runner", text: `now on ${[nextModel, nextEffort].filter(Boolean).join(" · ") || "the default model"}`, raw: { retuned: { harness: t.base.harness, ...(nextModel ? { model: nextModel } : {}), ...(nextEffort ? { effort: nextEffort } : {}) } } });
    if (!t.session) return { ok: true }; // the next start opens with them
    if (isBusy(t)) {
      t.retune = true;
      return { ok: true };
    }
    await reopenForRetune(t);
    return { ok: true };
  }

  /** D282: runs the person's /model, /effort (and Codex's /compact) for them; the command shows as their words. */
  /**
   * D288: 现在压缩 / Compact now on an agent that takes no /compact of its own: OAR's manual
   * compaction (each runtime takes it only between turns, so mid-turn it waits for the turn to end).
   * The compaction itself logs as any other (its hairline, and the brief again after it).
   */
  async function compactNow(t: TaskRt) {
    const fail = (why: string) => logEvent(t, { role: "system", from: "runner", text: `could not compact: ${why}`, raw: { slash: "compact", failed: why } });
    const s = t.session;
    if (!s) return void fail("its agent isn't running now");
    if (!s.compact) return void fail("this agent can't be asked to compact here");
    if (isBusy(t)) {
      t.compactAfterTurn = true;
      return;
    }
    await s.compact().catch((err) => fail(preview(String(err), 300) ?? "compaction failed"));
  }

  async function runSlash(t: TaskRt, slash: Slash, text: string, clientId?: string): Promise<{ delivered: Delivery }> {
    logInput(t, text, "user", "turn", clientId);
    const fail = (why: string) => logEvent(t, { role: "system", from: "runner", text: `could not switch: ${why}`, raw: { slash: slash.cmd, failed: why } });
    if (slash.cmd === "compact") {
      await compactNow(t);
      return { delivered: "prompted" };
    }
    const h = t.base.harness;
    const listed = await Promise.race([t.ops.harness.models?.(h).catch(() => undefined), Bun.sleep(20_000).then(() => undefined)]);
    let model = t.base.model;
    if (slash.cmd === "model") {
      const want = slash.arg.toLowerCase();
      const hits = listed?.filter((m) => m.id.toLowerCase() === want || m.label.toLowerCase() === want);
      const near = listed?.filter((m) => m.id.toLowerCase().includes(want) || m.label.toLowerCase().includes(want));
      // D352: as people say it too ("/model 6.2 sol"), the same match as the partner's task_switch.
      const said = listed?.length ? resolveModel(h, slash.arg, listed) : undefined;
      const pick = hits?.[0] ?? (said && "id" in said ? listed?.find((m) => m.id === said.id) : undefined) ?? (near?.length === 1 ? near[0] : undefined);
      if (listed?.length && !pick) {
        fail(`${harnessName(h)} here has no model "${slash.arg}" (${listed.map((m) => m.id).join(", ")})`);
        return { delivered: "prompted" };
      }
      model = pick?.id ?? slash.arg;
    }
    const effort = slash.cmd === "effort" ? slash.arg.toLowerCase() : undefined;
    const entry = listed?.find((m) => m.id === model) ?? (model ? undefined : listed?.find((m) => m.default));
    const levels = entry?.efforts;
    if (effort && levels && !levels.includes(effort)) {
      fail(`${model ?? harnessName(h)} takes effort ${levels.join(", ")}`);
      return { delivered: "prompted" };
    }
    if (effort && entry && !levels) {
      fail(`${model ?? harnessName(h)} has no effort levels here`);
      return { delivered: "prompted" };
    }
    await retune(t, slash.cmd === "model" ? model : undefined, effort);
    core.log.append({ persona: t.persona, stream: stream(t.id), origin: "user", kind: "body_selected", body: { taskId: t.id, harness: h, ...(agentNameOf(h) ? { name: agentNameOf(h) } : {}), ...(t.base.model ? { model: t.base.model } : {}), ...(t.base.effort ? { effort: t.base.effort } : {}), why: { kind: "you" } } });
    return { delivered: "prompted" };
  }

  /** D282: closes the session on purpose, keeping its id, so the next turn resumes it with the new options. */
  async function reopenForRetune(t: TaskRt) {
    t.retune = false;
    const s = t.session;
    if (!s) return;
    t.retired = s;
    t.session = undefined;
    t.running = false;
    await s.close().catch(() => {});
    setState(t, currentAttention(t), "parked");
  }

  /**
   * D282: the task's own history, condensed for another agent: its last report and its questions,
   * the person's words since, the agent's last words, and what the branch holds. From the Log, so
   * it holds after a restart too; the branch only when it answers within two seconds.
   */
  async function carryOver(t: TaskRt): Promise<CarryOver> {
    const evs = core.log.read({ stream: stream(t.id), kinds: ["report", "task_event"], limit: 50_000 });
    const out: CarryOver = {};
    let after = -1;
    for (let i = evs.length - 1; i >= 0; i--) {
      const e = evs[i]!;
      if (e.kind !== "report") continue;
      const r = e.body as Bodies["report"];
      if (r.state === "progress") continue;
      out.report = { state: r.state, summary: clip(r.summary, 600), questions: (r.questions ?? []).map((q) => clip(`${q.text}${q.default ? ` (default: ${q.default})` : ""}`, 300)) };
      after = e.seq;
      break;
    }
    const said: string[] = [];
    for (const e of evs) {
      if (e.kind !== "task_event" || e.seq <= after) continue;
      const b = e.body as Bodies["task_event"];
      if (b.role === "user" && b.from === "user" && b.text?.trim()) said.push(clip(b.text.trim(), 400));
    }
    if (said.length) out.said = said.slice(-CARRY_SAID);
    for (let i = evs.length - 1; i >= 0; i--) {
      const b = evs[i]!.body as Bodies["task_event"];
      if (evs[i]!.kind === "task_event" && b.role === "assistant" && b.text?.trim()) {
        out.lastWords = clip(b.text.trim(), 600);
        break;
      }
    }
    const place = core.tasks.get(t.id)?.place ?? t.card.place;
    if (place?.kind === "repo") {
      const b = await Promise.race([t.ops.changes(place).catch(() => undefined), Bun.sleep(2000).then(() => undefined)]);
      if (b) out.branch = { commits: b.commits, uncommitted: b.uncommitted, ...(b.files !== undefined ? { files: b.files, adds: b.adds, dels: b.dels } : {}) };
    }
    return out;
  }

  async function pump(t: TaskRt, session: HarnessSession) {
    let offline = false;
    // D549: whether this process did anything at all, and how it ended (the normalizer's exit line).
    let lived = false;
    let exit: string | undefined;
    try {
      for await (const ev of session.events()) {
        if (t.retired === session) break; // replaced on purpose (a browser driver switch)
        noteSessionId(t, session);
        const k = (ev.raw as { kind?: string } | undefined)?.kind;
        if (k === "exited") exit = ev.text;
        else if (ev.turnEnd || ev.tool || (ev.role === "assistant" && ev.text)) lived = true;
        handleEvent(t, ev);
        if (ev.turnEnd) await onTurnEnd(t, ev);
      }
    } catch (err) {
      if (isOffline(err)) offline = true;
      else logEvent(t, { role: "system", text: `event stream error: ${preview(String(err), 500)}` });
    }
    // D549: it ended with an error before doing anything: its own last words are why it couldn't start.
    const early = !lived && !offline && t.session === session && exit && /\(code [1-9]\d*\)/.test(exit) ? earlyExitWords(t.spec.harness, exit) : undefined;
    if (early) t.exitedEarly = early;
    // D266: its background work went with its process.
    if (!t.session || t.session === session) {
      t.bg?.clear();
      t.bgOwed = false;
      clearTimeout(t.bgSettle);
      t.bgSettle = undefined;
    }
    if (t.session === session) {
      const wasRunning = t.running;
      t.steers = []; // D325: what that session never echoed it won't now
      t.session = undefined;
      t.running = false;
      if (offline && !t.dropped) deviceLost(t, wasRunning);
      // D549: a start that the agent ended at once (its first turn sent, nothing back) is a start that
      // failed, with the agent's words: never a task left 在做 and parked with nothing to show. While
      // the start itself is still under way, its own catch says it (the send reads exitedEarly).
      else if (early && !t.dropped && !t.launching && !turnedBefore(t)) await startFailed(t, new Error(early));
      else if (!t.dropped) setState(t, currentAttention(t), "parked");
    }
  }

  /**
   * D549: an agent that ended before it did anything, in words: "Claude Code exited as it started:
   * --dangerously-skip-permissions cannot be used with root/sudo privileges for security reasons".
   * The last line of its stderr, as OAR passes it in the exit's reason; else the exit itself.
   */
  /** D549: any turn of this task ever ended (its Log): an early exit then is a resume that failed, not a start. */
  function turnedBefore(t: TaskRt): boolean {
    return core.log.read({ stream: stream(t.id), kinds: ["task_event"], limit: 5000 }).some((e) => ((e.body as Bodies["task_event"]).raw as { kind?: string } | undefined)?.kind === "turn_ended");
  }

  function earlyExitWords(h: string, exit: string): string {
    const tail = exit.split(/stderr \(tail\):\n/)[1] ?? "";
    const said = tail
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .at(-1);
    return `${harnessName(h)} exited as it started: ${preview(said ?? exit.replace(/^harness exited\s*/, "").trim(), 300) || "no reason given"}`;
  }

  // ---------- workers: a task's machine drops and comes back (focus-window-states invariant 1) ----------
  function deviceLost(t: TaskRt, midTurn: boolean, allowImmediate = true) {
    const d = t.ops.device;
    if (!d || t.dropped || disposed) return;
    const was = currentAttention(t);
    t.resumeOnBack = t.resumeOnBack || midTurn || was === "working" || was === "queued";
    setState(t, was, "offline");
    // D293: the worker's grace already ran (it held the session and didn't come back): the wait
    // before 连不上 counts from the drop, not from now.
    const heldFor = t.awaySince !== undefined ? Date.now() - t.awaySince : 0;
    t.awaySince = undefined;
    t.awaySaid = false;
    // Only work in flight is said out loud; an idle task just shows its machine as away.
    if (t.resumeOnBack) logEvent(t, { role: "system", from: "runner", text: `${d.name} disconnected; the task carries on when it is back`, raw: { device: d.id, name: d.name, offline: true } });
    clearTimeout(t.offlineTimer);
    t.offlineOff?.();
    t.offlineOff = undefined;
    // If the worker already reconnected while the previous session was winding down (e.g. hello
    // fired onOnline before pump caught DeviceOfflineError), resume immediately instead of waiting
    // for an onOnline event that already passed.
    if (allowImmediate && d.online()) {
      queueMicrotask(() => {
        if (!disposed && !t.dropped && !t.session) void deviceBack(t, true);
      });
      return;
    }
    // Short blips stay silent (D52); past the grace, working tasks show as waiting on the device.
    if (t.resumeOnBack)
      t.offlineTimer = setTimeout(() => {
        if (!d.online() && !t.dropped && !t.session) setState(t, "blocked", "offline", unreachableReason(d.name));
      }, Math.max(0, graceMs - heldFor));
    t.offlineOff = d.onOnline(() => {
      t.offlineOff?.();
      t.offlineOff = undefined;
      clearTimeout(t.offlineTimer);
      void deviceBack(t);
    });
  }

  async function deviceBack(t: TaskRt, fromAlreadyOnline = false) {
    if (disposed || t.dropped || t.session) return;
    const d = t.ops.device!;
    if (!t.resumeOnBack) return setState(t, currentAttention(t), "parked");
    t.resumeOnBack = false;
    logEvent(t, { role: "system", from: "runner", text: `${d.name} is back; resuming the session`, raw: { device: d.id, name: d.name, offline: false } });
    try {
      if (t.sessionId || t.handedFrom) {
        const seed = await resumeOrSeed(t);
        // #363: an answer that waited for this computer is the turn now (it is what the task was waiting on).
        const owed = [...t.owed];
        const said = owed.length ? owed.map((o) => o.text).join("\n\n") : DEVICE_BACK;
        await sendTurn(t, seed ? seedThen(seed, said) : said, owed.length ? "ducter" : "runner");
        if (owed.length) {
          t.owed = t.owed.filter((o) => !owed.includes(o));
          logEvent(t, { role: "system", from: "runner", raw: { carried: owed.map((o) => o.seq) } });
        }
      } else {
        await t.ops.provision({ place: t.card.place, cwd: t.spec.cwd });
        await startSession(t, false);
        await sendTurn(t, kickoff(t.card.title), "runner");
      }
    } catch (err) {
      if (isOffline(err)) return deviceLost(t, true, !fromAlreadyOnline);
      // D472: one that never started says why it couldn't, with its fix, like any start that failed.
      if (neverStarted(t)) return startFailed(t, err);
      // #363: an answer waited for it and still can't go: the card says why, as a send's would.
      if (t.owed.length) return cantCarryOn(t, err, t.owed.at(-1)!.seq);
      const reason = preview(err instanceof Error ? err.message : String(err), 500);
      logEvent(t, { role: "system", from: "runner", text: `failed to resume on ${d.name}: ${reason}` });
      setState(t, "failed", "parked", reason);
    }
  }

  // ---------- D135: small windows, compaction with save-before / re-inject-after ----------
  /** Into the running turn when the harness takes input mid-turn; else first in the next turn. */
  function sayBeforeNextInput(t: TaskRt, text: string) {
    const s = t.session;
    if (s && s.canSteer && isBusy(t)) {
      void deliver(t, text, "steer", "runner").catch(() => t.prefix.push(text));
      return;
    }
    t.prefix.push(text);
  }

  /** The brief as the task got it (D120: a later task_open carries it) and its latest checkpoint. */
  function briefAndProgress(t: TaskRt): { brief: string | null; progress?: string } {
    const opens = core.log.read({ stream: stream(t.id), kinds: ["task_open"], limit: 20 });
    const brief = [...opens].reverse().map((e) => (e.body as Bodies["task_open"]).brief).find((b) => b?.trim()) ?? null;
    const cps = core.log.read({ stream: stream(t.id), kinds: ["checkpoint"], limit: 500 });
    const last = cps[cps.length - 1];
    return { brief, ...(last ? { progress: (last.body as Bodies["checkpoint"]).text } : {}) };
  }

  function onCompacted(t: TaskRt) {
    t.compactions++;
    t.saveAsked = false;
    t.context = undefined; // unknown until the harness's next call
    t.prefix = t.prefix.filter((p) => p !== SAVE_BEFORE_COMPACT); // too late for it now
    const { brief, progress } = briefAndProgress(t);
    // The person's own Compact now: the brief again goes before their next words, never into
    // the compacting turn itself (steered in, it reads as "carry on" and the agent redoes the work).
    const keep = core.keepNow?.(t.id);
    if (t.compactTurn) t.prefix.push(afterCompaction(brief, progress, keep));
    else sayBeforeNextInput(t, afterCompaction(brief, progress, keep));
  }

  function handleEvent(t: TaskRt, ev: HarnessEvent) {
    const status = ev.tool && t.sidecar?.statusFor(ev.tool);
    if (status) logEvent(t, { role: "system", text: status.text, raw: { browser: { host: status.host, url: status.url, ...(status.own ? { own: true } : {}) } } });
    const early = (ev.raw as { kind?: string } | undefined)?.kind;
    if (early === "tool_call_started" || early === "tool_call_title" || early === "tool_call_head") return; // the ended event logs the call
    if (early === "background") return onBackground(t, ev);
    // D325: the agent took words in (its own echo): a steer of the person's was read.
    if (early === "user_echo") {
      const echo = ev.raw as { input?: string; inputId?: string };
      return steerSeen(t, String(echo.input ?? ""), typeof echo.inputId === "string" ? echo.inputId : undefined);
    }
    if (ev.tool && /(^|__)report_to_main$/.test(ev.tool.name) && ev.tool.ok !== false) t.reportedThisTurn = true;
    // D477: counted, never judged here: the partner reads them when the task stops without a report.
    if (ev.tool && ev.tool.output !== undefined) t.toolCalls = (t.toolCalls ?? 0) + 1;
    if (typeof ev.text === "string" && ev.text.trim() && !ev.tool) t.lastWords = ev.text.trim().slice(-300);
    // D288: the account's limits as the session said them, kept with the agent's last read.
    if (ev.limits) {
      // D297: what the session said last, for the reset of a limit that refuses the next turn.
      t.limitsSeen = mergeLimits(t.limitsSeen, ev.limits);
      return void core.limits?.seen(accountKey(t.base.harness, t.base.account), ev.limits);
    }
    // D135: save before the harness compacts; the brief and progress again after it.
    const compactAt = t.spec.harnessCompactAt ?? taskWindows().compactAt;
    if (ev.usage?.contextWindow) t.window = ev.usage.contextWindow;
    const window = t.window ?? t.spec.contextWindow ?? taskWindows().window;
    if (ev.usage?.contextTokens) {
      t.context = ev.usage.contextTokens;
      const near = saveBeforeAt(compactAt);
      if (!t.saveAsked && t.context >= near) {
        t.saveAsked = true;
        sayBeforeNextInput(t, SAVE_BEFORE_COMPACT);
      }
      // D288: the reading for the task's context meter, logged as it moves (every 5% of the
      // window, at the save point, and the first one after a compaction: its size after).
      const was = t.loggedContext;
      const moved = was === undefined || Math.abs(t.context - was) >= Math.max(2000, Math.round(window * 0.05)) || (was < near) !== (t.context < near);
      // A turn end carries its reading in its own usage.
      if (ev.turnEnd) t.loggedContext = t.afterOwed ? was : t.context;
      if (t.afterOwed || (moved && !ev.turnEnd)) {
        logEvent(t, { role: "system", raw: { kind: "context", contextTokens: t.context, contextWindow: window, compactAt, ...(t.afterOwed ? { after: true } : {}) } });
        t.loggedContext = t.context;
        t.afterOwed = false;
      }
    }
    const compaction = early === "compaction_ended" || early === "compaction_started" ? (ev.raw as { kind: string; outcome?: string; trigger?: string; before?: number; after?: number }) : undefined;
    const compacted = compaction?.kind === "compaction_ended" && (compaction.outcome ?? "completed") === "completed";
    if (compaction) {
      // Logged first (with the count and the size it had reached), then the brief goes back in.
      // D288: before and after, the agent's own sizes when it gives them (Claude Code), else the
      // last reading before, and the first reading after (logged as a context line with after).
      const text = ev.text ?? (compaction.kind === "compaction_started" ? "compaction started" : `compaction ${compaction.outcome ?? "completed"}`);
      const before = compaction.before ?? t.context;
      const sizes = compacted ? { ...(before ? { before } : {}), contextWindow: window, compactAt } : {};
      logEvent(t, { role: "system", text, raw: { ...compaction, ...(compacted ? { compactions: t.compactions + 1 } : {}), ...(t.context ? { contextTokens: t.context } : {}), ...sizes } });
      if (compacted) {
        onCompacted(t);
        t.loggedContext = compaction.after;
        t.afterOwed = !compaction.after;
        if (compaction.after) t.context = compaction.after;
      }
      return;
    }
    if (!ev.text && !ev.tool && !ev.turnEnd && !ev.thinking?.length) return; // usage-only or empty
    const raw = ev.turnEnd ? { turnEnd: true, ...(ev.raw as object | undefined) } : undefined;
    const tool = ev.tool
      ? { ...ev.tool, output: preview(ev.tool.output, PREVIEW_MAX), input: capInput(ev.tool.input) }
      : undefined;
    const body: Omit<Bodies["task_event"], "taskId"> = { role: ev.role };
    if (ev.text != null) body.text = preview(ev.text, 16 * 1024);
    if (tool) body.tool = tool;
    if (ev.thinking?.length) body.thinking = ev.thinking.slice(0, 3).map((h) => h.slice(0, 120));
    if (ev.turnEnd && ev.usage) body.usage = { ...ev.usage, contextWindow: window, compactAt };
    if (raw) body.raw = raw;
    logEvent(t, body);
    if (ev.tool && (t.sidecar || t.guard)) browserChecks(t, ev.tool);
  }

  /**
   * A native browser's safety and fallback checks on each finished tool call (D130):
   *   - guard: a call broke a rule Ducter can see (Codex Computer Use sent keys before opening
   *     its own window): say so in a system line and steer the task to stop;
   *   - fallback: the native tools can't work here (Claude in Chrome isn't connected): move the
   *     task to cua-driver, said in a system line.
   */
  function browserChecks(t: TaskRt, tool: NonNullable<HarnessEvent["tool"]>) {
    const sc = t.sidecar;
    const hit = (sc?.guard ?? t.guard)?.(tool);
    if (hit) {
      logEvent(t, { role: "system", from: "runner", text: hit.line, raw: { browser: { guard: true } } });
      const s = t.session;
      if (s) void (isBusy(t) ? deliver(t, hit.steer, s.canSteer ? "steer" : "queue", "runner") : sendTurn(t, hit.steer, "runner")).catch(() => {});
    }
    if (!sc) return;
    // Input that arrives meanwhile waits for the switch (send awaits t.started).
    if (sc.fallback?.(tool)) t.started = switchToCua(t);
  }

  /** Claude in Chrome said "not connected": the same task carries on with Ducter's own browser (cua-driver). */
  async function switchToCua(t: TaskRt) {
    const input = t.sidecarInput;
    const old = t.session;
    if (!input || !old || t.dropped) return;
    // First, synchronously: the old session's remaining events are ignored from here on.
    t.retired = old;
    t.session = undefined;
    t.running = true;
    let cua: BrowserSidecar | undefined;
    try {
      cua = await sidecarFor(t.ops, { ...input, forceCua: true });
    } catch (err) {
      cua = undefined;
      const reason = preview(err instanceof Error ? err.message : String(err), 400);
      logEvent(t, { role: "system", from: "runner", text: `Claude in Chrome isn't connected, and Ducter's own browser isn't available: ${reason}` });
    }
    await old.close().catch(() => {});
    if (!cua) {
      t.running = false;
      setState(t, "blocked", "parked", "browser:native_missing"); // the clients word it (D207)
      return;
    }
    // The same task on cua-driver: startSession rebuilds the spec from base with it.
    t.sidecar = cua;
    t.sidecarInput = { ...input, forceCua: true };
    logEvent(t, { role: "system", from: "runner", text: "Claude in Chrome isn't connected; switched to Ducter's own browser", raw: { browser: { driver: "cua", from: "native" } } });
    try {
      await cua.ready();
      await startSession(t, !!t.sessionId);
      await sendTurn(t, SWITCHED_TO_CUA, "runner");
    } catch (err) {
      t.running = false;
      const reason = preview(err instanceof Error ? err.message : String(err), 500);
      logEvent(t, { role: "system", from: "runner", text: `could not switch to Ducter's own browser: ${reason}` });
      setState(t, "failed", "parked", reason);
    }
  }

  async function onTurnEnd(t: TaskRt, ev: HarnessEvent) {
    const outcome = (ev.raw as any)?.outcome as string | undefined;
    const busy = isBusy(t);
    t.running = busy;
    const reported = t.reportedThisTurn;
    t.reportedThisTurn = false;
    // D585: the person opened this turn with their own words in the task (read before the held words
    // below start the next one).
    const asked = busy ? undefined : t.personTurn;
    if (!busy) {
      t.personTurn = undefined;
      directTurn.end(core, t.id);
    }
    const rests = !busy && (t.restsThisTurn?.size ?? 0) > 0;
    if (!busy) t.restsThisTurn = undefined;
    const compactTurn = !busy && !!t.compactTurn;
    if (!busy) t.compactTurn = false;
    // D288: a /compact asked mid-turn runs once the turn is over.
    const compactsNow = !!t.compactAfterTurn && !busy;
    if (compactsNow) {
      t.compactAfterTurn = false;
      void compactNow(t);
    }
    const stopped = t.interruptRequested && outcome === "aborted";
    if (outcome) t.interruptRequested = false;
    // D339: words sent while it was being stopped are the next turn, now that it has ended.
    const after = takeStopping(t);
    // D266: a turn (its own, after a background task ended, or any other) settles what was owed.
    t.bgOwed = false;
    clearTimeout(t.bgSettle);
    t.bgSettle = undefined;
    // D515: jobs that ended during this turn. An agent that takes its own turn for them has had its
    // word; any other hears of them before its next input (the nudge, the person's words).
    if (t.bgDone?.length) {
      if ((HARNESS_FACTS[t.spec.harness as HarnessId]?.background.value.ownTurn ?? "unknown") !== "yes") t.prefix.push(backgroundEnded(t.bgDone));
      t.bgDone = undefined;
    }
    // D602: it put itself down at the person's word in its box (report_to_main "dropped"): its turn
    // is over, so it is dropped as Cancel task drops it (the session closes, held words go, the
    // copy is kept), after this turn's events settle.
    if (!busy && !t.dropped && currentAttention(t) === "dropped") {
      setTimeout(() => void runner.drop(t.id).catch((err) => logEvent(t, { role: "system", text: `drop failed: ${preview(String(err), 300)}` })), 0);
      return;
    }
    // D325: the turn is over and the person held words for after it: they are the next turn
    // (not after a Stop, a failure or a limit: held, the person says them now or changes them).
    if (!busy && !t.dropped && t.held.length && (outcome ?? "completed") === "completed" && !compactTurn && !compactsNow) {
      try {
        await drainHeld(t);
      } catch (err) {
        logEvent(t, { role: "system", text: `held words failed: ${preview(String(err), 500)}` });
      }
      if (after.length && !t.dropped) void sayAfterStop(t, after);
      return;
    }
    // D266: its background shells and subagents still run: the session is at work, not idle.
    const bg = busy ? 0 : bgLive(t);
    // D645 (private research, 2026-11-27 §3.7, B4): every turn end, not once at start. A task told to wait for
    // the person is needs-you (with the question) until the answer reaches it; a turn that ended with
    // nothing running is stopped, never 在做. A live waiter or background job keeps it at work.
    if (!busy && !t.dropped && !compactTurn && bg === 0 && !(asked && BACK_AFTER_ASKED.has(asked.before))) {
      const card = core.tasks.get(t.id);
      const end = card ? turnEndAttention(card) : undefined;
      if (end && (currentAttention(t) !== end.attention || (card?.waitsFor ?? "") !== (end.waitsFor ?? "")))
        setState(t, end.attention, t.session ? "warm" : "parked", undefined, end.waitsFor);
    }
    // Stopped by the user: it is not working any more, it waits for them (truthful card).
    if (!busy && !t.dropped) setState(t, stopped && currentAttention(t) === "working" ? "blocked" : currentAttention(t), bg > 0 ? "hot" : "warm");
    if (!busy && !t.dropped) armPark(t);
    else clearTimeout(t.parkTimer);
    if (after.length && !t.dropped) {
      void sayAfterStop(t, after);
      return;
    }
    // A finished browser task quits its browser cleanly so sign-ins are saved (browser.ts).
    if (!busy && t.sidecar && ["done_claimed", "done", "failed"].includes(currentAttention(t))) void t.sidecar.close().catch(() => false);
    // D142: a finished folder task: what the folder looks like now, and its 7 days start.
    if (!busy && folderOf(t) && FINISHED.includes(currentAttention(t))) await t.ops.folder.finish(t.id).catch(() => {});
    if (t.dropped || busy) return;
    // D297: the agent's usage limit ran out: no nudge, no failure. Core decides (wait for the
    // reset and carry on in this same session, or hand it to another agent now; nothing for a
    // task that already said it is done).
    const hit = limitHit(t.spec.harness, ev.raw as FailedOutcome, t.limitsSeen, Date.now());
    if (hit) {
      // D-PENDING: whose limit: the agent's extra account the session ran on, when it was one.
      logEvent(t, { role: "system", from: "runner", text: `usage limit: ${t.spec.harness}${hit.resetsAt ? ` resets ${hit.resetsAt}` : ""}`, raw: { limit: t.spec.account ? { ...hit, account: t.spec.account } : hit } });
      t.limitsSeen = undefined;
      t.nudged = false;
      t.stallNoted = false;
      return;
    }
    if (reported || rests) {
      t.nudged = false;
      t.stallNoted = false;
      return;
    }
    if (outcome && outcome !== "completed") return; // aborted/failed: no nudge
    if (compactTurn) return; // Compact now owes no report
    // D266: it ended its turn to let background work run, not to stop: no nudge, no miss. The
    // last background task's end asks again (onBackground).
    if (bg > 0) {
      t.bgOwed = true;
      return;
    }
    // D585: a conversation with the person in the task (they asked, it answered right under their
    // words) owes no report: never nudged ("Report status via report_to_main" made a second turn whose
    // "I reported it to Ducter" folded the answer away, and woke the partner to say it again, hel
    // 2026-11-22), and the card goes back to where it stood when they wrote. A task still in the middle
    // of its own work (it stood at Working) owes its report as before.
    if (asked && BACK_AFTER_ASKED.has(asked.before)) {
      t.nudged = false;
      t.stallNoted = false;
      if (currentAttention(t) === "working") setState(t, asked.before, t.residency);
      return;
    }
    await missedReport(t);
  }

  /** D339: what waited for a stopping turn to end, taken (and the wait cleared). */
  function takeStopping(t: TaskRt) {
    const st = t.stopping;
    if (!st) return [];
    clearTimeout(st.timer);
    t.stopping = undefined;
    return st.words;
  }

  /** D339: the words that waited for the stop, in order: the first becomes the next turn, the rest join it. */
  async function sayAfterStop(t: TaskRt, words: NonNullable<TaskRt["stopping"]>["words"]) {
    for (const w of words) {
      try {
        await runner.send(t.id, w.text, undefined, w.from === "runner" ? "ducter" : w.from, w.clientId, w.media);
      } catch (err) {
        logEvent(t, { role: "system", from: "runner", text: `delivery failed: ${preview(String(err), 400)}` });
      }
    }
  }

  /** A turn ended with no report (the stall rule): one nudge; a second miss leaves it stopped. */
  async function missedReport(t: TaskRt) {
    // A task waiting on the person owes no report: the answer is its next turn.
    const card = core.tasks.get(t.id);
    if (card && turnEndAttention(card)?.waitsFor) return;
    if (!t.nudged) {
      t.nudged = true;
      try {
        await sendTurn(t, NUDGE, "runner");
      } catch (err) {
        logEvent(t, { role: "system", text: `nudge failed: ${preview(String(err), 500)}` });
      }
      return;
    }
    if (!t.stallNoted) {
      t.stallNoted = true;
      // D477: no threshold decides what this was (it ended at once, it gave up, it answered in words):
      // the facts go with it, and the partner judges them in its hand-over.
      const ranMs = Math.max(0, Date.now() - Date.parse(t.card.openedAt));
      logEvent(t, { role: "system", text: "no report after one nudge; leaving the task idle (stall rule)", raw: { stall: true, facts: { ranMs, toolCalls: t.toolCalls ?? 0, ...(t.lastWords ? { lastWords: t.lastWords } : {}) } } });
      // It stopped without reporting: the user's turn, not "working" (2026-11-11: a task on hel
      // read 在做 for four hours after it stalled and its harness exited). D467's 停下了: blocked with
      // no waiter, shown as needs-you once its quiet is old enough. A message from the user sets it
      // working again.
      if (currentAttention(t) === "working" || currentAttention(t) === "queued") setState(t, "blocked", t.session ? "warm" : "parked");
    }
  }

  /**
   * A merged task is done and archived (product-model "Archive and disk", EC-steering-places
   * step 7): its session closes, its clean worktree goes, its branch stays. A task still working
   * (a follow-up in flight) keeps everything. A worktree with leftovers is kept and the reason
   * logged on the task; a follow-up later adds the worktree back from the branch (send).
   */
  async function archiveAfterMerge(t: TaskRt, place: Place) {
    if (place.kind !== "repo" || t.dropped || isBusy(t) || !["done_claimed", "done"].includes(currentAttention(t))) return;
    // D266: closing the session would kill what still runs in its background: archived when it ends.
    if (bgLive(t) > 0) {
      if (!t.archiveWhenQuiet) logEvent(t, { role: "system", from: "runner", text: `merged; ${bgLive(t)} background job(s) still running, so the session stays open and the task is archived when they end`, raw: { archive: "waits_background" } });
      t.archiveWhenQuiet = place;
      return;
    }
    clearTimeout(t.parkTimer);
    const s = t.session;
    t.session = undefined;
    t.running = false;
    await s?.close().catch(() => {});
    let a: ActionResult & { removed: boolean };
    try {
      a = await t.ops.archive(place);
    } catch (err) {
      a = { ok: false, removed: false, message: `Kept the worktree: ${preview(err instanceof Error ? err.message : String(err), 300)}` };
    }
    if (a.removed || (a as { gone?: boolean }).gone) tidied(t, place, a, "merged");
    else if (!a.ok) logEvent(t, { role: "system", from: "runner", text: a.message, raw: { archive: "kept" } });
    // Archived either way: merged work is finished; a kept worktree only holds its leftovers.
    setState(t, "done", "archived");
  }

  /**
   * The archive horizon (focus-window-states parked -> archived): a finished task (done, done ·
   * checking, failed) left alone for archiveIdleMs is archived. Its clean worktree goes (never
   * --force), its branch, transcript and Log stay, and a follow-up adds the worktree back. A
   * worktree with leftovers is kept and the task stays parked: unmerged edits are never reclaimed.
   * Dropped tasks keep their worktree on purpose (Undo), so the horizon skips them.
   */
  async function sweepArchive(): Promise<string[]> {
    if (!(archiveIdleMs > 0)) return [];
    const archived: string[] = [];
    const ms = now().getTime();
    const keptPaths = keptCopyPaths(ms);
    for (const t of tasks.values()) {
      const card = core.tasks.get(t.id);
      if (!card || !["parked", "warm"].includes(card.residency)) continue;
      // D514: the keep-rules (protocol tidy.ts): the task's side here, the copy's on its computer.
      const v = taskVerdict(tidyFacts(t, card), ms, windows);
      if (!v.tidy) continue;
      if (t.archiveKeptAt === card.updatedAt) continue; // kept last time and untouched since
      if (t.ops.device && !t.ops.device.online()) continue;
      // Another task that stays works in the same folder (a move, a redo on the same copy): it stays.
      if (keptPaths.has(copyKey(card.place))) continue;
      // The copy's facts where it is (a worker from before D514 can't say: its copies stay).
      if (card.place.kind === "repo" && card.place.worktree) {
        const facts = await t.ops.copyFacts(card.place).catch(() => undefined);
        const c = copyVerdict(facts);
        if (c && !c.tidy) {
          // Past its horizon all the same: its idle session closes (it resumes by id), the copy stays.
          if (card.residency !== "parked") {
            clearTimeout(t.parkTimer);
            const s = t.session;
            t.session = undefined;
            t.running = false;
            await s?.close().catch(() => {});
            setState(t, card.attention, "parked");
          }
          t.archiveKeptAt = core.tasks.get(t.id)?.updatedAt ?? card.updatedAt;
          continue;
        }
      }
      // Reading the copy took time: anything that happened to the task meanwhile (a message, a
      // new turn, a wait) cancels the removal; the next sweep looks again.
      const now2 = core.tasks.get(t.id);
      if (!now2 || now2.updatedAt !== card.updatedAt || !taskVerdict(tidyFacts(t, now2), now().getTime(), windows).tidy) continue;
      clearTimeout(t.parkTimer);
      const s = t.session;
      t.session = undefined;
      t.running = false;
      await s?.close().catch(() => {});
      let a: ActionResult & { removed: boolean; bytes?: number; gone?: boolean };
      try {
        // Checked again where the copy is, right before it goes: uncommitted files, commits nowhere else.
        a = await t.ops.archive(card.place);
      } catch {
        if (card.residency !== "parked") setState(t, card.attention, "parked");
        continue; // e.g. the worker dropped: try again on the next sweep
      }
      if (!a.removed && !a.ok) {
        if (card.residency !== "parked") setState(t, card.attention, "parked");
        t.archiveKeptAt = core.tasks.get(t.id)?.updatedAt ?? card.updatedAt;
        continue;
      }
      if (a.removed || a.gone) tidied(t, card.place, a, v.why);
      setState(t, card.attention, "archived");
      archived.push(t.id);
    }
    return archived;
  }

  /** D514: the task's side of the keep-rules, from the runner and the home. */
  function tidyFacts(t: TaskRt, card: TaskCard): TaskTidyFacts {
    const hold = core.tidyHold?.(t.id);
    return { attention: card.attention, residency: card.residency, idleSince: card.updatedAt, busy: isBusy(t) || bgLive(t) > 0, ...(hold ? { hold } : {}) };
  }

  /** D514: a copy's identity: its computer and its folder ("" for a place with none). */
  const copyKey = (p: Place) => (p.kind === "repo" && p.worktree ? `${p.device || "local"}|${resolve(expandHome(p.worktree))}` : "");

  /** D514: the folders a task that stays works in: never removed for another task. */
  function keptCopyPaths(ms: number): Set<string> {
    const kept = new Set<string>();
    for (const t of tasks.values()) {
      const card = core.tasks.get(t.id);
      if (card?.place.kind !== "repo" || !card.place.worktree || card.residency === "archived") continue;
      if (!taskVerdict(tidyFacts(t, card), ms, windows).tidy) kept.add(copyKey(card.place));
    }
    return kept;
  }

  /** D514: one removal, on the Log (Past tasks, the computer's card, `ducter worktrees`) and in the task. */
  function tidied(t: TaskRt, place: Place, a: { message: string; bytes?: number; gone?: boolean; removed: boolean }, why: TidyWhy) {
    if (place.kind !== "repo" || !place.worktree) return;
    const device = place.device && place.device !== "local" && t.ops.device ? place.device : "local";
    logEvent(t, { role: "system", from: "runner", text: a.message, raw: { archive: a.removed ? "removed" : "gone", tidy: why } });
    core.log.append({
      persona: t.persona,
      stream: stream(t.id),
      origin: "system",
      kind: "copy_tidied",
      body: { taskId: t.id, device, path: place.worktree, ...(place.branch ? { branch: place.branch } : {}), bytes: a.bytes ?? 0, why, ...(a.gone ? { gone: true } : {}) },
    });
  }

  /** D514: `ducter worktrees`: every copy Ducter made for a task here, what goes when and what stays and why. Read-only. */
  async function tidyPlan(): Promise<TidyPlan> {
    const ms = now().getTime();
    const keptPaths = keptCopyPaths(ms);
    const rows: TidyRow[] = [];
    for (const t of tasks.values()) {
      const card = core.tasks.get(t.id);
      if (!card || card.place.kind !== "repo" || !card.place.worktree) continue;
      if (card.residency === "archived" && core.log.read({ stream: stream(t.id), kinds: ["copy_tidied"], limit: 1 }).length) continue; // already tidied
      const device = card.place.device && card.place.device !== "local" && t.ops.device ? card.place.device : "local";
      const computer = device === "local" ? core.homeDevice?.()?.name : t.ops.device?.name;
      const base = { taskId: t.id, title: card.title, device, ...(computer ? { computer } : {}), path: card.place.worktree, ...(card.place.branch ? { branch: card.place.branch } : {}) };
      let verdict: TidyVerdict = taskVerdict(tidyFacts(t, card), ms, windows);
      let facts: CopyFacts | undefined;
      if (t.ops.device && !t.ops.device.online()) verdict = verdict.tidy ? { tidy: false, keep: "away" } : verdict;
      else {
        facts = await t.ops.copyFacts(card.place).catch(() => undefined);
        if (facts && facts.ours && !facts.exists && card.residency === "archived") continue; // gone with its archive (before D514)
        const c = copyVerdict(facts);
        // The copy's own facts (not Ducter's, changed files, commits nowhere else) are said whatever the task's side says.
        if (c && !c.tidy && (verdict.tidy || ["not_ours", "mid_operation", "other_branch", "uncommitted", "unpushed"].includes(c.keep))) verdict = c;
        if (verdict.tidy && keptPaths.has(copyKey(card.place))) verdict = { tidy: false, keep: "shared" };
      }
      rows.push({ ...base, ...(facts?.bytes !== undefined ? { bytes: facts.bytes } : {}), verdict });
    }
    return { rows, tidied: tidiedSoFar() };
  }

  /** D514: what was tidied on each computer so far, from the Log. */
  function tidiedSoFar(): Record<string, { count: number; bytes: number }> {
    const out: Record<string, { count: number; bytes: number }> = {};
    for (const e of core.log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["copy_tidied"] })) {
      const b = e.body as Bodies["copy_tidied"];
      const s = (out[b.device] ??= { count: 0, bytes: 0 });
      s.count++;
      s.bytes += b.bytes || 0;
    }
    return out;
  }

  function get(taskId: string): TaskRt {
    const t = tasks.get(taskId);
    if (!t) throw new Error(`unknown task ${taskId}`);
    return t;
  }

  /** briefed=false: the brief is still being written and comes as the first turn (D120). */
  function specFor(id: string, open: Bodies["task_open"], cwd: string, briefed = true, dataDir: string | undefined = core.dataDir): SessionSpec {
    const mcp = core.mcp.configFor({ taskId: id });
    const spec: SessionSpec = {
      harness: open.harness as HarnessId,
      cwd,
      appendSystemPrompt: taskBrief({
        partnerName: partnerNameOf(core.tasks.get(id)?.persona),
        taskId: id,
        title: open.title,
        brief: briefed ? open.brief : null,
        place: open.place,
        cwd,
        project: open.project || undefined,
        mcpServerName: mcp.name,
        // #309: absolute paths, so a refused `show` names the one folder that would work.
        ...(dataDir ? { folders: { scratch: join(dataDir, "scratch", id), evidence: join(dataDir, "evidence", id) } } : {}),
        ...(open.language ? { language: open.language } : {}),
        // D528: the person's zone: the times they read are written in it, never UTC.
        ...((z) => (z ? { zone: z } : {}))(core.zone?.()),
        // D168: the user's Nowledge Mem plugin where it is on that computer, else Ducter's own
        // read-only memory; a browser task gets none (as with the Log, D62).
        ...((m) => (m === "plugin" || m === "ducter" ? { memory: m } : {}))(memoryMode(open.place, open.harness)),
        // D417: where Ducter runs Mem's two steps itself, the brief says what they bring.
        ...(memSteps(open.place, open.harness) ? { memSteps: true } : {}),
        // D448: an agent with no Bridge of its own reaches the user's other agents through Ducter.
        ...(core.taskBridge?.on(id) ? { agents: true } : {}),
        // D217: work on Ducter's phone gets the phone's section (its tools are on the same server).
        // D251: and says which phone ("mine": the user's own; "ducter": Ducter's; true: either).
        ...(open.needs?.phone ? { phone: open.needs.phone } : {}),
        // D235: work in a Mac app gets the apps' section (the tools show when 用电脑 is on there).
        ...(open.needs?.app ? { apps: true } : {}),
        // D439: a document the user will send (read from the ask's own words) gets its bar.
        ...((d) => (d ? { doc: d } : {}))(docAsk(`${open.title}\n${briefed ? open.brief : ""}`)),
        // D449: on a free key whose day is shared with the partner, the task is asked to be frugal.
        ...(core.freeBudget?.frugal?.(open.harness ?? "") ? { frugal: true } : {}),
        // D499: what the user already allowed this task to do without asking (kept for it, or for its repo's owner).
        // D780: none for a task that started from untrusted content: its pushes and PRs ask each time.
        ...((g) => (g.length ? { goes: g.map((s) => ({ action: s.action, words: s.text, ...(s.orgs?.length ? { where: s.orgs } : {}) })) } : {}))(untrustedOf(core.tasks.get(id)?.untrusted ?? open.untrusted) ? [] : (core.goesFor?.(id) ?? [])),
        ...((u) => (u ? { untrusted: u } : {}))(untrustedOf(core.tasks.get(id)?.untrusted ?? open.untrusted)),
      }),
      mcp: [mcp],
      permissionMode: "bypass",
      isolateUserConfig: opts.isolateUserConfig ?? false,
      // D130: a task keeps Codex's own browser and Computer Use, also under the clean setup.
      keepNativeTools: true,
      // D135: a small window on a standard-window model; the harness compacts at its point, with
      // the PreCompact note where the harness has the hook (Settings.windows.tasks).
      contextWindow: taskWindows().window,
      harnessCompactAt: taskWindows().compactAt,
      preCompactNote: PRECOMPACT_NOTE,
    };
    if (open.model) spec.model = open.model;
    // D202: the effort the user picked, on open and on every resume (Claude Code keeps none).
    if (open.effort) spec.effort = open.effort;
    // D-PENDING: the agent's extra account it runs on (its own folder; where.md §21).
    if (open.account && open.account > 1 && moreAccounts(open.harness)) spec.account = open.account;
    // D141 (system.md): the user's own nmem (a skill, a hook) runs as the persona's identity.
    // Only these, set explicitly; every other NMEM_* the host has stays out (child-env.ts). The
    // identity's own lane is left to Mem's plugin (it reads the profile's default Space itself);
    // NMEM_SPACE only when the user chose one. D229: NMEM_CLI_PATH too, when Ducter's nmem is
    // named there (one Ducter put in off PATH), so the plugin runs the same nmem (its own rule).
    const mem = core.personaFor ? core.personaFor(core.tasks.get(id)?.persona).mem : core.persona.mem; // D312: the partner the task is for
    // D366: only on the home: the home's path means nothing on another computer, where the plugin
    // finds that computer's own nmem on its PATH (Ducter's tools folder is on it).
    const elsewhere = "device" in open.place && !!open.place.device && open.place.device !== "local";
    if (mem) spec.env = { NMEM_AGENT_ID: mem.agentId, ...(mem.space ? { NMEM_SPACE: mem.space } : {}), ...(process.env.NMEM_CLI_PATH && !elsewhere ? { NMEM_CLI_PATH: process.env.NMEM_CLI_PATH } : {}) };
    if (memoryOn()) {
      // D168: the user's Nowledge Mem plugin stays on in the task, as the persona's identity. Its
      // Bridge mailbox notices stay out: messages to the persona are the partner's, not a task's.
      // D555: and the plugin never prepares a native Bridge session for the task (Claude Code
      // 0.7.35+ and Codex 0.1.50+ do at SessionStart unless told 0): that session, under the
      // partner's identity, was the second reader research/211 found. The home is the one
      // receiver (D494); older plugins ignore the variable.
      if (spec.env) spec.env = { ...spec.env, NMEM_NO_MAILBOX_NOTICE: "1", NMEM_BRIDGE_SESSION_MAILBOX: "0" };
      // D393: elsewhere, Mem is carried from the home: that computer's nmem (the person's own plugin
      // there, or the copy carried below) talks to the home's relay with a key for this task alone,
      // so nothing there needs a Mem sign-in and no Mem secret reaches it. A worker rewrites the
      // loopback address to the home's (worker-host.ts), and a sandbox there inherits the env.
      const carry = core.memCarry;
      if (carry && elsewhere && open.place.kind !== "browser") {
        const base = new URL(mcp.url).origin;
        const env = carry.envFor(id, base);
        if (env) spec.env = { ...(spec.env ?? {}), ...env };
        if (carriedKit(open.place, open.harness)) spec.pluginUrls = carry.kitFor(id, open.harness, base);
      }
      // D417: an agent that can't load Mem's plugin for one session (Antigravity): Ducter runs its
      // two steps there with Mem's own nmem (the Context Bundle first, the thread after each turn).
      if (memSteps(open.place, open.harness)) spec.memSteps = true;
    } else {
      // D168: memory is off in Ducter: the plugin is off in this session too (their other plugins
      // stay), so the switch holds inside tasks.
      const memPlugins = MEM_PLUGIN_IDS[open.harness];
      if (memPlugins?.length) spec.disablePlugins = [...memPlugins];
      delete spec.env;
    }
    // D142: a folder task writes only inside its folder where the harness can hold it there (Codex's sandbox).
    if (open.place.kind === "folder") spec.confineWrites = true;
    // D780: a task that started from untrusted content: its own git push and gh pr create /
    // merge / ready meet the gate (push-gate.ts, set up where the harness starts, a worker too).
    const marked = untrustedOf(core.tasks.get(id)?.untrusted ?? open.untrusted);
    if (marked) spec.env = { ...(spec.env ?? {}), [UNTRUSTED_ENV]: untrustedEnvValue(marked) };
    return spec;
  }

  /** Memory is on (Settings › 记得什么 and the run); with no partner wired, the setting alone. */
  function memoryOn(): boolean {
    if (core.taskMemory) return core.taskMemory.on();
    return process.env.DUCTER_MEMORY !== "off" && core.settings?.get().memory !== false;
  }

  /**
   * D168: what memory a task in this place has. plugin: Mem's check sees the user's Nowledge Mem
   * plugin for this agent on that computer in any form (installed, review, update), and it does
   * it (Context Bundle at start, its own searches, its capture), so Ducter adds no recall: never
   * both (research/48 M1). ducter: the check says it is absent there, or has nothing to say yet
   * (no nmem there, a worker too old to ask, not checked yet), so Ducter's recall (≤ 4 short
   * notes) and read-only memory_search stand in. none: a browser place (D62) or memory off.
   */
  function memoryMode(place: Place, harness: string): "plugin" | "ducter" | "none" {
    if (place.kind === "browser" || !memoryOn()) return "none";
    const device = "device" in place ? place.device : undefined;
    if (core.memPluginIn?.(device, harness)) return "plugin";
    if (carriedKit(place, harness)) return "plugin";
    return core.taskMemory ? "ducter" : "none";
  }

  /** D417: Mem's two steps run by Ducter: memory on, not a browser place, and an agent the registry says has no per-session plugin (harness-facts memSteps). */
  function memSteps(place: Place, harness: string): boolean {
    return !!HARNESS_FACTS[harness as HarnessId]?.memSteps && memoryMode(place, harness) !== "none";
  }

  /**
   * D393: Mem's plugin goes with the task from the home: another computer, an agent whose plugin
   * the home has (Claude Code), none of the person's own there (theirs is reused, never doubled),
   * and an nmem there for its hooks to run (Ducter's own copy, D386). Else Ducter's own memory.
   */
  function carriedKit(place: Place, harness: string): boolean {
    const carry = core.memCarry;
    if (!carry || place.kind === "browser") return false;
    const device = "device" in place ? place.device : undefined;
    if (!device || device === "local" || core.memPluginIn?.(device, harness)) return false;
    return carry.nmemIn(device) && carry.kitFor("probe", harness, "http://127.0.0.1").length > 0;
  }

  /**
   * D168: the first turn, with the few memories that matter to the brief in front of it. Asked
   * once, capped in time, logged on the task's stream (what was read, never the text); nothing
   * found, memory off or Mem down: the turn as it was.
   */
  async function withKnown(t: TaskRt, turn: string, brief: string): Promise<string> {
    const port = core.taskMemory;
    const mode = memoryMode(t.card.place, t.card.harness);
    if (!port || mode === "none" || !brief.trim()) return turn;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<undefined>((r) => (timer = setTimeout(() => r(undefined), RECALL_MS)));
    const notes = await Promise.race([port.recall({ taskId: t.id, persona: t.persona, title: t.card.title, brief }).catch(() => undefined), late]).finally(() => clearTimeout(timer));
    if (!notes?.length) return turn;
    if (mode === "plugin") {
      // D304: the plugin gives its own context; only other tools' memories are named, by title.
      const named = othersTurn(notes);
      if (!named) return turn;
      const others = notes.filter((n) => n.id && n.from).slice(0, OTHERS_MAX.notes);
      logEvent(t, { role: "system", from: "runner", text: `named ${others.length} of your other tools' memories in the brief`, raw: { memory: "others", ids: others.map((n) => n.id ?? null), titles: others.map((n) => n.title) } });
      return named + turn;
    }
    const facts = recalledFacts(notes);
    logEvent(t, { role: "system", from: "runner", text: `recalled ${facts.length} from memory for the brief`, raw: { memory: "recall", ids: facts.map((n) => n.id ?? null), titles: facts.map((n) => n.title), recalled: facts } });
    return knownTurn(notes, partnerNameOf(t.persona)) + turn;
  }

  function newRt(id: string, persona: string, card: TaskCard, spec: SessionSpec, ops: PlaceOps = localOps, dataDir?: string): TaskRt {
    return {
      ops,
      dataDir,
      id,
      persona,
      card,
      base: spec,
      spec: withBrowser(spec, undefined, partnerNameOf(persona)),
      running: false,
      reportedThisTurn: false,
      nudged: false,
      stallNoted: false,
      dropped: card.attention === "dropped",
      attention: card.attention,
      residency: card.residency,
      started: Promise.resolve(),
      // Codex may use its own Computer Use in any place: the tripwire watches every Codex task.
      ...(spec.harness === "codex" ? { guard: computerUseGuard({ chromeOnly: true }) } : {}),
      compactions: 0,
      saveAsked: false,
      prefix: [],
      owed: [],
      held: card.held ? structuredClone(card.held) : [],
      steers: [],
    };
  }

  // ---------- recovery: rebuild tasks from the Log after a restart ----------
  // Every known task becomes addressable again (send resumes its native session by id).
  // Tasks that were mid-turn when the process died are resumed and told to carry on.
  const recovered: TaskRt[] = [];
  // The latest task_open of each task: a task opened before its brief was written (D120) logs a
  // second one with the brief, and a retitle logs one with the new title.
  const opens = new Map<string, LogEvent>();
  for (const e of core.log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["task_open"] })) opens.set((e.body as Bodies["task_open"]).taskId, e);
  for (const e of opens.values()) {
    const open = e.body as Bodies["task_open"];
    const card = core.tasks.get(open.taskId);
    if (!card || tasks.has(open.taskId)) continue;
    // D204: the card's place is the one after any folder_moved (the Log's own task_open keeps the
    // old path); the recovery works in the moved folder, not the one it was opened in.
    const place = card.place;
    const ops = opsFor(place);
    // A worker's cwd is on the worker; it was planned there and recorded in the place.
    const cwd = ops.device ? remoteCwd(place) : cwdOf(place, open.taskId, core.dataDir);
    // After a switch (D89) the card holds who does it now, not who it opened with.
    const now = { ...(card.body ? { ...open, harness: card.body.harness, model: card.body.model, effort: card.body.effort } : open), place };
    if (!now.effort) delete now.effort;
    // D-PENDING: an account is the opening agent's; a later move says its own (accountMoved below).
    if (now.harness !== open.harness) delete now.account;
    const t = newRt(open.taskId, e.persona, card, specFor(open.taskId, now, cwd), ops, ops.device ? dataDirFromCwd(cwd, open.taskId) : core.dataDir);
    if (open.language) t.lang = open.language;
    let asked = false; // D142: it asked before changing a folder it couldn't copy
    for (const ev of core.log.read({ stream: stream(open.taskId), kinds: ["task_event"], limit: 50_000 })) {
      const raw = (ev.body as Bodies["task_event"]).raw as { sessionId?: string; harness?: string; cwd?: string; kind?: string; compactions?: number; switched?: { from: string; to?: string; back?: boolean }; moved?: unknown; folder?: { ask?: string; direct?: boolean }; accountMoved?: { to?: number } } | undefined;
      // D-PENDING: moved to another account of the same agent: it resumes there (the same session id).
      if (raw?.accountMoved) {
        const to = raw.accountMoved.to;
        for (const x of [t.base, t.spec]) to && to > 1 ? (x.account = to) : delete x.account;
      }
      if (raw?.sessionId) {
        t.sessionId = t.loggedSessionId = raw.sessionId;
        t.handedFrom = t.backFrom = undefined;
        if (raw.harness) (t.past ??= {})[raw.harness] = raw.sessionId;
      }
      if (raw?.sessionId && raw.cwd && ops.device) t.spec.cwd = t.base.cwd = raw.cwd;
      if (raw?.kind === "compaction_ended" && raw.compactions) t.compactions = raw.compactions;
      // Moved to another agent (D89): the session ids before it are the old agent's; ignore them.
      // D282: switched back to an agent whose own session it had: that one resumes.
      if (raw?.switched) {
        t.gen = (t.gen ?? 0) + 1; // D778 (fencing): the same count as when it was logged
        delete t.base.account; // another agent runs on its own sign-in
        delete t.spec.account;
        if (raw.moved) t.past = undefined; // another computer: the old sessions stayed there
        const back = raw.switched.back && raw.switched.to ? t.past?.[raw.switched.to] : undefined;
        t.sessionId = back;
        t.loggedSessionId = undefined;
        t.handedFrom = raw.switched.from;
        t.backFrom = back ? raw.switched.from : undefined;
      }
      if (raw?.folder?.ask) asked = true;
      if (raw?.folder?.direct) (asked = false), (t.direct = true);
    }
    // Still waiting for that answer: the answer sends the turn it held (from the brief again).
    if (asked && t.attention === "needs_you") t.gated = { text: kickoff(open.title) };
    tasks.set(open.taskId, t);
    recovered.push(t);
  }
  for (const t of recovered) {
    const was = t.attention;
    if (t.residency === "hot" || t.residency === "warm" || t.residency === "provisioning") setState(t, was, "parked");
    if (was !== "working" && was !== "queued") continue;
    // Cut off before its brief arrived (D120): it never did anything, so it never starts.
    if (!opens.get(t.id) || !(opens.get(t.id)!.body as Bodies["task_open"]).brief.trim()) {
      t.dropped = true;
      setState(t, "dropped", "archived", "not started");
      continue;
    }
    t.started = (async () => {
      try {
        await Bun.sleep(0); // let the caller finish wiring (registerTaskTools, partner)
        if (t.sessionId || t.handedFrom) {
          logEvent(t, { role: "system", from: "runner", text: "main process restarted; resuming the session" });
          const seed = await resumeOrSeed(t);
          await sendTurn(t, seed || RESUME_AFTER_RESTART, "runner");
        } else {
          await t.ops.provision({ place: t.card.place, cwd: t.spec.cwd });
          await startSession(t, false);
          await sendTurn(t, kickoff(t.card.title), "runner");
        }
      } catch (err) {
        if (isOffline(err)) return deviceLost(t, true);
        if (neverStarted(t)) return startFailed(t, err); // D472: why it couldn't start, with its fix
        const reason = preview(err instanceof Error ? err.message : String(err), 500);
        logEvent(t, { role: "system", from: "runner", text: `failed to resume after restart: ${reason}` });
        setState(t, "failed", "parked", reason);
      }
    })();
  }

  /** Opens a task; `brief` still being written (a promise) starts the session before it arrives (D120). */
  /**
   * D522: a new repository task's branch, named once before its place is planned: the cheap
   * model's ASCII words from the title (and the repository's own branch convention, read where it
   * is), else the fallback. A place that already has a branch or a worktree keeps it (a task from
   * before, a move, a continue). Recorded on the task with its place.
   */
  async function nameFor(place: Place | undefined, ops: PlaceOps, taskId: string, title: string, todo?: string): Promise<{ branch: string; how: "model" | "fallback"; why?: string } | undefined> {
    if (place?.kind !== "repo" || place.branch || place.worktree) return undefined;
    const rules = ops.device && !ops.device.online() ? undefined : await ops.branchRules?.(place).catch(() => undefined);
    const ask = core.branchAsk ? (prompt: string) => core.branchAsk!(prompt) : undefined;
    const n = await nameBranch({ title, taskId, ...(todo ? { number: todo } : {}), ...(rules ? { rules } : {}), ...(ask ? { ask } : {}) });
    if (n.how === "fallback" && ask) console.warn(`[runner] ${taskId}: branch ${n.branch} (fallback: ${n.why})`);
    return n;
  }
  const withBranch = (place: Place | undefined, branch: string | undefined): Place | undefined => (branch && place?.kind === "repo" && !place.branch && !place.worktree ? { ...place, branch } : place);

  async function open(input: Parameters<Runner["openTask"]>[0], briefIn: string | Promise<string>, mediaIn?: Promise<MediaRef[]>): Promise<TaskCard> {
    const id = newId();
    // D522: the branch's words are written while who does it is chosen (a repo stays where it is).
    const naming = nameFor(input.place, opsFor(input.place), id, input.title.trim() || "Untitled task", input.todo);
    // Who does it (D89): the person's rules, the limits and Use it for tasks, through core's
    // chooser; a pick this runner can't run (or no device info) keeps the old default.
    const you = input.origin === "you"; // D128: the user opened it; a harness given is their pick
    const picked = await core.bodies?.choose({ title: input.title, brief: input.brief, place: input.place, harness: input.harness, model: input.model, ...(input.effort ? { effort: input.effort } : {}), ...(you ? { by: "you" as const } : {}), ...(input.needs ? { needs: input.needs } : {}), ...(input.workKind ? { workKind: input.workKind } : {}), ...(input.bound ? { bound: input.bound } : {}), ...(input.persona ? { persona: input.persona } : {}), ...(input.unattended ? { unattended: true as const } : {}) });
    // D777 (#365): the refusal's facts ride on the error, so the partner says the person's line in their language.
    if (picked && "none" in picked) throw Object.assign(new Error(picked.none), "said" in picked && picked.said ? { said: picked.said } : {});
    // D372: the kind of work, as the partner said it or as Ducter read it from its needs and place.
    const workKind = input.workKind ?? (picked && "workKind" in picked ? picked.workKind : undefined);
    const pick = picked && (HARNESSES.includes(picked.harness as HarnessId) || acpAgentOn(picked.harness, (picked as { device?: string }).device)) ? picked : undefined;
    // D202: an effort is sent only when the chosen model on its computer offers it (core checks
    // it against the agent's own list); else it is left out, with one line in the task.
    const effort = input.effort ? (pick ? pick.effort : undefined) : undefined;
    const effortDropped = input.effort && !effort ? (pick?.effortDropped ?? `effort ${input.effort} was left out: couldn't check which efforts the model offers here`) : undefined;
    // D157: the computer goes with who: the pick's computer becomes the place's (a repo or a
    // folder stays where it is; browsing work gets a browser place there).
    if (pick?.device) input = { ...input, place: placeOn(input.place, pick.device, input.needs) };
    // The pick's model goes with it (the card says what runs); a model the caller named for
    // another agent never rides along when the pick moved.
    if (pick) {
      const { model: asked, ...rest } = input;
      const keep = pick.model ?? (pick.harness === input.harness ? asked : undefined);
      input = { ...rest, harness: pick.harness, ...(keep ? { model: keep } : {}) };
    }
    // D-PENDING (where.md §21): the ranking put it on one of the agent's extra accounts on this computer.
    // Only on the home: a worker's extra accounts are not offered yet (design/todo.md).
    const account = pick?.account && pick.account > 1 && moreAccounts(pick.harness) && (!pick.device || pick.home) ? pick.account : undefined;
    // A model from the tier table alone (no rule, no pin) gives way to DUCTER_TASK_MODEL below.
    const ranked = !!pick && ["default", "limit", "unavailable", "kind"].includes(pick.why.kind);
    // D85: the partner's choice; else the first account the user lets tasks use (Settings
    // taskAccounts; a missing entry is enabled), in first-wave order.
    const accounts = core.settings?.get().taskAccounts ?? {};
    const enabled = (x: HarnessId) => accounts[x]?.enabled !== false;
    const h = (input.harness ?? opts.defaultHarness ?? HARNESSES.find(enabled) ?? "claude-code") as HarnessId;
    if (!HARNESSES.includes(h) && !acpAgentOn(h, deviceOf(input.place))) throw new Error(`unknown harness ${input.harness}`);
    if (input.harness && !enabled(h)) throw new Error(`the user switched ${harnessName(h)} off for tasks; leave harness out or ask them`);
    const title = input.title.trim() || "Untitled task";
    const named = await naming;
    input = { ...input, place: byId(withBranch(input.place, named?.branch)) };
    // Where it runs: this machine, or a worker. D157: a worker that is asleep or can't be reached
    // right now doesn't refuse the task: it waits for it there and starts when it's back.
    const ops = opsFor(input.place);
    // #386: a skill reference's SKILL.md made readable on the computer it runs on now: its own
    // path there, or the home's text in the words (never a path that computer can't read).
    const carry = (s: string) => core.skillCarry?.(s, devOf(ops)) ?? s;
    briefIn = typeof briefIn === "string" ? carry(briefIn) : briefIn.then(carry);
    const away = ops.device && !ops.device.online() ? ops.device : undefined;
    // D538: heavy work where there is no room now: it waits there, planned when it starts.
    const roomy = !away && pick?.waits === "room" && !!core.bodies?.room;
    const project = input.project ?? "";
    const persona = input.persona || core.persona.id;
    const partnerName = partnerNameOf(persona);
    let resolved: ResolvedPlace = { place: input.place ?? { kind: "none" }, cwd: "" };
    let sidecar: BrowserSidecar | undefined;
    let sidecarInput: SidecarInput | undefined;
    if (!away && !roomy) {
      resolved = await ops.plan(input.place, id, title);
      // A worker plans its own place; it can't turn it into something this machine then runs
      // (a browser place's browser is the worker's own, D157).
      if (ops.device && resolved?.place?.kind !== (input.place?.kind ?? "none")) throw new Error(`${ops.device.name} answered with a different kind of place`);
      // Throws before the task exists when a browser place is unavailable (the partner says why).
      sidecarInput = { place: resolved.place, persona, taskId: id, dataDir: core.dataDir, partnerName, harness: h, ...(typeof briefIn === "string" && briefIn ? { brief: briefIn } : {}), ...(input.needs?.buy ? { buy: true } : {}) };
      sidecar = await sidecarFor(ops, sidecarInput);
    }

    // The partner's, a rule's or the person's choice wins; else DUCTER_TASK_MODEL; else the
    // ranking's model; else the harness default.
    const fixed = h === "claude-code" ? (opts.defaultModel ?? opts.taskModel ?? process.env.DUCTER_TASK_MODEL) || undefined : undefined;
    const model = (ranked && fixed) || input.model || fixed;
    const later = typeof briefIn !== "string";
    // D654 (private research, 2026-11-27 §3.2): the project's identity is core's, stamped once at open. A
    // caller that already knows it (New task, a routine) passes it; otherwise core reads the
    // repository's origin here, so every card, replay and client has the same key.
    const projectId =
      !input.projectKey && (resolved.place.kind === "repo" || resolved.place.kind === "folder") && core.projectKeyFor
        ? await core.projectKeyFor(resolved.place).catch(() => undefined)
        : undefined;
    const projectKey = input.projectKey ?? projectId?.key;
    const projectName = input.projectName ?? projectId?.name;
    const projectGroup = input.projectGroup ?? (projectKey ? undefined : workKind === "errand" ? "computer" : undefined);
    const body: Bodies["task_open"] = { taskId: id, title, project, place: resolved.place, harness: h, model, ...(effort ? { effort } : {}), ...(account && h === pick?.harness ? { account } : {}), ...(projectKey ? { projectKey, ...(projectName ? { projectName } : {}) } : {}), ...(projectGroup ? { projectGroup } : {}), brief: typeof briefIn === "string" ? briefIn : "", ...(!later && input.media?.length ? { media: input.media } : {}), ...(input.language ? { language: input.language } : {}), ...(you ? { origin: "you" as const } : {}), ...(input.from ? { from: input.from } : {}), ...(input.from && input.fromStep ? { fromStep: input.fromStep, ...(input.fromCommit ? { fromCommit: input.fromCommit } : {}) } : {}), ...(input.needs && Object.keys(input.needs).length ? { needs: input.needs } : {}), ...(workKind ? { workKind } : {}), ...(input.bound ? { bound: input.bound } : {}), ...(input.replaces ? { replaces: input.replaces } : {}), ...(input.adopt ? { outside: { agent: input.adopt.agent, sessionId: input.adopt.sessionId, startedAt: input.adopt.startedAt, ...(input.adopt.note !== undefined || input.adopt.fresh ? { handed: true as const } : {}), ...(input.adopt.ongoing ? { ongoing: true as const } : {}) } } : {}), ...((u) => (u ? { untrusted: u } : {}))(untrustedOf(input.untrusted)) };
    const opened = core.log.append({ persona, stream: stream(id), origin: "system", kind: "task_open", body });
    core.log.append({ persona, stream: stream(id), origin: "system", kind: "body_selected", body: { taskId: id, harness: h, ...(agentNameOf(h) ? { name: agentNameOf(h) } : {}), ...(model ? { model } : {}), ...(effort ? { effort } : {}), why: pick?.why ?? { kind: input.harness ? (you ? "you" : "partner") : "default" } } });
    const card: TaskCard = {
      taskId: id,
      persona,
      title,
      project,
      ...(projectKey ? { projectKey, ...(projectName ? { projectName } : {}) } : {}),
      ...(projectGroup ? { projectGroup } : {}),
      ...(workKind ? { workKind } : {}),
      ...(body.untrusted ? { untrusted: body.untrusted } : {}),
      place: resolved.place,
      harness: h,
      model,
      ...(effort ? { effort } : {}),
      attention: "queued",
      residency: "provisioning",
      openedAt: opened.ts,
      updatedAt: opened.ts,
    };
    const t = newRt(id, persona, card, specFor(id, body, resolved.cwd, !later, resolved.dataDir ?? core.dataDir), ops, resolved.dataDir ?? core.dataDir);
    if (sidecar) (t.sidecar = sidecar), (t.sidecarInput = sidecarInput);
    t.spec = withBrowser(t.base, sidecar, partnerName);
    if (input.language) t.lang = input.language;
    tasks.set(id, t);
    if (named) logEvent(t, { role: "system", from: "runner", raw: { branchNamed: { branch: named.branch, how: named.how, ...(named.why ? { why: named.why } : {}) } } });
    if (effortDropped) {
      console.warn(`[runner] ${id}: ${effortDropped}`);
      logEvent(t, { role: "system", from: "runner", text: effortDropped, raw: { effortDropped: input.effort } });
    }
    const start: StartCtx = { body, later, briefIn, ...(mediaIn ? { mediaIn } : {}), title, persona, partnerName };
    if (away) {
      // D157: 在等 · MacBook 睡着了. It starts there when the computer is back (no push, A3).
      const asleep = pick?.waits === "asleep" || !!core.workers?.list().find((w) => w.id === away.id || w.name === away.name)?.asleep;
      core.tasks.setState(id, "blocked", "offline", (asleep ? asleepReason : unreachableReason)(away.name));
      logEvent(t, { role: "system", from: "runner", text: `waiting for ${away.name}: it starts there when it's back`, raw: { device: away.id, name: away.name, waits: asleep ? "asleep" : "unreachable" } });
      waitThere(t, start);
      // The best computer sleeps and another could do it now, visibly differently: one line, wait by default.
      if (pick?.waits && pick.now) askWhere(t, pick, you);
      return core.tasks.get(id) ?? card;
    }
    if (roomy) {
      // D538: 在等 hel 腾出内存 / Waiting for room on hel. It starts the moment there is (hel, 2026-11-24:
      // one task's tsc×3, Playwright and Vite at once on 7.6 GB with no swap stopped the home).
      const name = ops.device?.name ?? pick?.why.where?.device ?? core.homeDevice?.()?.name ?? "this computer";
      core.tasks.setState(id, "blocked", "provisioning", roomReason(name));
      logEvent(t, { role: "system", from: "runner", text: `waiting for room on ${name}: heavy work starts there when it has the memory free`, raw: { device: pick?.deviceId ?? "local", name, waits: "room" } });
      waitRoom(t, start, pick?.deviceId ?? "local");
      return core.tasks.get(id) ?? card;
    }
    core.tasks.setState(id, "queued", "provisioning");
    t.started = input.adopt ? adopt(t, input.adopt, resolved) : launch(t, start, resolved);
    return core.tasks.get(id) ?? card;
  }

  /**
   * D299: a session the person ran in their own agent outside Ducter becomes this task. Its
   * conversation goes into the task's history (the transcript shows it as earlier turns); then
   * the same agent resumes that very session by its id, in its own folder (the agent appends to
   * its file as it does by hand), or another agent starts there from what the session said
   * (D282's condensed start). Ducter never writes the session's file itself.
   */
  async function adopt(t: TaskRt, a: NonNullable<Parameters<Runner["openTask"]>[0]["adopt"]>, resolved: ResolvedPlace): Promise<void> {
    // D809: a transcript too big to resume is carried on by a new session of the same agent.
    const same = a.agent === t.base.harness && !a.fresh;
    // The person worked in this folder directly by hand; their own tools (git) are its undo.
    t.direct = true;
    logEvent(t, { role: "system", from: "runner", raw: { folder: { direct: true } } });
    logEvent(t, { role: "system", from: "runner", text: `carried on from a ${harnessName(a.agent)} session started outside Ducter`, raw: { outside: { agent: a.agent, at: a.startedAt, turns: a.turns.length }, ...(same ? { sessionId: a.sessionId, harness: a.agent } : {}) } });
    for (const turn of a.turns) logEvent(t, { role: turn.role, ...(turn.role === "user" ? { from: "user" as const } : {}), text: preview(turn.text, 16 * 1024), raw: { outside: true, ...(turn.at ? { at: turn.at } : {}) } });
    // D809: the session's own hand-over is the task's first checkpoint: every new session of it
    // (a resume refused or too slow, D804; a compaction; a move) starts from it, never from nothing.
    if (a.note?.trim()) core.log.append({ persona: t.persona, stream: stream(t.id), origin: "task", kind: "checkpoint", body: { taskId: t.id, text: a.note.trim().slice(0, 4000) } });
    t.outsideSeed = { ...(a.summary ? { summary: a.summary } : {}), ...(a.ongoing ? { ongoing: a.ongoing } : {}) };
    if (a.fresh) logEvent(t, { role: "system", from: "runner", text: `its ${harnessName(a.agent)} transcript is too large to resume; a new session carries it on from its own summary, its hand-over and its last turns`, raw: { fresh: "large" } });
    if (same) {
      t.sessionId = a.sessionId;
      (t.past ??= {})[a.agent] = a.sessionId;
      // A rejected resume falls back to what the session said, like another agent would get.
      t.handedFrom = a.agent;
      t.outsideOver = true;
    } else {
      if (a.agent !== t.base.harness) logEvent(t, { role: "system", from: "runner", text: `switched from ${a.agent} to ${t.base.harness}`, raw: { switched: { from: a.agent, to: t.base.harness } } });
      t.handedFrom = a.agent;
      t.outsideOver = true;
    }
    try {
      await t.ops.provision(resolved);
      const seed = await resumeOrSeed(t);
      t.handedFrom = undefined;
      t.outsideOver = undefined;
      if (t.dropped) return;
      const told = `${ADOPTED} It began in ${harnessName(a.agent)} on ${a.startedAt.slice(0, 10)}, in ${t.spec.cwd}${same && !seed ? "; this is that same session, resumed, so its earlier turns are yours" : ""}.`;
      // D809: what the session said as it handed itself over, in its own words.
      const handed = a.note?.trim() ? `\n\n${handedNote(a.note.trim(), a.ongoing)}` : a.ongoing ? `\n\n${handedNote("", a.ongoing)}` : "";
      const first = (seed ? `${told}\n\n${seed}` : told) + handed;
      if (!a.ask) await sendTurn(t, first, "ducter");
      else {
        // D376: carried on from the conversation with what the person asks of it now: one turn says
        // both; the transcript shows Ducter's hairline, then the ask as Ducter's words to it.
        logInput(t, first, "ducter", "turn");
        logInput(t, a.ask, "partner", "turn");
        await sendTurn(t, seedThen(first, a.ask), "ducter", true);
      }
    } catch (err) {
      if (isOffline(err)) return deviceLost(t, true);
      await startFailed(t, err);
    }
  }


  /**
   * A task that couldn't start. D395: when its place is the cause (no repository or folder there,
   * a clone that failed), core says why in the person's words and finds the fixes (another
   * computer's copy, a clone here), so the card shows the cause and what to tap, never a bare path.
   * D415: every other failure too (a repository another git held, an agent that couldn't start, its
   * computer gone): a word for why and 再试一次 that asks again, fresh. The raw message stays in
   * the task's own record for whoever reads the steps.
   */
  async function startFailed(t: TaskRt, err: unknown): Promise<void> {
    const reason = preview(err instanceof Error ? err.message : String(err), 500) ?? "";
    const problem = startProblem(reason);
    const device = t.ops.device?.id ?? "local";
    const fallback = (): CantStart & { line: string } => ({ why: problem.why, computer: t.ops.device?.name ?? "", what: "", ...(problem.path ? { path: problem.path } : {}), line: reason });
    const cant = (await core.places?.cantStart(t.id, { ...problem, device }).catch(() => undefined)) ?? fallback();
    withAgentWords(t, cant, reason, device);
    // D698 (#289): OAR refused a session that would have run a model other than the one
    // asked for (codex's readback, "kept model X although Y was requested"). The task says so in
    // one clear line, never a silent substitute.
    const modelRefused = /kept model (\S+) although (\S+) was requested/.exec(reason);
    const { line, ...card } = cant;
    logEvent(t, {
      role: "system", from: "runner", text: `failed to start: ${reason}`,
      raw: { cant: card, ...(modelRefused ? { modelRefused: { asked: modelRefused[2]!, reported: modelRefused[1]! } } : {}) },
    });
    if (t.dropped) return;
    t.attention = "failed";
    t.residency = "archived";
    core.tasks.setState(t.id, "failed", "archived", line || reason, card as CantStart);
  }

  /** D415/D472: the agent's own words, one line; for what is truly unknown, a few lines behind 看看为什么. */
  function withAgentWords(t: TaskRt, cant: CantStart, reason: string, device: string) {
    const lines = reason.split("\n").map((l) => l.replace(/^(Error: )+/, "").trim()).filter((l) => l && !/^at\s|^\s*at\s/.test(l));
    // D549: the agent's own line alone (its stderr), never Ducter's English lead before it.
    if (["agent", "not_installed", "signed_out", "old", "refuses_root", "other"].includes(cant.why) && !cant.detail && lines[0]) cant.detail = lines[0].replace(/^.{1,40}? (?:exited as it started|refuses to run as root, and Ducter runs as root on this computer): /, "").slice(0, 160);
    if (cant.why === "other" && !cant.more && lines.length > 1) cant.more = lines.slice(0, 6).join("\n").slice(0, 600);
    if (!cant.harness) cant.harness = t.base.harness;
    if (!cant.device) cant.device = device;
  }

  /** #363: the person's answer this task still owes a delivery of (it goes first with the next words that reach it). */
  function owe(t: TaskRt, text: string, seq: number) {
    if (!t.owed.some((o) => o.seq === seq)) t.owed.push({ text, seq });
  }

  /**
   * #363: a task that had run couldn't be brought back to take what it was sent (its agent gone
   * from that computer, a sign-in, an error as it started). Its state is made true, failed with a
   * cause (`cant.resume`): out of 在做 (D712's acting ends with the change), its card and the
   * conversation's card say 没能接着做 and why, and the same general paths as a start that failed
   * take it from there: the ladder (mend.ts) hands it to the partner, the push says it. The words
   * that didn't get through say why inline in its steps (`undelivered` names them). The same cause
   * again on a card that already said it (a restart's re-send, 再试一次) is told nobody again (mend.ts).
   */
  async function cantCarryOn(t: TaskRt, err: unknown, undelivered?: number): Promise<void> {
    const reason = preview(err instanceof Error ? err.message : String(err), 500) ?? "";
    const problem = startProblem(reason);
    const device = t.ops.device?.id ?? "local";
    const got = await core.places?.cantStart(t.id, { ...problem, device, resume: true }).catch(() => undefined);
    const { line, ...cant }: CantStart & { line: string } = got ?? { why: problem.why, computer: t.ops.device?.name ?? "", what: ["agent", "not_installed", "signed_out", "old", "refuses_root", "slow", "other"].includes(problem.why) ? harnessName(t.base.harness) : "", line: reason };
    cant.resume = true;
    withAgentWords(t, cant, reason, device);
    logEvent(t, { role: "system", from: "runner", text: `delivery failed: could not start the session: ${preview(String(err), 400)}`, raw: { cant, ...(undelivered !== undefined ? { undelivered } : {}) } });
    if (t.dropped) return;
    t.attention = "failed";
    t.residency = "parked";
    core.tasks.setState(t.id, "failed", "parked", line || reason, cant);
  }

  /** Provision the place, start the session, and send the first turn (the brief, once written). */
  async function launch(t: TaskRt, c: StartCtx, resolved: ResolvedPlace): Promise<void> {
    const id = t.id;
    let briefed = !c.later;
    t.launching = true;
    try {
      await launchBody();
    } finally {
      t.launching = false;
    }
    // D549: the agent took the first turn and then ended at once with an error, after the send
    // returned: the same start failure, with its words (Claude Code as root, in a container).
    if (t.exitedEarly && !t.session && !t.dropped && currentAttention(t) !== "failed" && !turnedBefore(t)) await startFailed(t, new Error(t.exitedEarly));
    return;
    async function launchBody() {
    try {
      await t.ops.provision(resolved);
      await t.sidecar?.ready();
      await startSession(t, false);
      let first = kickoff(c.title);
      let briefText = c.body.brief;
      let media = c.body.media;
      if (c.later) {
        // The session is up (or coming up) while the partner finishes the brief.
        let text: string;
        try {
          text = await c.briefIn;
        } catch {
          // Never briefed (the partner's call changed or failed): gone before it did anything.
          if (t.dropped) return;
          t.dropped = true;
          setState(t, "dropped", "archived", "not started");
          const s = t.session;
          t.session = undefined;
          await s?.close().catch(() => {});
          await t.sidecar?.close().catch(() => false);
          // Its worktree and branch go too: nothing was done there (live run, research/108: an
          // early open replaced by the partner's full call left both in the person's repo).
          if (resolved.place.kind === "repo") await t.ops.archive(resolved.place, { unstarted: true }).catch(() => undefined);
          return;
        }
        if (t.dropped) return;
        media = c.mediaIn ? await c.mediaIn.catch(() => []) : undefined;
        // The briefed task_open is the one the registry, recovery and hand-offs read.
        const full = { ...c.body, place: resolved.place, brief: text, ...(media?.length ? { media } : {}) };
        core.log.append({ persona: c.persona, stream: stream(id), origin: "system", kind: "task_open", body: full });
        briefed = true;
        t.base = { ...specFor(id, full, resolved.cwd, true), cwd: t.base.cwd };
        t.spec = withBrowser(t.base, t.sidecar, c.partnerName);
        first = briefTurn(text, c.title);
        briefText = text;
      }
      if (t.dropped) return;
      first = await withKnown(t, first, briefText);
      if (t.dropped) return;
      if (c.then) first = seedThen(first, c.then);
      await sendTurn(t, first, "runner", false, media?.length ? media : undefined);
    } catch (err) {
      if (isOffline(err)) return deviceLost(t, true);
      await startFailed(t, err);
      // D472: opened early (D120) and failed before its brief came: the brief is still kept, so
      // 再试一次 or 选一个文件夹 starts it with its brief, never with its title alone.
      if (!briefed) void keepBrief(t, c);
    }
    }
  }

  async function keepBrief(t: TaskRt, c: StartCtx): Promise<void> {
    let text: string;
    try {
      text = await c.briefIn;
    } catch {
      return; // never briefed: the partner's call changed or failed
    }
    if (!text || t.session || t.sessionId) return;
    const media = c.mediaIn ? await c.mediaIn.catch(() => []) : undefined;
    const last = core.log.read({ stream: stream(t.id), kinds: ["task_open"], limit: 50 }).at(-1)?.body as Bodies["task_open"] | undefined;
    if (!last || last.brief) return;
    core.log.append({ persona: c.persona, stream: stream(t.id), origin: "system", kind: "task_open", body: { ...last, brief: text, ...(media?.length ? { media } : {}) } });
  }

  /** D395: the start again itself (restartAt's and reopen's), under t.restarting. */
  async function restartNow(t: TaskRt, place: Place, o?: { clearLock?: boolean; then?: { text: string; from: "user" | "partner"; clientId?: string } }): Promise<{ ok: boolean; message?: string }> {
    const taskId = t.id;
    await t.started.catch(() => {});
    if (t.session || t.sessionId) return { ok: false, message: "It has started already; move it to another computer instead." };
    const ops = opsFor(place);
    if (ops.device && !ops.device.online()) return { ok: false, message: `${ops.device.name} can't be reached right now.` };
    const opened = core.log.read({ stream: stream(taskId), kinds: ["task_open"], limit: 50 }).at(-1)?.body as Bodies["task_open"] | undefined;
    if (!opened) return { ok: false, message: "This task's brief isn't in the Log." };
    // D522: a start again keeps the name it had (never planned twice into two names), else names it now.
    const had = opened.place?.kind === "repo" ? opened.place.branch : undefined;
    place = withBranch(place, had ?? (await nameFor(place, ops, taskId, t.card.title))?.branch) ?? place;
    let resolved: ResolvedPlace;
    try {
      resolved = await ops.plan(place, taskId, t.card.title);
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    }
    if (o?.clearLock) resolved = { ...resolved, clearLock: true };
    t.ops = ops;
    t.dropped = false;
    const body: Bodies["task_open"] = { ...opened, place: resolved.place, harness: t.base.harness, ...(t.base.model ? { model: t.base.model } : {}) };
    core.log.append({ persona: t.persona, stream: stream(taskId), origin: "system", kind: "task_open", body });
    t.card = { ...t.card, place: resolved.place };
    t.base = { ...specFor(taskId, body, resolved.cwd, true), harness: t.base.harness, ...(t.base.model ? { model: t.base.model } : {}), ...(t.base.effort ? { effort: t.base.effort } : {}) };
    t.spec = withBrowser(t.base, t.sidecar, partnerNameOf(t.persona));
    logEvent(t, { role: "system", from: "runner", text: `starting again on ${ops.device?.name ?? "this computer"}`, raw: { restarted: { device: ops.device?.id ?? "local", ...(resolved.clone ? { clone: true } : {}) } } });
    setState(t, "queued", "provisioning");
    t.started = launch(t, { body, later: false, briefIn: body.brief, title: t.card.title, persona: t.persona, partnerName: partnerNameOf(t.persona), ...(o?.then ? { then: o.then.text } : {}) }, resolved);
    return { ok: true };
  }

  /** D472: the guard holds until the launch it began settles, so a second tap meanwhile is the same start. */
  function settleRestart(t: TaskRt) {
    const started = t.started;
    void started.catch(() => {}).finally(() => {
      if (t.started === started) t.restarting = false;
    });
  }

  /** D157: a task waiting for its computer starts there as soon as it is back. */
  function waitThere(t: TaskRt, c: StartCtx, allowImmediate = true) {
    const d = t.ops.device;
    if (!d || disposed) return;
    t.waiting = c;
    t.offlineOff?.();
    t.offlineOff = undefined;
    if (allowImmediate && d.online()) {
      queueMicrotask(() => {
        if (!disposed && !t.dropped && !t.session && t.waiting === c) void beginThere(t, true);
      });
      return;
    }
    t.offlineOff = d.onOnline(() => {
      t.offlineOff?.();
      t.offlineOff = undefined;
      void beginThere(t);
    });
  }

  /** D538: a heavy task waits for room on its computer; each look asks core, and the first yes starts it. */
  function waitRoom(t: TaskRt, c: StartCtx, device: string) {
    t.waiting = c;
    clearInterval(t.roomTimer);
    let looking = false;
    t.roomTimer = setInterval(() => {
      if (t.dropped || t.session || !t.waiting) return void clearInterval(t.roomTimer);
      if (looking) return;
      looking = true;
      void core.bodies!.room!(device)
        .then((ok) => {
          if (!ok || t.dropped || !t.waiting) return;
          clearInterval(t.roomTimer);
          t.roomTimer = undefined;
          return beginThere(t);
        })
        .catch(() => {})
        .finally(() => (looking = false));
    }, opts.roomLookMs ?? ROOM_LOOK_MS);
    (t.roomTimer as { unref?: () => void }).unref?.();
  }

  /** D157: the computer a waiting task waits for is here (or the user moved it): plan and start. */
  async function beginThere(t: TaskRt, fromAlreadyOnline = false) {
    const c = t.waiting;
    if (disposed || !c || t.dropped || t.session) return;
    t.waiting = undefined;
    setState(t, "queued", "provisioning");
    let resolved: ResolvedPlace;
    try {
      resolved = await t.ops.plan(c.body.place, t.id, c.title);
      const input: SidecarInput = { place: resolved.place, persona: c.persona, taskId: t.id, dataDir: core.dataDir, partnerName: c.partnerName, harness: t.base.harness };
      const sc = await sidecarFor(t.ops, input);
      if (sc) (t.sidecar = sc), (t.sidecarInput = input);
    } catch (err) {
      if (isOffline(err)) {
        // Gone again before it started: keep waiting.
        setState(t, "blocked", "offline", unreachableReason(t.ops.device?.name ?? ""));
        return waitThere(t, c, !fromAlreadyOnline);
      }
      return startFailed(t, err);
    }
    // Planned there: the place as that computer resolved it (a worktree, a branch).
    const body = { ...c.body, place: resolved.place, harness: t.base.harness, ...(t.base.model ? { model: t.base.model } : {}) };
    // D472: written once: a place that planned to just what the last task_open says (a folder moved
    // here by moveWaiting, which wrote it) isn't written again in the same second.
    const last = core.log.read({ stream: stream(t.id), kinds: ["task_open"], limit: 50 }).at(-1)?.body;
    if (!c.later && JSON.stringify(last) !== JSON.stringify(body)) core.log.append({ persona: c.persona, stream: stream(t.id), origin: "system", kind: "task_open", body });
    t.card = { ...t.card, place: resolved.place };
    t.base = { ...specFor(t.id, body, resolved.cwd, !c.later), harness: t.base.harness, ...(t.base.model ? { model: t.base.model } : {}) };
    t.spec = withBrowser(t.base, t.sidecar, c.partnerName);
    logEvent(t, { role: "system", from: "runner", text: `${t.ops.device?.name ?? "this machine"} is here; starting`, raw: { device: t.ops.device?.id ?? "local", waits: false } });
    t.started = launch(t, { ...c, body }, resolved);
  }

  /**
   * D157 (where.md §4.4): one line with a default. Hold (the default, no countdown: waiting is
   * free) waits for the computer; Go does it now on the other one. The task hears nothing of it.
   */
  function askWhere(t: TaskRt, pick: NonNullable<Awaited<ReturnType<NonNullable<CoreApi["bodies"]>["choose"]>>> & { harness: string }, you: boolean) {
    // D538: a wait for room asks nothing: it starts by itself, and the person can move it.
    if (!("now" in pick) || !pick.now || !pick.waits || pick.waits === "room") return;
    const now = pick.now;
    const w = words(WHERE_WORDS, t.lang);
    const dev = pick.why.where?.device ?? pick.device ?? "";
    const other = now.name;
    const site = (t.waiting?.body.needs?.site ?? "") || undefined;
    const pin = you && pick.why.kind === "you";
    const where: WhereAsk = {
      kind: pin ? "pin" : "asleep",
      device: dev,
      state: pick.waits,
      other,
      ...(pin ? { agent: pick.harness } : {}),
      ...(now.harness !== pick.harness ? { otherAgent: now.harness } : {}),
      ...(site ? { site } : {}),
      ...(pick.uses ? { here: pick.uses } : {}),
      ...(now.uses ? { uses: now.uses } : {}),
      ...(now.needsSignIn ? { signIn: true } : {}),
      ...(now.uses === "chrome" && pick.uses !== "chrome" ? { widens: true } : {}),
    };
    pendingWhere.set(t.id, { now });
    const text = pin
      ? fill(w.pin, { agent: harnessName(pick.harness), dev })
      : fill(w.asleep, { dev, other, chrome: pick.uses === "chrome" ? w.chrome : "" });
    const q: Question = { id: "where", text, blocking: true, reversible: false, where };
    core.log.append({ persona: t.persona, stream: stream(t.id), origin: "task", kind: "report", body: { taskId: t.id, state: "needs_input", summary: text, questions: [q], evidence: [] } });
    // A card that waits on you, not a task that waits on a computer: the decision says both.
  }

  // D157: Go on a where ask moves a waiting task to the computer that can start now.
  const pendingWhere = new Map<string, { now: { device: string; deviceId: string; name: string; harness: string; model?: string } }>();
  const unsubscribeWhere = core.log.subscribe((e: LogEvent) => {
    if (e.kind === "decision") {
      const d = e.body as Bodies["decision"];
      if (d.where && d.taskId && pendingWhere.has(d.taskId)) whereDecisions.set(d.decisionId, d.taskId);
      return;
    }
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    const taskId = whereDecisions.get(r.decisionId);
    if (!taskId) return;
    whereDecisions.delete(r.decisionId);
    const p = pendingWhere.get(taskId);
    pendingWhere.delete(taskId);
    const t = tasks.get(taskId);
    if (!t || !p || r.option !== "go") {
      // Wait for it (the default): it still waits, said once.
      if (t && !t.dropped && t.waiting) setState(t, "blocked", "offline", asleepReason(t.ops.device?.name ?? ""));
      return;
    }
    void moveWaiting(t, p.now);
  });
  const whereDecisions = new Map<string, string>(); // decisionId -> taskId

  /** D157: the user chose "do it now on {other}": re-place the waiting task there and start it. */
  async function moveWaiting(t: TaskRt, now: { device: string; deviceId: string; name: string; harness: string; model?: string }) {
    const c = t.waiting;
    if (!c || t.dropped) return;
    t.offlineOff?.();
    t.offlineOff = undefined;
    const from = t.ops.device?.name ?? "";
    const place = placeOn(c.body.place.kind === "none" || c.body.place.kind === "browser" ? c.body.place : undefined, now.device, c.body.needs) as Place;
    const kept = c.body.place.kind === "repo" || c.body.place.kind === "folder" ? c.body.place : place;
    t.ops = opsFor(kept);
    const keepsEffort = now.harness === t.base.harness && (now.model ?? "") === (t.base.model ?? "");
    t.base = { ...t.base, harness: now.harness as HarnessId, ...(now.model ? { model: now.model } : {}) };
    if (!now.model) delete t.base.model;
    if (!keepsEffort) delete t.base.effort, delete c.body.effort;
    t.card = { ...t.card, place: kept, harness: now.harness, ...(now.model ? { model: now.model } : {}) };
    c.body = { ...c.body, place: kept, harness: now.harness, ...(now.model ? { model: now.model } : {}) };
    core.log.append({ persona: t.persona, stream: stream(t.id), origin: "system", kind: "task_open", body: c.body });
    const name = now.name;
    core.log.append({ persona: t.persona, stream: stream(t.id), origin: "user", kind: "body_selected", body: { taskId: t.id, harness: now.harness, ...(agentNameOf(now.harness) ? { name: agentNameOf(now.harness) } : {}), ...(now.model ? { model: now.model } : {}), ...(c.body.effort ? { effort: c.body.effort } : {}), why: { kind: "you", where: { device: name, kind: "you" } } } });
    logEvent(t, { role: "system", from: "runner", text: `moved from ${from} to ${name} before it started (the user chose now)`, raw: { device: now.deviceId, moved: { from, to: name } } });
    if (t.ops.device && !t.ops.device.online()) return waitThere(t, c);
    t.waiting = c;
    await beginThere(t);
  }

  // The archive horizon: once soon after start (tasks recovered from the Log), then periodically.
  // archiveSweepMs 0: no timer (tests call sweepArchive themselves).
  let sweeping = false;
  const sweep = () => {
    if (sweeping) return;
    sweeping = true;
    void sweepArchive()
      .catch((err) => console.warn("[runner] archive sweep:", (err as Error).message))
      .finally(() => (sweeping = false));
  };
  const sweepMs = opts.archiveSweepMs ?? 3600_000;
  const timed = archiveIdleMs > 0 && sweepMs > 0;
  const sweepFirst = timed ? setTimeout(sweep, 5_000) : undefined;
  const sweepTimer = timed ? setInterval(sweep, sweepMs) : undefined;
  (sweepFirst as { unref?: () => void } | undefined)?.unref?.();
  (sweepTimer as { unref?: () => void } | undefined)?.unref?.();

  async function mergeNow(taskId: string) {
    const t = get(taskId);
    const card = core.tasks.get(taskId) ?? t.card;
    const r = await t.ops.merge(card.place);
    if (!r.ok) return r;
    logEvent(t, { role: "system", from: "runner", text: r.message, raw: { effect: "merge", ref: r.ref } });
    await archiveAfterMerge(t, card.place);
    return r;
  }

  async function undoFolderNow(taskId: string, o: { path?: string; force?: boolean } = {}) {
    const t = get(taskId);
    if (!folderOf(t)) return { ok: false, message: "This task doesn't work in a folder." };
    // While it works there, putting the folder back would race it.
    if (isBusy(t)) return { ok: false, message: "It's still working in this folder. Stop it first, then undo." };
    const r = await t.ops.folder.undo(taskId, o);
    if (r.ok) logEvent(t, { role: "system", from: "runner", raw: { message: r.message, effect: o.path ? "folder_restore" : "folder_undo", ...(o.path ? { path: o.path } : {}) } });
    return r;
  }

  async function keepFolderNow(taskId: string) {
    const t = get(taskId);
    if (!folderOf(t)) return { ok: false, message: "This task doesn't work in a folder." };
    const r = await t.ops.folder.keep(taskId);
    if (r.ok) logEvent(t, { role: "system", from: "runner", raw: { message: r.message, effect: "folder_keep" } });
    return r;
  }

  // D148: what a restart mustn't cut short (a merge, an undo, a keep), and the hold an update
  // sets while it restarts Ducter.
  const inCritical = new Map<string, number>();
  const harnessHold = new Set<string>();
  let criticalHold: string | undefined;
  async function critical<R>(taskId: string, refused: R, fn: () => Promise<R>): Promise<R> {
    if (criticalHold) return refused;
    inCritical.set(taskId, (inCritical.get(taskId) ?? 0) + 1);
    try {
      return await fn();
    } finally {
      const n = (inCritical.get(taskId) ?? 1) - 1;
      if (n > 0) inCritical.set(taskId, n);
      else inCritical.delete(taskId);
    }
  }

  const runner: RunnerExt = {
    critical: () => [...inCritical.keys()],
    holdCritical(why) {
      criticalHold = why;
    },
    holdHarness(h, on) {
      if (on) harnessHold.add(h);
      else harnessHold.delete(h);
    },
    harness,

    sweepArchive,
    tidyPlan,

    // D206: report_to_main `show`: each file read where the task runs (only from its own folders)
    // and copied into the home's media; a file that can't be shown is a line back to the task.
    async shown(taskId: string, paths: string[]) {
      const t = tasks.get(taskId);
      const media: MediaRef[] = [];
      const refused: string[] = [];
      const evidenceDir = t?.dataDir ? join(t.dataDir, "evidence", taskId) : undefined;
      if (!t || !core.media) return { media, refused: paths.length ? ["pictures can't be shown here"] : [], ...(evidenceDir ? { evidenceDir } : {}) };
      for (const path of paths) {
        try {
          const f = await t.ops.shown({ path, cwd: t.spec.cwd ?? "", taskId });
          const ref = core.media.put(f.bytes, { name: f.name, from: { taskId }, files: true });
          if (!media.some((m) => m.id === ref.id)) media.push(ref);
        } catch (err) {
          refused.push(preview(err instanceof Error ? err.message : String(err), 200) ?? "couldn't show it");
        }
      }
      return { media, refused, ...(evidenceDir ? { evidenceDir } : {}) };
    },

    async checkEvidence(taskId, evidence) {
      const t = tasks.get(taskId);
      // A worker's place lives on that machine: its refs stay the task's word for now.
      if (!t || t.ops.device) return evidence;
      return checkEvidence(core.tasks.get(taskId)?.place ?? t.card.place, t.spec.cwd, evidence);
    },

    openTask: (input) => open(input, input.brief),
    // D120: the card, the place and the session start while the partner still writes the brief.
    openTaskEarly: (input, brief, media) => open({ ...input, brief: "" }, brief, media),

    async send(taskId, text, mode, from = "partner", clientId, media, opts) {
      const conversation = opts?.conversation === true;
      const t = get(taskId);
      if (typeof text !== "string" || (!text.trim() && !media?.length)) throw new Error("send needs non-empty text");
      if (t.dropped) throw new Error(`task ${taskId} was dropped`);
      await t.started.catch(() => {});
      // D325: a resend of words already held (the socket came back): held once.
      if (from === "user" && clientId && t.held.some((h) => h.id === clientId)) return { delivered: "queued" };
      // D282: the person's own /model and /effort in the task's composer: Ducter's switch, the same
      // meaning on every agent, the card kept true. Every other slash command goes to the harness.
      const slash = from === "user" && !media?.length ? slashOf(text, t.base.harness) : undefined;
      if (slash) return runSlash(t, slash, text, clientId);
      // #386: words that refer to a skill (a hand-over's note told to its lead) read it where this task runs.
      text = core.skillCarry?.(text, devOf(t.ops)) ?? text;
      // D288: the person's own Compact now on Claude Code (its /compact runs as typed): not work, so
      // a finished or waiting task keeps its state and owes no report after it (research/108).
      const compacting = from === "user" && !media?.length && t.base.harness === "claude-code" && text.trim() === "/compact";
      t.nudged = false;
      t.stallNoted = false;
      // D585: where the card stands before the person's words set it working (the turn they open).
      t.askedFrom = from === "user" && !isBusy(t) ? currentAttention(t) : undefined;
      // D282: a model or effort changed during the last turn: reopen with them before this one.
      if (t.retune && t.session && !isBusy(t)) await reopenForRetune(t);
      // D394: a round of the task's own, due after its session compacted: a fresh session.
      if (t.freshRound && from === "partner") await startRoundAfresh(t);
      if (t.gated) {
        // D142: the answer to "change this folder without a copy?". Go, or a reply the task
        // reads, sends the turn held for it; from here on it doesn't ask again.
        const held = t.gated.text;
        t.gated = undefined;
        t.direct = true;
        logInput(t, text, from, "turn", clientId, media, conversation);
        logEvent(t, { role: "system", from: "runner", raw: { folder: { direct: true } } });
        if (!t.session) await startSession(t, !!t.sessionId);
        await sendTurn(t, `${held}\n\n${noCopyAnswer(text)}`, "runner", false, media);
        return { delivered: "prompted" };
      }
      if (!t.session && neverStarted(t) && core.places && currentAttention(t) === "failed") {
        // D415: words to a task that never started (it failed before its agent did: hel's
        // 改进 Mem 常规设置页, 2026-11-20) start it: its place asked again, fresh (D395's 再试一次),
        // its brief first, these words after it. Never a resume of a session that was never there.
        logInput(t, text, from, "turn", clientId, media, conversation);
        const p = await core.places.replan(taskId, { action: "reopen" });
        if (!p.ok) {
          logEvent(t, { role: "system", from: "runner", text: `couldn't start it again: ${p.message}` });
          throw new Error(p.message);
        }
        const s = await runner.restartAt!(taskId, p.place, { then: { text: takeEdits(taskId, text), from: from === "ducter" ? "partner" : from, ...(clientId ? { clientId } : {}) } });
        if (!s.ok) throw new Error(s.message ?? "It couldn't start.");
        return { delivered: "prompted" };
      }
      if (!t.session) {
        const answer = opts?.answer === true;
        // #363: the answer as logged: now, or by the run before a restart (its re-send).
        const logAnswer = () => (opts?.logged !== undefined ? opts.logged : logInput(t, text, from, "turn", clientId, media, conversation, true).seq);
        if (t.ops.device && !t.ops.device.online()) {
          // Its worker is away: say so, and deliver nothing (the one who sent it hears the throw).
          if (!answer) throw new DeviceOfflineError(t.ops.device.name);
          // #363: an answer has nobody to hear a throw: it waits for its computer, as work in
          // flight does (D293's grace, then 等 {computer} / waiting for it), and goes when it is back.
          owe(t, text, logAnswer());
          deviceLost(t, true);
          return { delivered: "queued" };
        }
        // Parked (process gone or restarted): resume by native session id; with none (moved to
        // another agent) or a rejected resume, a new session from the brief + saved progress.
        // Resuming takes seconds (measured ~10 s for Claude Code): log the text now so the
        // transcript shows it at once; a resumed session is idle, so it becomes the next turn.
        // D325: what the person held goes first.
        const before = compacting ? { text: "" } : withHeld(t, "");
        const logged = answer ? logAnswer() : logInput(t, text, from, "turn", clientId, media, conversation).seq;
        const archived = t.residency === "archived";
        setState(t, currentAttention(t), "provisioning");
        let seed: string;
        try {
          // Archived after a merge: its worktree was removed; add it back from the kept branch.
          if (archived) await t.ops.provision({ place: core.tasks.get(taskId)?.place ?? t.card.place, cwd: t.spec.cwd, again: true });
          seed = await resumeOrSeed(t);
        } catch (err) {
          if (answer) owe(t, text, logged);
          if (isOffline(err) && answer) {
            deviceLost(t, true);
            return { delivered: "queued" };
          }
          if (isOffline(err)) {
            setState(t, currentAttention(t), "parked");
            logEvent(t, { role: "system", from: "runner", text: `delivery failed: could not start the session: ${preview(String(err), 400)}` });
            throw err;
          }
          // #363: its session couldn't come back to take these words. The card says so and why
          // (failed, cant.resume: out of 在做, the ladder's and the push's own path), never a
          // silent park; the one who sent them also hears the throw.
          await cantCarryOn(t, err, logged);
          throw err;
        }
        if (compacting && seed) {
          // A fresh session (the old one couldn't be resumed): nothing to compact. What it was
          // to hear goes before the person's next words.
          t.prefix.push(seed);
          setState(t, currentAttention(t), "warm");
          logEvent(t, { role: "system", from: "runner", text: "nothing to compact: its agent started a fresh session", raw: { slash: "compact", failed: "fresh session" } });
          return { delivered: "prompted" };
        }
        if (compacting) t.compactTurn = true;
        else setState(t, "working", "hot");
        // #363: the person's answer that didn't get through earlier goes first: it is still theirs.
        const owed = compacting ? [] : t.owed.filter((o) => o.seq !== logged);
        const carried = compacting ? [] : t.owed.map((o) => o.seq);
        const said = [...owed.map((o) => o.text), before.text, text].filter(Boolean).join("\n\n");
        const all = [...(before.media ?? []), ...(media ?? [])];
        const after = t.seedAfter;
        t.seedAfter = undefined;
        const edits = takeEdits(taskId, said);
        // #295: a fresh session's seed goes after a /command the person typed, never before it.
        await sendTurn(t, compacting ? text : seed ? (after ? slashKeepsFirst(edits, seed) : seedThen(seed, edits)) : edits, from, true, all.length ? all : undefined, conversation);
        // #363: the answers it held, and a restart's re-send, reached it now (what takeUnforwarded reads).
        if (!compacting) t.owed = t.owed.filter((o) => !carried.includes(o.seq));
        if (answer && opts?.logged !== undefined && !carried.includes(logged)) carried.push(logged);
        if (carried.length) logEvent(t, { role: "system", from: "runner", raw: { carried } });
        return { delivered: "prompted" };
      }
      if (isBusy(t) && t.stopping) {
        // D339: the turn is being stopped: these words wait for its end and become the next turn.
        t.stopping.words.push({ text, from, ...(clientId ? { clientId } : {}), ...(media?.length ? { media } : {}) });
        return { delivered: "queued" };
      }
      if (isBusy(t)) {
        const steer = mode !== "queue" && t.session!.canSteer;
        // D325: the person's After this, or a steer its agent can't take mid-turn: Ducter holds
        // it (never the agent's own queue), so it can be changed, taken back or said now.
        if (from === "user" && !steer) {
          setHeld(t, [...t.held, { id: clientId ?? `h${randomBytes(6).toString("hex")}`, text, at: new Date().toISOString(), ...(media?.length ? { media } : {}) }]);
          return { delivered: "queued" };
        }
        if (steer) {
          const e = logInput(t, text, from, "steer", clientId, media, conversation);
          // D325: seen once the agent's next step echoes it (steerSeen).
          const id = randomUUID(); // OAR's input id (a UUID): the agent's echo names it
          if (from === "user") t.steers.push({ seq: e.seq, text, id });
          await deliver(t, takeEdits(taskId, text), "steer", from, true, media, id, conversation);
          return { delivered: "steered" };
        }
        logInput(t, text, from, "queue", clientId, media, conversation);
        await deliver(t, takeEdits(taskId, text), "queue", from, true, media, undefined, conversation);
        return { delivered: "queued" };
      }
      // Idle: the text becomes the next turn. A finished or held task goes back to work, except
      // for the person's own Compact now on Claude Code (D288), which is not work: it keeps its state.
      const a = currentAttention(t);
      if (compacting) t.compactTurn = true;
      else if (a !== "working") setState(t, "working", "hot");
      // D214: what the user changed in its files goes to the agent, never into their own words in
      // the Log (after a /compact: with the next words, so the command stays a command).
      // D325: what the person held goes first, in order.
      const before = compacting ? { text: "" } : withHeld(t, "");
      const said = before.text ? `${before.text}\n\n${text}` : text;
      const all = [...(before.media ?? []), ...(media ?? [])];
      const out = compacting ? text : takeEdits(taskId, said);
      const logged = !!clientId || out !== text;
      if (logged) logInput(t, text, from, "turn", clientId, media, conversation);
      await sendTurn(t, out, from, logged, all.length ? all : undefined, conversation);
      return { delivered: "prompted" };
    },

    // D325: one of the person's held messages changed, taken back, or said now.
    async held(taskId, id, op, text) {
      const t = get(taskId);
      const i = t.held.findIndex((h) => h.id === id);
      if (i < 0) throw new Error("That message already went to the task.");
      const h = t.held[i]!;
      if (op === "edit") {
        const words = (text ?? "").trim();
        if (!words && !h.media?.length) throw new Error("empty message");
        setHeld(t, t.held.map((x, j) => (j === i ? { ...x, text: words } : x)));
        return {};
      }
      if (op === "now" && isBusy(t) && t.session && !t.session.canSteer) throw new Error(`${harnessName(t.spec.harness)} can't take words in the middle of its work; it reads this when it's done.`);
      setHeld(t, t.held.filter((_, j) => j !== i));
      if (op === "drop") return {};
      // Said now: steered in while it works, else the next turn (with anything else still held first).
      return runner.send(taskId, h.text, "steer", "user", h.id, h.media);
    },

    async reopen(taskId) {
      const t = get(taskId);
      // D472: 再试一次 tapped twice (or by two clients) while it starts again is one start.
      if (t.restarting) return { delivered: "prompted" as const };
      await t.started.catch(() => {});
      t.dropped = false;
      if (t.session || t.sessionId || t.handedFrom) return runner.send(taskId, REOPENED, undefined, "ducter");
      // D415: it never started: its place is asked again, fresh (a path that failed is never retried as is).
      if (neverStarted(t) && core.places) {
        if (t.restarting) return { delivered: "prompted" as const };
        t.restarting = true;
        let s: { ok: boolean; message?: string };
        try {
          const p = await core.places.replan(taskId, { action: "reopen" });
          if (!p.ok) throw new Error(p.message);
          s = await restartNow(t, p.place);
        } finally {
          settleRestart(t);
        }
        if (!s.ok) throw new Error(s.message ?? "It couldn't start.");
        return { delivered: "prompted" as const };
      }
      // Never got a session (e.g. failed to start): start one from the brief.
      t.started = (async () => {
        await t.ops.provision({ place: t.card.place, cwd: t.spec.cwd });
        await startSession(t, false);
        await sendTurn(t, kickoff(t.card.title), "runner");
      })();
      try {
        await t.started;
      } catch (err) {
        if (neverStarted(t)) await startFailed(t, err); // D472: why, with its fix
        else setState(t, "failed", "parked", preview(err instanceof Error ? err.message : String(err), 500));
        throw err;
      }
      return { delivered: "prompted" as const };
    },

    // D395: a task that couldn't start (no session yet) starts in another place: another
    // computer's copy, or a clone, as core re-resolved it. Its brief and agent stay.
    async restartAt(taskId, place, o) {
      const t = get(taskId);
      // D472: one start again at a time (hel, 2026-11-22: two task_open in one second for one task).
      if (t.restarting) return { ok: true, message: "It is starting again already." };
      t.restarting = true;
      try {
        return await restartNow(t, place, o);
      } finally {
        settleRestart(t);
      }
    },

    async moveTask(taskId, to, harness, model) {
      const t = get(taskId);
      if (t.dropped) return { ok: false, message: "That task was dropped. Undo the drop first." };
      await t.started.catch(() => {});
      const place = core.tasks.get(taskId)?.place ?? t.card.place;
      const here = t.ops.device?.name ?? "local";
      if (place.kind === "folder") return { ok: false, message: `The folder is on ${here === "local" ? "this computer" : here}; it can't move.` };
      const from = here === "local" ? (to.homeName ?? "the home") : here;
      // D807: a refused move changes nothing: the task stays where it was, in its own state.
      // D812: it carries its reason as a code the clients say in their own words; the English
      // (with git's or the worker's own words) is the task's steps' and the partner's.
      const refuse = (message: string, code: MoveWhy) => {
        logEvent(t, { role: "system", from: "runner", text: `didn't move to ${to.name}: ${message}`, raw: { moveRefused: code } });
        return { ok: false as const, message, refused: { why: code, to: to.name, from } satisfies MoveRefused };
      };
      const notMoved = (why: string, code: MoveWhy) => refuse(`${sentence(why)} Nothing moved: it stays on ${from}, as it was.`, code);
      const away = () => refuse(`${to.name} can't be reached right now; move it once it's back.`, "unreachable");
      // D807: a place names its computer by id, never by the name a caller passed.
      if (to.device !== "local") {
        if (!core.workers?.link(to.device)) return notMoved(`${to.name} isn't one of this home's computers now`, "not_here");
        to = { ...to, device: idOfWorker(to.device) ?? to.device };
      }
      // Where it goes, as a place there. #371: a repo is that computer's copy of its repository, found
      // by its origin (core's moveTarget), or one cloned there; only when core doesn't know its origin,
      // the same path from home (~), a Windows home included, and then only as a copy of the origin the
      // computer it leaves has (D807). Its branch comes from origin.
      let next: Place;
      let found = false;
      if (place.kind === "repo") {
        const there = await core.places?.moveTarget?.(taskId, to.device).catch((err: Error) => ({ ok: false as const, message: err.message }));
        if (there && !there.ok) return notMoved(`${to.name} couldn't take it: ${there.message}`, moveProblem(there.message));
        const at = there?.ok && there.place.kind === "repo" ? there.place : undefined;
        found = !!at;
        next = { kind: "repo", device: to.device, repoPath: at?.repoPath ?? portablePath(place.repoPath), ...(at?.clone ? { clone: at.clone } : {}), ...(place.branch ? { branch: place.branch } : {}), ...(place.baseBranch ? { baseBranch: place.baseBranch } : {}) };
      } else next = place.kind === "browser" ? { kind: "browser", device: to.device, profile: place.profile } : { kind: "none", device: to.device };
      const ops = opsFor(next);
      if (ops.device && !ops.device.online()) return away();
      // E3: only committed work moves, through the pushed branch. #371: a computer that can't push
      // (away, its disk gone) doesn't hold the move when origin already has all of it; when origin
      // may be behind, what would stay there is said and the move waits for the person's Go.
      let left: string | undefined;
      let pushed: ActionResult | undefined;
      if (place.kind === "repo") {
        pushed = await t.ops.push(place).catch((err) => ({ ok: false, message: isOffline(err) ? `${from} can't be reached` : (err as Error).message }) as ActionResult);
        if (!pushed.ok && !place.branch) return { ok: false, message: pushed.message };
        // D807: a path guessed from the one it had is used only as a copy of the task's own origin.
        if (!found && !pushed.origin) return notMoved(`Ducter can't tell which repository ${place.repoPath} is a copy of, so it can't find its copy on ${to.name}`, "no_origin");
      }
      // D807: nothing moves until the place there is proven: planned there (a repository of its
      // origin, or a clone planned; its own working copy used again, on its own branch) and made ready
      // (its branch brought up to origin's), all while the computer it leaves still has it.
      let resolved: ResolvedPlace;
      try {
        resolved = await ops.plan(next, taskId, t.card.title, place.kind === "repo" ? (pushed?.origin ? { origin: pushed.origin } : {}) : undefined);
      } catch (err) {
        return isOffline(err) ? away() : notMoved(`${to.name} couldn't take it: ${(err as Error).message}`, moveProblem(err));
      }
      if (place.kind === "repo" && !resolved.fetch) return notMoved(`${to.name} runs an older Ducter that can't take a moved task safely; update it there, then move it`, "older");
      if (place.kind === "repo" && pushed && !pushed.ok) {
        const branch = place.branch!;
        const onOrigin = await ops.remoteBranch?.(resolved.place, branch).catch(() => undefined);
        if (!onOrigin || onOrigin.error) return { ok: false, message: `${sentence(pushed.message)} ${to.name} couldn't read ${branch} on origin either${onOrigin?.error ? ` (${onOrigin.error})` : ""}, so nothing moved.` };
        if (!onOrigin.sha) return { ok: false, message: `${sentence(pushed.message)} Origin has no ${branch}, so its work can't reach ${to.name}; nothing moved.` };
        const head = pushed.branch?.head;
        if (head !== onOrigin.sha || pushed.branch?.uncommitted) {
          const behind: MoveBehind = { branch, sha: onOrigin.sha, from, why: pushed.message, ...(head ? (head !== onOrigin.sha ? { ahead: true as const } : {}) : { unknown: true as const }), ...(pushed.branch?.uncommitted ? { uncommitted: true as const } : {}) };
          if (!to.fromPushed) return { ok: false, message: `${behindLine(behind)} Nothing moved; to carry on from ${behind.sha.slice(0, 7)} anyway, say so in the conversation.`, behind };
          left = behindLine(behind);
        }
      }
      try {
        await ops.provision(resolved);
      } catch (err) {
        return isOffline(err) ? away() : notMoved(`${to.name} couldn't take it: ${(err as Error).message}`, moveProblem(err));
      }
      const wasRunning = !!t.session && isBusy(t);
      const att = currentAttention(t);
      const old = t.session;
      t.session = undefined;
      t.running = false;
      t.sessionId = t.loggedSessionId = undefined;
      await old?.close().catch(() => {});
      await t.sidecar?.close().catch(() => false);
      t.sidecar = undefined;
      t.sidecarInput = undefined;
      const fromHarness = t.base.harness;
      const h = (harness ?? fromHarness) as HarnessId;
      t.ops = ops;
      t.dataDir = resolved.dataDir ?? core.dataDir;
      const open = core.log.read({ stream: stream(taskId), kinds: ["task_open"], limit: 1000 }).at(-1)?.body as Bodies["task_open"] | undefined;
      const body: Bodies["task_open"] = { ...(open ?? { taskId, title: t.card.title, project: t.card.project, brief: "" }), place: resolved.place, harness: h, ...(model ? { model } : {}) } as Bodies["task_open"];
      if (!model) delete body.model;
      // D202: the effort moves with the same agent and model; another one runs at its own default.
      if (h !== fromHarness || (model ?? "") !== (t.card.model ?? "")) delete body.effort;
      core.log.append({ persona: t.persona, stream: stream(taskId), origin: "user", kind: "task_open", body });
      core.log.append({ persona: t.persona, stream: stream(taskId), origin: "user", kind: "body_selected", body: { taskId, harness: h, ...(agentNameOf(h) ? { name: agentNameOf(h) } : {}), ...(model ? { model } : {}), ...(body.effort ? { effort: body.effort } : {}), why: to.signIn ? { kind: "default", where: { device: to.name, kind: "signed_in", site: to.signIn.site, uses: to.signIn.uses, ...(to.signIn.always ? { always: true } : {}) } } : { kind: "you", where: { device: to.name, kind: "you" } } } });
      t.card = { ...t.card, place: resolved.place, harness: h, ...(model ? { model } : {}) };
      t.base = { ...specFor(taskId, body, resolved.cwd, true, t.dataDir), harness: h };
      t.movedFrom = { from: here === "local" ? (to.homeName ?? "the home") : here, to: to.name, repo: place.kind === "repo", ...(to.signIn ? { signIn: to.signIn } : {}) };
      t.past = t.backFrom = undefined; // D282: the sessions it had stay on the computer it left
      if (fromHarness !== h) t.handedFrom = fromHarness;
      // #371: moved from origin's copy of its branch on the person's Go: the steps say what stayed behind.
      logEvent(t, { role: "system", from: "runner", text: `moved from ${t.movedFrom.from} to ${to.name}${left ? `, from its branch as origin has it, on the user's Go. ${left}` : ""}`, raw: { switched: { from: fromHarness, to: h }, moved: { from: t.movedFrom.from, to: to.name, ...(to.signIn ? { signIn: to.signIn.site } : {}), ...(left ? { fromPushed: true } : {}) } } });
      // Its place there was made ready above, before the session it had closed.
      t.started = (async () => {
        if (resolved.place.kind === "browser") {
          const input: SidecarInput = { place: resolved.place, persona: t.persona, taskId, dataDir: core.dataDir, partnerName: partnerNameOf(t.persona), harness: h };
          const sc = await sidecarFor(ops, input);
          if (sc) (t.sidecar = sc), (t.sidecarInput = input), await sc.ready();
        }
        t.spec = withBrowser(t.base, t.sidecar, partnerNameOf(t.persona));
        // Something left to do: carry on there now. A finished or waiting task keeps its state;
        // its next message starts it there from the brief and saved progress.
        if (!wasRunning && att !== "working" && att !== "queued") return setState(t, att, "parked");
        const seed = await resumeOrSeed(t);
        setState(t, "working", "hot");
        await sendTurn(t, seed, "runner");
      })();
      try {
        await t.started;
      } catch (err) {
        if (isOffline(err)) return deviceLost(t, true), { ok: true };
        const reason = preview(err instanceof Error ? err.message : String(err), 500);
        setState(t, "failed", "parked", reason);
        return { ok: false, message: reason };
      }
      return { ok: true };
    },

    async switchBody(taskId, harness, model, effort) {
      const t = get(taskId);
      if (!HARNESSES.includes(harness as HarnessId)) return { ok: false, message: `${harness} can't do tasks here yet.` };
      if (t.dropped) return { ok: false, message: "That task was dropped. Undo the drop first." };
      await t.started.catch(() => {});
      const from = t.spec.harness;
      // D282: the same agent, another model or effort: the same native session, reopened with them
      // for the next turn (Claude Code `--resume <id> --model --effort`; Codex thread/resume with the
      // model, its effort set on the loaded thread). Nothing is condensed.
      if (harness === from) return retune(t, model, effort);
      const wasRunning = !!t.session && isBusy(t);
      const att = currentAttention(t);
      // The old session closes; its native session can't carry over to another harness. It is
      // kept by agent: switching back resumes it (D282).
      const old = t.session;
      t.session = undefined;
      t.running = false;
      t.retune = false;
      if (t.sessionId) (t.past ??= {})[from] = t.sessionId;
      const back = t.past?.[harness];
      t.sessionId = back;
      t.loggedSessionId = undefined;
      t.handedFrom = from;
      t.backFrom = back ? from : undefined;
      await old?.close().catch(() => {});
      // The next session start rebuilds the spec (and a browser place's browser) for it.
      // D-PENDING: another agent runs on its own sign-in (an extra account is one agent's).
      t.base = { ...t.base, harness: harness as HarnessId };
      delete t.base.account;
      if (model) t.base.model = model;
      else delete t.base.model;
      // D202: another agent runs at its own default effort, unless one was picked with it (D282).
      if (effort) t.base.effort = effort;
      else delete t.base.effort;
      t.spec = withBrowser(t.base, t.sidecarInput?.harness === harness ? t.sidecar : undefined, partnerNameOf(t.persona));
      t.card = { ...t.card, harness, ...(model ? { model } : {}) };
      if (!model) delete t.card.model;
      // raw.switched: recovery ignores the session ids logged before it (the old agent's), or
      // resumes the new agent's own earlier one (back).
      logEvent(t, { role: "system", from: "runner", text: `moved from ${from} to ${harness}${model ? ` (${model})` : ""}`, raw: { switched: { from, to: harness, ...(model ? { model } : {}), ...(effort ? { effort } : {}), ...(back ? { back: true } : {}) } } });
      // Something left to do: carry on there now, from the saved progress. D372: a task waiting on
      // the person (needs_you) carries on too: moving it is their answer (live, hel 2026-11-18: a
      // task that asked to be moved off Claude Code sat idle after the move). A finished, failed or
      // otherwise waiting task keeps its state; the next message (a follow-up) starts the new
      // session from the brief + saved progress (send -> resumeOrSeed).
      if (!wasRunning && att !== "working" && att !== "queued" && att !== "needs_you") {
        setState(t, att, "parked");
        return { ok: true };
      }
      t.started = (async () => {
        const seed = await resumeOrSeed(t);
        setState(t, "working", "hot");
        await sendTurn(t, seed, "runner");
      })();
      try {
        await t.started;
      } catch (err) {
        const reason = preview(err instanceof Error ? err.message : String(err), 500);
        setState(t, "failed", "parked", reason);
        return { ok: false, message: reason };
      }
      return { ok: true };
    },

    // D-PENDING (where.md §21): the same agent and model on another of its accounts here. The
    // session file goes into that account's folder first, so the next turn resumes it in place.
    async switchAccount(taskId, slot, who) {
      const t = get(taskId);
      if (t.dropped) return { ok: false, message: "That task was dropped. Undo the drop first." };
      const h = t.base.harness;
      if (!moreAccounts(h)) return { ok: false, message: `${harnessName(h)} has one account per computer here.` };
      if (t.ops.device) return { ok: false, message: "Another account works only on the computer Ducter runs on, for now." };
      await t.started.catch(() => {});
      const to = slot && slot > 1 ? slot : undefined;
      const from = t.base.account && t.base.account > 1 ? t.base.account : undefined;
      if (to === from) return { ok: true };
      const home = (n: number | undefined) => opts.accountHome?.(h, n) ?? (core.dataDir ? accountHome(core.dataDir, h, n) : undefined);
      const wasRunning = !!t.session && isBusy(t);
      const att = currentAttention(t);
      const old = t.session;
      t.session = undefined;
      t.running = false;
      t.retune = false;
      await old?.close().catch(() => {});
      // The session's own file, carried; none found: the next start carries on from the brief and
      // the saved progress, as any move does (resumeOrSeed).
      let carried = 0;
      const a = home(from), b = home(to);
      if (t.sessionId && a && b) {
        try {
          carried = (opts.carry ?? carrySession)({ harness: h, sessionId: t.sessionId, from: a, to: b }).carried.length;
        } catch (err) {
          console.warn(`[runner] ${taskId}: could not carry the session to another account: ${(err as Error).message}`);
        }
      }
      if (!carried) t.sessionId = undefined;
      for (const x of [t.base, t.spec]) to ? (x.account = to) : delete x.account;
      logEvent(t, { role: "system", from: "runner", text: `moved to another ${harnessName(h)} account${who ? ` (${who})` : ""}`, raw: { accountMoved: { harness: h, ...(from ? { from } : {}), ...(to ? { to } : {}), ...(who ? { who } : {}), carried: carried > 0 } } });
      if (!wasRunning && att !== "working" && att !== "queued" && att !== "needs_you") {
        setState(t, att, "parked");
        return { ok: true };
      }
      t.started = (async () => {
        const seed = await resumeOrSeed(t);
        setState(t, "working", "hot");
        await sendTurn(t, seed || ON_ANOTHER_ACCOUNT, "runner");
      })();
      try {
        await t.started;
      } catch (err) {
        const reason = preview(err instanceof Error ? err.message : String(err), 500);
        setState(t, "failed", "parked", reason);
        return { ok: false, message: reason };
      }
      return { ok: true };
    },

    stop() {
      return runner.dispose();
    },

    // D521: one background job stopped by its agent's own stop; its end comes as the job's own.
    async stopBackground(taskId, jobId) {
      const t = tasks.get(taskId);
      if (!t) return { ok: false, message: "I can't find that task." };
      await t.started.catch(() => {});
      if (!t.bg?.has(jobId)) return { ok: false, message: "That one isn't running any more." };
      const s = t.session;
      if (!s?.stopBackground) return { ok: false, message: "Its agent can't stop just that one." };
      (t.bgStopping ??= new Set()).add(jobId);
      try {
        await s.stopBackground(jobId);
      } catch (err) {
        t.bgStopping.delete(jobId);
        return { ok: false, message: `Its agent didn't stop it: ${preview(String((err as Error)?.message ?? err), 200)}` };
      }
      logEvent(t, { role: "system", from: "runner", text: `the person stopped a background job${t.bg.get(jobId)?.what ? `: ${t.bg.get(jobId)!.what}` : ""}`, raw: { bgStop: jobId } });
      return { ok: true };
    },

    async interrupt(taskId) {
      const t = get(taskId);
      await t.started;
      if (!t.session) return;
      t.interruptRequested = true;
      // D339: words sent until this turn has ended wait for it (never steered into a turn that is
      // ending). Its end normally comes within a second or two; if it never does, they go anyway.
      if (isBusy(t) && !t.stopping) {
        const st: NonNullable<TaskRt["stopping"]> = { since: Date.now(), words: [] };
        st.timer = setTimeout(() => {
          if (t.stopping !== st) return;
          const words = takeStopping(t);
          if (words.length && !t.dropped) void sayAfterStop(t, words);
        }, STOP_SETTLE_MS);
        (st.timer as { unref?: () => void }).unref?.();
        t.stopping = st;
      }
      await t.session.interrupt();
    },

    async drop(taskId) {
      const t = get(taskId);
      t.dropped = true;
      await t.started.catch(() => {});
      setState(t, "dropped", "parked");
      if (t.held.length) setHeld(t, []); // D325: a cancelled task hears nothing more
      const s = t.session;
      t.session = undefined;
      t.running = false;
      await s?.close().catch(() => {});
      await t.sidecar?.close().catch(() => false);
      // The worktree and branch are kept on purpose; a folder's copy for 7 days (D142).
      if (folderOf(t)) await t.ops.folder.finish(taskId).catch(() => {});
    },

    async undrop(taskId) {
      const t = get(taskId);
      if (!t.dropped && currentAttention(t) !== "dropped") return { ok: true, message: "The task wasn't dropped." };
      // What it was before the drop, from the Log (survives a restart).
      const states = core.log.read({ stream: stream(taskId), kinds: ["task_state"], limit: 50_000 });
      let before: Attention = "blocked";
      for (let i = states.length - 1; i >= 0; i--) {
        const a = (states[i]!.body as Bodies["task_state"]).attention;
        if (a !== "dropped") {
          before = a;
          break;
        }
      }
      t.dropped = false;
      if (before === "working" || before === "queued") {
        // It was mid-work; its session was closed by the drop, so carry on from where it was.
        await runner.reopen(taskId);
        return { ok: true, message: "Back, and carrying on." };
      }
      // D514: its copy was tidied after Undo's window: it stays archived, so the next words add it back from the branch.
      setState(t, before, t.residency === "archived" ? "archived" : "parked");
      return { ok: true, message: "Back where it was." };
    },

    async merge(taskId) {
      return critical(taskId, { ok: false, message: criticalHold ?? "" }, () => mergeNow(taskId));
    },

    async undoFolder(taskId, o = {}) {
      return critical(taskId, { ok: false, message: criticalHold ?? "" }, () => undoFolderNow(taskId, o));
    },

    async keepFolder(taskId) {
      return critical(taskId, { ok: false, message: criticalHold ?? "" }, () => keepFolderNow(taskId));
    },

    async openPr(taskId, pr) {
      const t = get(taskId);
      const card = core.tasks.get(taskId) ?? t.card;
      const r = await t.ops.openPr(card.place, pr);
      // Pushing and opening a PR leave the user's machines: an outside effect (I-results "Outside").
      if (r.ok) logEvent(t, { role: "system", from: "runner", text: r.message, raw: { effect: "outside", what: pr?.ready ? "pr" : "draft_pr", ref: r.ref } });
      // A failure stays on the task, not only in a toast that fades (fresh-user QA: no origin).
      else logEvent(t, { role: "system", from: "runner", text: r.message, raw: { failed: "draft_pr" } });
      return r;
    },

    async pushBranch(taskId) {
      const t = get(taskId);
      const card = core.tasks.get(taskId) ?? t.card;
      if (card.place.kind !== "repo" || !card.place.branch) return { ok: false, message: "This task has no branch of its own to push." };
      if (card.place.baseBranch && card.place.branch === card.place.baseBranch) return { ok: false, message: `${card.place.branch} is the repository's own branch, not this task's: nothing was pushed.` };
      const r = await t.ops.push(card.place);
      // Pushing leaves the user's machines: an outside effect (I-results "Outside").
      if (r.ok) logEvent(t, { role: "system", from: "runner", text: r.message, raw: { effect: "outside", what: "push", ref: r.ref } });
      else logEvent(t, { role: "system", from: "runner", text: r.message, raw: { failed: "push" } });
      return r;
    },

    async branchChanges(taskId) {
      const t = tasks.get(taskId);
      const place = core.tasks.get(taskId)?.place ?? t?.card.place;
      if (!t || place?.kind !== "repo") return undefined;
      return t.ops.changes(place).catch(() => undefined);
    },

    // ---------- D142: a folder that isn't a git repo ----------
    async folderChanges(taskId, o) {
      const t = tasks.get(taskId);
      if (!t || !folderOf(t)) return undefined;
      return t.ops.folder.changes(taskId, o).catch(() => undefined);
    },

    // ---------- D214: the workbench ----------
    async workbench(taskId, req, o = {}) {
      const t = tasks.get(taskId);
      const place = core.tasks.get(taskId)?.place ?? t?.card.place;
      if (!place) throw new WbFail("missing");
      const ops = t?.ops ?? opsFor(place);
      const cwd = t?.spec.cwd ?? (ops.device ? remoteCwd(place) : cwdOf(place, taskId, core.dataDir));
      if (ops.device && !ops.device.online()) throw new WbFail("offline");
      // D813: a subagent's record lives under the session its agent ran in: every one this task had, newest first.
      const sessions = req?.op === "agent" ? agentSessions(taskId, t) : undefined;
      const answer = await ops.wb({ taskId, cwd, place, req, ...(o.said ? { said: o.said } : {}), ...(o.exclude ? { exclude: o.exclude } : {}), ...(o.simSaid ? { simSaid: true } : {}), ...(sessions ? { sessions } : {}) });
      if (answer.op === "write" || answer.op === "revert") {
        // The user's own change to the task's files: the task hears of it with its next turn,
        // and the Log keeps it (never drawn in the transcript: it has no note, D207).
        const how = answer.op === "write" ? "edited" : "reverted";
        const e = userEdits.get(taskId) ?? new Map<string, "edited" | "reverted">();
        e.set(answer.path, how);
        userEdits.set(taskId, e);
        if (t) logEvent(t, { role: "system", from: "user", raw: { effect: "user_edit", path: answer.path, how } });
      }
      return answer;
    },

    // D534: the task's agent's own commands and skills in its place, for the / list. A worker's
    // task is read through its own port when that port can (else nothing is offered but the fixed).
    async native(taskId) {
      const t = tasks.get(taskId);
      const card = core.tasks.get(taskId);
      const h = t?.base.harness ?? card?.harness;
      if (!h) return undefined;
      const facts = HARNESS_FACTS[h as HarnessId]?.nativeCommands.value;
      // D769 (#295's remainder): an ACP plugin agent has no registry facts and no catalog to
      // read; its own commands are the ones it announced in this session (available_commands_update).
      // Live, so never cached; nothing announced yet (or no session open) is partial.
      if (!facts && t?.session?.commands) {
        const commands = t.session.commands();
        return commands ? { harness: h, commands, live: true } : { harness: h, partial: true };
      }
      const port = t?.ops.harness ?? harness;
      const place = card?.place ?? t?.card.place;
      // A remote task's cwd is on that computer: only the home's own folder can be looked at here.
      const local = !t?.ops.device;
      const cwd = t?.spec.cwd ?? (place && local ? cwdOf(place, taskId, core.dataDir) : undefined);
      // #295: nothing could be read yet (the place isn't provisioned — its folder is not on disk
      // yet — or the computer is away): say partial, so the home shows the fixed ones but never
      // keeps this as the catalog answer.
      if (!facts || !port?.inventory || !cwd || (local && !existsSync(cwd))) return { harness: h, partial: true };
      // D782: the home answers a / at once from what it knows, so this read runs in the
      // background and gets a cold start's real time (INVENTORY_MS, plus a little for the spawn).
      const read = (k: "commands" | "skills") => (facts.discover.includes(k) ? Promise.race([port.inventory!(h, k, cwd), Bun.sleep(INVENTORY_MS + 5_000).then(() => undefined)]) : Promise.resolve(undefined));
      // A read that failed (a worker away, a harness that can't say) rejects: the home shows the
      // fixed ones and never caches the empty answer (#295).
      const [commands, skills] = await Promise.all([read("commands"), read("skills")]);
      return { harness: h, ...(commands ? { commands } : {}), ...(skills ? { skills } : {}) };
    },

    // #295: one agent's own commands or skills in a folder on another computer of this home (the
    // New task card's Where + Who): the worker's own inventory, read there. Undefined when it
    // can't say; isOffline errors pass through (the caches never keep them). The skills reader is
    // asked for any agent that has one (research/224 §1), not only a harness whose facts.offer it.
    async nativeOn(h, kind, device, cwd) {
      if (!HARNESS_FACTS[h as HarnessId]) return undefined;
      const link = core.workers?.link(device);
      const port = link ? remoteOps(link).harness : harness;
      if (!port.inventory) return undefined;
      // No folder picked: the agent's user skills still answer from that computer's home — the
      // worker's own (the worker-host op defaults there), else this home's.
      const dir = cwd?.trim() || (link ? "" : homedir());
      return Promise.race([port.inventory(h, kind, dir), Bun.sleep(INVENTORY_MS + 5_000).then(() => undefined)]);
    },

    // D782: what the task's live session announced itself when it started (Claude Code's
    // system/init slash_commands): at once, no process spawned. A session on a worker says nothing
    // here (its frames are read there).
    announced(taskId) {
      const t = tasks.get(taskId);
      const h = t?.base.harness;
      const commands = h ? t?.session?.announced?.() : undefined;
      return h && commands?.length ? { harness: h, commands } : undefined;
    },

    inventory: async (h, kind, cwd) => (harness.inventory ? await harness.inventory(h, kind, cwd) : undefined),

    pageRoute(taskId) {
      const t = tasks.get(taskId);
      const place = core.tasks.get(taskId)?.place ?? t?.card.place;
      if (!place) return undefined;
      const ops = t?.ops ?? opsFor(place);
      if (!ops.device) return { here: true };
      const fetch = ops.wbFetch;
      if (!fetch) return undefined;
      return { here: false, fetch: (a) => fetch({ taskId, ...a }) };
    },

    // D356: a link to a file in a task's or the partner's words. The task whose folders hold it
    // reads it where it works (its working copy, its own scratch or evidence, D206's rules), and
    // the home keeps the bytes for the viewer. Which task: the one the link was shown in, the
    // one its scratch or evidence folder names, then any whose working copy holds the path.
    async fileOpen(path, hint) {
      const fail = (code: FileOpenError, message?: string) => Object.assign(new Error(message ?? code), { code });
      if (!core.media) throw fail("unsupported");
      const raw = typeof path === "string" ? path.trim() : "";
      if (!raw || raw.length > 4096 || raw.includes("\0")) throw fail("missing");
      const known = (id: string | undefined) => !!id && (tasks.has(id) || !!core.tasks.get(id));
      const order: string[] = [];
      const add = (id: string | undefined) => void (id && known(id) && !order.includes(id) && order.push(id));
      add(hint);
      add(/[\\/](?:scratch|evidence)[\\/]([A-Za-z0-9_-]{1,64})(?:[\\/]|$)/.exec(raw)?.[1]);
      for (const card of core.tasks.list()) {
        const p = card.place;
        const cwd = p?.kind === "repo" ? (p.worktree ?? p.repoPath) : p?.kind === "folder" ? p.path : "";
        // A Windows link may use the URL's forward slashes while the folder is recorded with
        // backslashes, so compare the paths rather than the raw strings (#283).
        if (cwd && pathUnder(raw, cwd)) add(card.taskId);
      }
      if (!order.length) throw fail("outside");
      // When none reads it, the most telling no: gone beats unreachable beats outside.
      const rank: FileOpenError[] = ["outside", "unsupported", "failed", "offline", "missing"];
      let last: (Error & { code: FileOpenError }) | undefined;
      const keep = (e: Error & { code: FileOpenError }) => void ((!last || rank.indexOf(e.code) > rank.indexOf(last.code)) && (last = e));
      for (const taskId of order.slice(0, 6)) {
        const t = tasks.get(taskId);
        const place = core.tasks.get(taskId)?.place ?? t?.card.place ?? { kind: "none" as const };
        const ops = t?.ops ?? opsFor(place);
        const cwd = t?.spec.cwd ?? (ops.device ? remoteCwd(place) : cwdOf(place, taskId, core.dataDir));
        if (ops.device && !ops.device.online()) {
          keep(fail("offline"));
          continue;
        }
        try {
          const f = await ops.shown({ path: raw, cwd, taskId });
          // Any kind of file: the person asked for this one (a kind Ducter can't show is kept inert, D259).
          return core.media.put(f.bytes, { name: f.name, from: { taskId }, sent: true });
        } catch (err) {
          const e = err as { code?: unknown; message?: unknown; status?: unknown };
          const code: FileOpenError = e?.status === 413 ? "too_big" : typeof e?.code === "string" && e.code !== "failed" ? (e.code as FileOpenError) : shownCode(String(e?.message ?? ""));
          const no = fail(code, code === "failed" ? String(e?.message ?? "").slice(0, 200) : undefined);
          // A file too big is the answer; another task (another computer) may hold any other.
          if (code === "too_big") throw no;
          keep(no);
        }
      }
      throw last ?? fail("outside");
    },

    async folderReport(taskId) {
      const t = tasks.get(taskId);
      if (!t || !folderOf(t)) return undefined;
      await t.ops.folder.finish(taskId).catch(() => {});
      const c = await t.ops.folder.changes(taskId).catch(() => undefined);
      if (!c) return undefined;
      const { files: _f, more: _m, ...summary } = c;
      return summary;
    },



    whenStarted(taskId) {
      return get(taskId).started;
    },

    sessionId(taskId) {
      return tasks.get(taskId)?.sessionId;
    },

    async dispose() {
      disposed = true;
      unsubscribe();
      unsubscribeWhere();
      clearTimeout(sweepFirst);
      clearInterval(folderTimer);
      clearInterval(sweepTimer);
      for (const t of tasks.values()) {
        clearTimeout(t.offlineTimer);
        clearTimeout(t.parkTimer);
        clearTimeout(t.bgSettle);
        t.offlineOff?.();
      }
      await Promise.all([...tasks.values()].map((t) => t.session?.close().catch(() => {})));
    },
  };
  return runner;
}

function capInput(input: unknown): unknown {
  if (input == null) return undefined;
  const s = typeof input === "string" ? input : JSON.stringify(input);
  if (s.length <= PREVIEW_MAX) return input;
  return preview(s, PREVIEW_MAX);
}

export type { Place };

/** A worker task's cwd, from its recorded place (planned on the worker at open time). */
function remoteCwd(place: Place): string {
  if (place.kind === "repo") return place.worktree ?? place.repoPath;
  if (place.kind === "folder") return place.path;
  return "";
}
