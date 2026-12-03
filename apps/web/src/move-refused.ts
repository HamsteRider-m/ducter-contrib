// D-PENDING (D807): a task's move to another computer refused, said in the screens' language from its
// reason code. The runner's English (with git's or the worker's own words) stays in the task's steps;
// the Mac's twin is moveRefusedWords in views/loadout.go.
import type { MoveRefused } from "@ducter/protocol";

type Words = { t(key: string, ...args: unknown[]): string };

/** The Switch sheet's reason for a refused move: why, then where it stays, as it was. */
export function moveRefusedWords(L: Words, r: MoveRefused): string {
  const why = L.t(`move.no.${r.why}`, r.to);
  // A code from a newer home than this client: said as the steps saying why.
  return L.t("move.refused", why.startsWith("move.no.") ? L.t("move.no.other", r.to) : why, r.from);
}
