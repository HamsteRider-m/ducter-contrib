// D712 (the author's home, 0.1.117, 2026-11-30 09:55): a task asked whether to post three
// hand-over comments and the person answered 好 (Go). The partner was woken by the answer and spoke
// a status of that same work from *before* the Go (「接手留言还没确认发出。」), which stayed in the
// conversation contradicted by the task's own next report.
//
// A task's own question answered is carried out by that task — the answer is forwarded to it and it
// acts on it. The partner is not woken to speak about the action: it waits for the task's report (or
// says nothing), so it can never speak a pre-Go status of a Go that is already being carried out.
// The exceptions are the answers *Ducter* carries out itself, whose code paths live in the partner:
// a relayed message to another agent (D448), another agent's question (X1), a first-message card
// (D334/D604), the ask to keep a saying (D379) and a trust card (X2/D170) — those still wake the
// partner, which acts on them by code before any turn. A partner-level ask (no task) is the
// partner's own: its answer wakes it as before.
//
// This is the code guard for the invariant; what the partner says once it *is* woken (the task's
// report) is the model's judgement as always (principle 21).
import type { Bodies } from "./index.ts";

/**
 * Whether a decision_resolved must reach the partner at all, besides the rule `triggersPartner` /
 * `isTrigger` already keep (write, ended, said, inTask, a reply's own wake).
 */
export function answerWakesPartner(d: Bodies["decision"] | undefined): boolean {
  // Unknown (an older Log, a decision this home didn't project): keep today's rule.
  if (!d) return true;
  // D-PENDING: a drawn partner's Add it / Not now: Ducter carries it out by code (the new partner
  // walks into its own conversation); nobody is woken to say it again.
  if (d.partnerDraft) return false;
  // The partner's own ask: the answer is for the partner to act on.
  if (!d.taskId) return true;
  // Answers Ducter carries out itself, by code, in the partner: they must still reach it.
  if (d.relay || d.asker || d.sender || d.saying || d.trust) return true;
  // A task's own question: the task acts on the answer. No partner turn.
  return false;
}