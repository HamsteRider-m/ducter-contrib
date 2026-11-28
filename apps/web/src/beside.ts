// D685 (D677 (2), research/249 §root cause 2): an opened task can stand beside up to two
// others. The third zoom level for several things, never a new mode: each column is a whole
// opened task (its head, transcript and composer). The set is per window, kept on this device,
// and the width decides how many of them stand side by side: three from 1500, two from 1040,
// one below; the extra ones fold away in order and come back when the window widens.
//
// This module holds only the pure part (what the saved set looks like, and how many of it a
// width shows). The state itself is on AppState (app.ts), where it can prune ended tasks and
// move the route with it.

export const BESIDE_MAX = 3;
export const THREE_FROM = 1500;
export const TWO_FROM = 1040;
/** Below this the phone's one task is the whole screen; nothing folds beside it. */
export const SPLIT_FROM = 700;
const KEY = "ducter.beside.v1";

export type BesideSaved = { ids: string[]; focus: string };

const clean = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && !!x))].slice(-BESIDE_MAX) : [];

/** What this device last had beside, and which column had the keyboard. */
export function readBeside(): BesideSaved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ids: [], focus: "" };
    const v = JSON.parse(raw) as Partial<BesideSaved>;
    const ids = clean(v.ids);
    const focus = typeof v.focus === "string" && ids.includes(v.focus) ? v.focus : (ids.at(-1) ?? "");
    return { ids, focus };
  } catch {
    return { ids: [], focus: "" };
  }
}

export function writeBeside(s: BesideSaved) {
  try {
    const ids = clean(s.ids);
    if (!ids.length) return localStorage.removeItem(KEY);
    localStorage.setItem(KEY, JSON.stringify({ ids, focus: ids.includes(s.focus) ? s.focus : ids.at(-1) }));
  } catch {}
}

/** How many columns a window width can stand side by side. */
export function columnsAt(width: number): number {
  if (width >= THREE_FROM) return 3;
  if (width >= TWO_FROM) return 2;
  return 1;
}

/**
 * The columns a width shows, in their kept order. The focused column is always one of them:
 * the window slides along the order until it holds it, so widening brings back the neighbours
 * nearest to it. hidden is how many of the set are folded away.
 */
export function visibleColumns(ids: string[], focus: string, width: number): { shown: string[]; hidden: number } {
  const all = clean(ids);
  if (!all.length) return { shown: [], hidden: 0 };
  const n = Math.max(1, Math.min(columnsAt(width), all.length));
  let at = all.indexOf(focus);
  if (at < 0) at = all.length - 1;
  let start = at - (n - 1);
  if (start < 0) start = 0;
  if (start + n > all.length) start = all.length - n;
  const shown = all.slice(start, start + n);
  return { shown, hidden: all.length - shown.length };
}

/** The focused column's place among the shown, and which way ⌃Tab goes. */
export function stepColumn(shown: string[], focus: string, by: 1 | -1): string | undefined {
  const at = shown.indexOf(focus);
  if (at < 0) return shown[0];
  return shown[at + by];
}