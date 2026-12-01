// #357 (D-PENDING): what the person said, with what the Log says came of each line, for the
// morning's loose ends (wider.ts talkLeads). Two kinds of fact, both read, never guessed:
//   took    the tasks these very words started: the partner's ack answered this message
//           (ack.replyTo) and its job became a task (job_status.taskId); the link reply.ts reads
//   answer  the partner's own first message replying to these words (ai_msg.replyTo), clipped
// And a task's brief as it was opened (task_open, on the task's own stream), whose web addresses
// are part of what the task is about.
import type { Bodies, LogEvent } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { TalkLine } from "./wider.ts";

const ANSWER_CHARS = 400;
const BRIEF_CHARS = 2000;

export function talkFromLog(log: LogStore, stream: string, keep: (e: LogEvent) => boolean, limit = 500): TalkLine[] {
  const said = log.read({ stream, kinds: ["user_msg"], limit }).filter(keep);
  if (!said.length) return [];
  const from = said[0]!.seq;
  const seqs = new Set(said.map((e) => e.seq));
  // The jobs each message started, and the tasks those jobs became.
  const jobsOf = new Map<number, Set<string>>();
  for (const e of log.read({ stream, fromSeq: from, kinds: ["ack"], limit: 5000 })) {
    const b = e.body as Bodies["ack"];
    if (!seqs.has(b.replyTo)) continue;
    if (!jobsOf.has(b.replyTo)) jobsOf.set(b.replyTo, new Set());
    jobsOf.get(b.replyTo)!.add(b.jobId);
  }
  const taskOfJob = new Map<string, string>();
  if (jobsOf.size)
    for (const e of log.read({ stream, fromSeq: from, kinds: ["job_status"], limit: 10_000 })) {
      const b = e.body as Bodies["job_status"];
      if (b.taskId && !taskOfJob.has(b.jobId)) taskOfJob.set(b.jobId, b.taskId);
    }
  // The partner's first answer to each message.
  const answers = new Map<number, string>();
  for (const e of log.read({ stream, fromSeq: from, kinds: ["ai_msg"], limit: 5000 })) {
    if (e.origin !== "partner") continue;
    const b = e.body as Bodies["ai_msg"];
    if (b.replyTo === undefined || !seqs.has(b.replyTo) || !b.text?.trim() || answers.has(b.replyTo)) continue;
    answers.set(b.replyTo, b.text.trim().slice(0, ANSWER_CHARS));
  }
  return said.map((e) => {
    const took = [...(jobsOf.get(e.seq) ?? [])].map((j) => taskOfJob.get(j)).filter((t): t is string => !!t);
    const answer = answers.get(e.seq);
    return { text: (e.body as Bodies["user_msg"]).text ?? "", at: Date.parse(e.ts), ...(took.length ? { took: [...new Set(took)] } : {}), ...(answer ? { answer } : {}) };
  });
}

/** A task's brief as it was opened, read once per task per gathering (the caller keeps the cache). */
export function briefReader(log: LogStore): (taskId: string) => string | undefined {
  const cache = new Map<string, string | undefined>();
  return (taskId) => {
    if (cache.has(taskId)) return cache.get(taskId);
    const e = log.read({ stream: `task:${taskId}`, fromSeq: 0, kinds: ["task_open"], limit: 1 })[0];
    const brief = e ? ((e.body as Bodies["task_open"]).brief ?? "").slice(0, BRIEF_CHARS) : undefined;
    cache.set(taskId, brief);
    return brief;
  };
}
