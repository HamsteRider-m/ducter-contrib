// D478 (D477 phase 2b): a task opened with `replaces` (the partner's own record that it opens that
// task's work again) retires the old one quietly: one that didn't work out is set aside
// (superseded), and a finished one leaves On hand the way 移走 / Remove takes it (D454: Past tasks
// keeps it, and it comes back if it goes back to work). One still at work is left as it is, and the
// partner hears so. Never by title similarity: only the id the partner gave.
//
// D-PENDING (#338): core honours the recorded `replaces` on the real task_open whatever its origin
// (the runner writes every real open as origin system; a routine's safe retry records it too). Only
// the open that first records it retires: a later re-append of the same open (a retitle, a brief
// that came late, a start again) never retires the old one a second time. The old task must be the
// same partner's.
import type { Attention, Bodies } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { OnHandAway } from "./onhand-away.ts";
import type { CoreRegistry } from "./registry.ts";

const AT_WORK: Attention[] = ["queued", "working", "needs_you", "blocked"];

export type Replaced = { retired: true } | { retired: false; why: "unknown" | "same" | "at_work" };

export function replaceTask(o: { tasks: Pick<CoreRegistry, "get" | "setState">; away?: Pick<OnHandAway, "put"> }, newId: string, oldId: string): Replaced {
  if (oldId === newId) return { retired: false, why: "same" };
  const old = o.tasks.get(oldId);
  if (!old) return { retired: false, why: "unknown" };
  if (AT_WORK.includes(old.attention)) return { retired: false, why: "at_work" };
  if (old.attention === "failed") o.tasks.setState(oldId, "superseded", "archived", `opened again as ${newId}`);
  o.away?.put({ taskIds: [oldId] });
  return { retired: true };
}

/** D-PENDING (#338): retire, by id, the task a task_open records it replaces; returns the unsubscribe. */
export function retireOnOpen(o: { log: Pick<LogStore, "subscribe" | "read">; tasks: Pick<CoreRegistry, "get" | "setState">; away?: Pick<OnHandAway, "put"> }): () => void {
  const off = o.log.subscribe((e) => {
    if (e.kind !== "task_open") return;
    const b = e.body as Bodies["task_open"];
    if (!b.replaces || b.imported) return;
    const old = o.tasks.get(b.replaces);
    if (!old || old.persona !== e.persona) return;
    const earlier = o.log.read({ stream: e.stream, kinds: ["task_open"], beforeSeq: e.seq });
    if (earlier.some((x) => (x.body as Bodies["task_open"]).replaces === b.replaces)) return;
    replaceTask(o, b.taskId, b.replaces);
  });
  return () => void off();
}
