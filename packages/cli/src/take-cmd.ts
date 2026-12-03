// D809: `ducter take`, 交给 Ducter / Hand it to Ducter from inside the conversation itself. A
// Claude Code session runs it on itself (its Bash tool): which session and which process are read
// from where it runs (Claude Code gives its shell CLAUDE_CODE_SESSION_ID and CLAUDE_PID, VERIFIED on
// 2.1.335; else the parent processes are matched against Claude Code's own sessions/<pid>.json), its
// folder from the session's own record, and its hand-over note from a file it wrote. The pending
// hand-over is kept on this computer (<dataDir>/handovers), where only this computer's Ducter (the
// home's core, or the worker) can see the process end; the person's ask in this terminal is the
// consent for this one conversation. Nothing is sent anywhere until it closes.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LocalAgent, LocalAgents } from "@ducter/core/src/local-agents/index.ts";
import { cleanHandover, readHandovers, removeHandover, writeHandover } from "@ducter/core/src/handovers.ts";
import type { T } from "./i18n.ts";
import { CLAUDE_SESSION_ENV } from "@ducter/protocol/src/harnesses.ts";
import { intlLocale } from "@ducter/core/src/lang.ts";

export interface TakeDeps {
  t: T;
  dataDir: string;
  json: boolean;
  env: Record<string, string | undefined>;
  reader: LocalAgents;
  /** Whether a Ducter here takes tasks: the home's core answering, or this computer joined as a computer for tasks. */
  ducterHere: () => Promise<boolean>;
  /** A process's parent (ps), for the walk up from this shell to Claude Code. */
  parentOf: (pid: number) => number | undefined;
  pid: number;
  cwd: string;
  now?: () => number;
  /** The note's text when --note isn't given and something is piped in. */
  stdin?: () => string | undefined;
  note?: string;
  ongoing?: string;
  session?: string;
  agent?: string;
  cancel?: boolean;
  out?: (line: string) => void;
}

/** Which conversation runs this: its agent, its id and its process. */
export function findSession(d: Pick<TakeDeps, "env" | "reader" | "parentOf" | "pid" | "session" | "agent">): { agent: LocalAgent; id: string; pid?: number } | undefined {
  const agent = (d.agent === "codex" || d.agent === "pi" ? d.agent : "claude-code") as LocalAgent;
  if (d.session) return { agent, id: d.session, ...((p) => (p ? { pid: p } : {}))(d.reader.pidOf(agent, d.session)) };
  const id = d.env[CLAUDE_SESSION_ENV.id]?.trim();
  const pid = Number(d.env[CLAUDE_SESSION_ENV.pid]);
  if (id) {
    // Its own process, when the record says that process has it (or keeps no record).
    const ok = Number.isInteger(pid) && pid > 1 && (d.reader.sessionOfPid("claude-code", pid) ?? id) === id;
    return { agent: "claude-code", id, ...(ok ? { pid } : ((p) => (p ? { pid: p } : {}))(d.reader.pidOf("claude-code", id))) };
  }
  // An older Claude Code: up the parent processes to the one Claude Code keeps a record for.
  let p: number | undefined = d.pid;
  for (let i = 0; i < 12 && p && p > 1; i++) {
    const s = d.reader.sessionOfPid("claude-code", p);
    if (s) return { agent: "claude-code", id: s, pid: p };
    p = d.parentOf(p);
  }
  return undefined;
}

export async function cmdTake(d: TakeDeps): Promise<number> {
  const out = d.out ?? ((l: string) => console.log(l));
  const say = (obj: object, line: string) => out(d.json ? JSON.stringify(obj) : line);
  const now = d.now ?? Date.now;
  const s = findSession(d);
  if (!s) return say({ ok: false, error: "no_session" }, d.t("take.noSession")), 1;
  if (d.cancel) {
    const gone = removeHandover(d.dataDir, s.agent, s.id);
    return say({ ok: true, cancelled: gone }, d.t(gone ? "take.cancelled" : "take.notWaiting")), 0;
  }
  if (!(await d.ducterHere())) return say({ ok: false, error: "no_ducter" }, d.t("take.noDucter")), 1;
  let note: string | undefined;
  if (d.note) {
    const path = d.note.startsWith("/") ? d.note : join(d.cwd, d.note);
    try {
      note = readFileSync(path, "utf8");
    } catch {
      return say({ ok: false, error: "no_note" }, d.t("take.noNote", { path })), 1;
    }
  } else note = d.stdin?.();
  // Its folder: where the session itself ran (the shell may have moved on with cd).
  const cwd = d.reader.summary(s.agent, s.id)?.cwd ?? d.cwd;
  const had = readHandovers(d.dataDir).some((h) => h.agent === s.agent && h.sessionId === s.id);
  const h = cleanHandover({ agent: s.agent, sessionId: s.id, cwd, ...(s.pid ? { pid: s.pid } : {}), ...(note ? { note } : {}), ...(d.ongoing ? { ongoing: d.ongoing } : {}), by: "terminal" }, now());
  if (typeof h === "string") return say({ ok: false, error: h }, d.t("take.bad", { reason: h })), 1;
  writeHandover(d.dataDir, h);
  const until = new Date(h.until).toLocaleString(intlLocale(d.t.lang), { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const home = d.env.HOME ?? "";
  const folder = home && (cwd === home || cwd.startsWith(`${home}/`)) ? `~${cwd.slice(home.length)}` : cwd;
  return say({ ok: true, agent: s.agent, session: s.id, folder: cwd, until: h.until, note: !!h.note, ongoing: !!h.ongoing, ...(s.pid ? { pid: s.pid } : {}) }, had ? d.t("take.again", { until }) : d.t("take.waiting", { folder, until, note: h.note ? d.t("take.withNote") : "" })), 0;
}

/** This computer takes tasks for Ducter: it is joined as a computer for tasks, or its core answers. */
export function ducterHereBy(o: { dataDir: string; homeAnswers: () => Promise<boolean> }): () => Promise<boolean> {
  return async () => existsSync(join(o.dataDir, "worker.json")) || (await o.homeAnswers());
}
