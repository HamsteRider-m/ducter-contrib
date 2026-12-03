// D-PENDING: 打开子 agent 的对话 / a subagent's own conversation, opened from the task's tray. Its
// prompt, its steps, its words and its result, read only, from the record its harness keeps on the
// task's computer (never copied into the Log): Claude Code's sidechain file beside the session,
// Codex's child thread's own rollout. The runner reads it on demand (the `wb` op `agent`) and says it
// as task_event-shaped events, so both clients build it with the same blocksOf / Go port and draw it
// with the transcript they already have. While it runs the client asks again with the size it holds;
// an answer for an unchanged file carries nothing.
import type { BgJob } from "./background.ts";
import type { LogEvent } from "./index.ts";

/** The harnesses whose subagents keep a record Ducter can read (Claude Code's sidechains, Codex's child threads). */
export const AGENT_RECORD_HARNESSES = ["claude-code", "codex"] as const;

/** Whether a tray row opens to its subagent's own conversation: a subagent of a harness that keeps its record. */
export function agentOpenable(harness: string | undefined, j: Pick<BgJob, "kind" | "id">): boolean {
  return j.kind === "agent" && !!harness && (AGENT_RECORD_HARNESSES as readonly string[]).includes(harness) && AGENT_ID.test(j.id);
}

/** An id safe to look a record up by (Claude Code's `a…` agent ids, Codex's thread uuids): never a path. */
export const AGENT_ID = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,127}$/;

/** How often an open conversation of a running subagent is asked again (ms). */
export const AGENT_POLL_MS = 1500;

/** The most of a record read: past it, its first prompt and its newest part (`cut` says how much between). */
export const AGENT_READ_CAP = 16 * 1024 * 1024;

/** The answer to `{ op: "agent", job, size? }`. */
export interface AgentRead {
  op: "agent";
  job: string;
  /** The record's size when read: what the next ask sends to hear only of a change. */
  size: number;
  /** The record has not changed since `size` was asked with: nothing else is sent. */
  same?: true;
  /** Its conversation as task_event-shaped events (seq from 1), oldest first. */
  events?: LogEvent<"task_event">[];
  /** Bytes in the middle left out of a very long one. */
  cut?: number;
}

/** A pseudo task's id for a subagent's conversation (a client's own caches key by it). */
export const agentKey = (taskId: string, job: string) => `${taskId}~agent~${job}`;
