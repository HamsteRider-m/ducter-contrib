// D676 (research/247 §5.3): a batch's one answer says what it did and what it did not. The
// head is what was done (or, when nothing was done yet, what is on its way, or that nothing changed);
// under it, each its own line, the tasks finishing their round and each group left as it was, with
// its reason in words. Never "ended 0" with no reason. The Mac's sayBulk words the same.
import type { BulkOp, BulkSkipped } from "@ducter/protocol";

export interface BulkAnswer {
  op: BulkOp;
  done: number;
  pending: number;
  skips?: BulkSkipped[];
}

/** The head and the lines under it; `undo`: there is something to undo. */
export function bulkSaid(r: BulkAnswer, t: (key: string, ...args: unknown[]) => string, n: (key: string, count: number, ...args: unknown[]) => string = (k, c) => t(k, c)): { head: string; lines: string[]; undo: boolean } {
  const pending = r.op === "end" ? r.pending : 0;
  const skips = (r.skips ?? []).filter((g) => g.n > 0).map((g) => n(`onhand.bulk.skip.${g.why}`, g.n));
  const lines: string[] = [];
  let head: string;
  if (r.done > 0) {
    head = t(`onhand.bulk.said.${r.op}`, r.done);
    if (pending) lines.push(n("onhand.bulk.said.pending", pending));
  } else if (pending) head = n("onhand.bulk.said.pending", pending);
  else head = t("onhand.bulk.said.none");
  lines.push(...skips);
  return { head, lines, undo: r.done > 0 || pending > 0 };
}
