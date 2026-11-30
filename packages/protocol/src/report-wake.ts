// Whether a task's report may wake the partner, before the subject rules decide (subjects.ts).
// One predicate for core and the partner, so the two never drift apart.
import type { Bodies } from "./index.ts";

/**
 * D587: a done made in a turn the person opened in the task (direct) wakes nobody: they read it
 * there. A progress report wakes nobody, unless it shows files: what a task shows reaches the
 * conversation only with a turn (D206, D746).
 */
export function reportMayWake(r: Bodies["report"]): boolean {
  if (r.state === "done" && r.direct) return false;
  return r.state !== "progress" || !!r.media?.length;
}
