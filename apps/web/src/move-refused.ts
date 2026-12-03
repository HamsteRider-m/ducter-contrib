// D-PENDING (D807): a task's move to another computer refused, said in the screens' language from its
// reason code. The runner's English (with git's or the worker's own words) stays in the task's steps;
// the Mac's twin is moveRefusedWords in views/loadout.go.
import type { MoveRefused } from "@ducter/protocol";

type Words = { t(key: string, ...args: unknown[]): string };

const NBSP = String.fromCharCode(0xa0);
const JOIN = String.fromCharCode(0x2060);

/** A name filled into a line, kept whole: no-break spaces, and a word joiner around a hyphen, slash or dot. */
export function wholeName(s: string): string {
  return s.replace(/ /g, NBSP).replace(/[-/.]/g, (x) => JOIN + x + JOIN);
}

/** The Switch sheet's reason for a refused move: why, then where it stays, as it was. Each computer's name stays whole. */
export function moveRefusedWords(L: Words, r: MoveRefused): string {
  const to = wholeName(r.to);
  const why = L.t(`move.no.${r.why}`, to);
  // A code from a newer home than this client: said as the steps saying why.
  return L.t("move.refused", why.startsWith("move.no.") ? L.t("move.no.other", to) : why, wholeName(r.from));
}
