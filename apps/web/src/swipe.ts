// D236, issue #329: the reply swipe's rules, apart from the DOM listener that applies them
// (reply.tsx useReplyGestures), so each one is tested on its own. A row of the conversation
// follows the finger either way: left (as in Telegram) or right (D236's, kept for muscle memory).
// The pebble shows on the side the row moves away from.

/** px sideways before it is a swipe. */
export const START = 14;
/** px up or down (before START) when it is a scroll instead. */
export const GIVE_UP = 10;
/** px past START: letting go replies. */
export const ARM = 56;
/** Past ARM the row gives like clay, at this rate, */
export const CLAY = 0.28;
/** up to this far. */
export const MAX = 96;
/** px back under ARM before arming again (finger jitter never buzzes twice). */
export const HYSTERESIS = 8;
/** px from either edge of the screen: the system's back gestures (iOS left, Android both). */
export const EDGE = 28;

export type Dir = "left" | "right";

/** Whether a press may start a swipe at all: never at either edge of the screen. */
export function startsAt(x0: number, width: number): boolean {
  return x0 >= EDGE && x0 <= width - EDGE;
}

/**
 * What a move so far means, before the swipe has begun: "scroll" (let go: the feed scrolls, or a
 * held link is being dragged), "wait" (too little yet), or the direction the row now follows.
 */
export function begin(dx: number, dy: number, link = false): "scroll" | "wait" | Dir {
  if (Math.abs(dy) > GIVE_UP) return "scroll";
  if (link && Math.abs(dx) > GIVE_UP) return "scroll"; // a link held is opened or copied, never swiped
  if (Math.abs(dx) < START) return "wait";
  return dx < 0 ? "left" : "right";
}

/** How far past START the finger is, in the swipe's own direction (never negative). */
export const travel = (dx: number, dir: Dir) => Math.max(0, (dir === "left" ? -dx : dx) - START);

/** How far the row moves for a travel d: 1:1 to ARM, then like clay, at most MAX; signed by side. */
export function offset(d: number, dir: Dir): number {
  const off = Math.min(d < ARM ? d : ARM + (d - ARM) * CLAY, MAX);
  return dir === "left" ? -off : off;
}

/** The pebble's look for a travel d: it fades and grows in with the finger, whole at ARM. */
export function progress(d: number): number {
  return Math.max(0, Math.min(1, d / ARM));
}

/** Armed from ARM; let go of only HYSTERESIS px back, so it buzzes once per crossing. */
export function armedAfter(armed: boolean, d: number): boolean {
  return armed ? d >= ARM - HYSTERESIS : d >= ARM;
}

/** Where the pebble's 32px box goes, relative to the row's parent, on the side the row leaves. */
export function markLeft(dir: Dir, row: { left: number; right: number }, parentLeft: number, rightAligned: boolean): number {
  if (dir === "left") return row.right - parentLeft - 38; // in the room the row leaves on its right
  // Right: the person's (right-aligned) just before its own bubble while there is room on screen;
  // else (the partner's, or a card as wide as the column) in the room the row leaves on its left.
  return rightAligned && row.left - 40 >= 8 ? row.left - parentLeft - 40 : row.left - parentLeft + 6;
}

/** What moves for a press: a task card (or a living message's bubble) alone, else the whole row. */
export const MOVES_ALONE = ".subject-card, .living > .partner";

interface Box {
  scrollWidth: number;
  clientWidth: number;
  parentElement: Box | null;
}

/**
 * Whether the press is inside something that scrolls sideways itself (a code block, a wide table,
 * a strip of chips) between the target and the feed: that keeps its own pan and is never swiped.
 */
export function inSidewaysScroll(target: Box | null, root: Box, overflowX: (el: Box) => string): boolean {
  for (let n = target; n && n !== root; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1 && /^(auto|scroll)$/.test(overflowX(n))) return true;
  }
  return false;
}
