// D716 (#306, amending D210 (9)) + D254: where the reader is in an opened task, kept per
// device so opening a task lands on its latest messages (or the turn you were reading), finished
// or not, instead of restarting at the top.
import { AT_END, gapOf } from "./follow.ts";

export const TASK_PLACE_KEY = "ducter.taskplace.v1";
/** How many tasks' reading places stay kept on this device; the oldest go first. */
export const TASK_PLACE_KEEP = 100;
/** How far from the end before the Jump-to-latest button shows. */
export const TASK_JUMP_GAP = 240;

export interface TaskPlace {
  following: boolean;
  seq?: number;
  offset?: number;
  top: number;
  at: number;
}

export type TaskPlaceStore = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};

export interface TaskScrollBridge {
  following: boolean;
  initialSeq?: number;
  syncTop(top: number): void;
  detach(): void;
  turnTop?(seq: number): number | undefined;
  jumpToTurn?(seq: number, offset?: number): boolean;
  jumpToTop?(top: number): void;
}

export type TaskLanding =
  | { kind: "end" }
  | { kind: "wait" }
  | { kind: "turn"; seq: number; top: number }
  | { kind: "top"; top: number };

let storeOverride: TaskPlaceStore | undefined;
let cache: Map<string, TaskPlace> | undefined;
let cachedStore: TaskPlaceStore | undefined;
/** A disconnect clears everything, and a task view that was already mounted runs its unmount
 *  save after that; the epoch it captured lets the save tell it belongs to the old pairing. */
let epoch = 0;

function activeStore(): TaskPlaceStore | undefined {
  if (storeOverride) return storeOverride;
  try {
    return typeof localStorage === "object" ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

function evictOldest(m: Map<string, TaskPlace>) {
  if (m.size <= TASK_PLACE_KEEP) return;
  const byAge = [...m.entries()].sort((a, b) => a[1].at - b[1].at);
  for (const [id] of byAge.slice(0, m.size - TASK_PLACE_KEEP)) m.delete(id);
}

function hydrate(): Map<string, TaskPlace> {
  const s = activeStore();
  if (cache && cachedStore === s) return cache;
  const m = new Map<string, TaskPlace>();
  try {
    const raw = s?.getItem(TASK_PLACE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [id, val] of Object.entries(parsed as Record<string, unknown>)) {
          if (!id || !val || typeof val !== "object") continue;
          const p = val as Partial<TaskPlace>;
          if (typeof p.following !== "boolean" || typeof p.top !== "number" || !Number.isFinite(p.top) || typeof p.at !== "number" || !Number.isFinite(p.at)) continue;
          const top = Math.max(0, Math.round(p.top));
          if (p.following) {
            m.set(id, { following: true, top, at: p.at });
          } else {
            const seq = typeof p.seq === "number" && Number.isFinite(p.seq) && p.seq > 0 ? p.seq : undefined;
            const offset = seq !== undefined && typeof p.offset === "number" && Number.isFinite(p.offset) ? Math.round(p.offset) : undefined;
            m.set(id, { following: false, ...(seq !== undefined ? { seq } : {}), ...(offset !== undefined ? { offset } : {}), top, at: p.at });
          }
        }
      }
    }
  } catch {}
  evictOldest(m);
  cache = m;
  cachedStore = s;
  return m;
}

/** For tests: swaps the backing store and resets the in-memory cache. */
export function resetTaskPlaces(store?: TaskPlaceStore) {
  storeOverride = store;
  cache = undefined;
  cachedStore = undefined;
  epoch++;
}

/** The current pairing's generation: a view writes only while it still matches. */
export function taskPlaceEpoch(): number {
  return epoch;
}

/** Reads the saved reading position for `taskId`, or undefined if never visited on this device. */
export function readTaskPlace(taskId: string): TaskPlace | undefined {
  if (!taskId) return undefined;
  const p = hydrate().get(taskId);
  return p ? { ...p } : undefined;
}

/** Saves the reading position for `taskId`, evicting the oldest entries past TASK_PLACE_KEEP. */
export function saveTaskPlace(taskId: string, place: Omit<TaskPlace, "at"> & { at?: number }) {
  if (!taskId) return;
  const m = hydrate();
  const top = Math.max(0, Math.round(Number.isFinite(place.top) ? place.top : 0));
  const at = typeof place.at === "number" && Number.isFinite(place.at) ? place.at : Date.now();
  let next: TaskPlace;
  if (place.following) {
    next = { following: true, top, at };
  } else {
    const seq = typeof place.seq === "number" && Number.isFinite(place.seq) && place.seq > 0 ? place.seq : undefined;
    const offset = seq !== undefined && typeof place.offset === "number" && Number.isFinite(place.offset) ? Math.round(place.offset) : undefined;
    next = { following: false, ...(seq !== undefined ? { seq } : {}), ...(offset !== undefined ? { offset } : {}), top, at };
  }
  m.delete(taskId);
  m.set(taskId, next);
  evictOldest(m);
  try {
    cachedStore?.setItem(TASK_PLACE_KEY, JSON.stringify(Object.fromEntries(m)));
  } catch {}
}

/** Clears all saved task reading positions (called on device disconnect / pairing reset). */
export function clearTaskPlaces() {
  epoch++;
  const s = activeStore();
  cache = new Map();
  cachedStore = s;
  try {
    s?.removeItem(TASK_PLACE_KEY);
  } catch {}
}

export interface CaptureScroller {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  getBoundingClientRect(): { top: number; bottom: number };
}

export interface CaptureTurnNode {
  dataset: Record<string, string | undefined>;
  getBoundingClientRect(): { top: number; bottom: number };
}

export interface CaptureTurnsBox {
  querySelectorAll(s: string): Iterable<CaptureTurnNode>;
}

/** Captures the current reading position as either following-the-end, top-of-head, or a turn anchor. */
export function captureTaskPlace(sc: CaptureScroller, turnsBox: CaptureTurnsBox | null, following: boolean): Omit<TaskPlace, "at"> {
  const safeTop = Math.max(0, Math.round(Number.isFinite(sc.scrollTop) ? sc.scrollTop : 0));
  if (following || gapOf(sc) <= AT_END) {
    return { following: true, top: safeTop };
  }
  if (sc.scrollTop <= 4) {
    return { following: false, top: 0 };
  }
  let nodes: Iterable<CaptureTurnNode> = [];
  if (turnsBox) {
    try {
      nodes = turnsBox.querySelectorAll(":scope > .turn[data-seq]");
    } catch {
      nodes = turnsBox.querySelectorAll(".turn[data-seq]");
    }
  }
  const vr = sc.getBoundingClientRect();
  const vrBottom = vr.bottom > vr.top ? vr.bottom : vr.top + sc.clientHeight;
  for (const n of nodes) {
    const b = n.getBoundingClientRect();
    if (b.bottom > vr.top && b.top < vrBottom) {
      const seq = Number(n.dataset.seq);
      if (Number.isFinite(seq) && seq > 0) {
        return {
          following: false,
          seq,
          offset: Math.round(vr.top - b.top),
          top: safeTop,
        };
      }
    }
  }
  return { following: false, top: safeTop };
}

export interface ResolveLandingOpts {
  historyLoaded: boolean;
  histStale: boolean;
  indexStale: boolean;
  findTurnTop?: (seq: number) => number | undefined;
  maxScroll: number;
}

/** Resolves where an opened task should land once its history (and optional index) arrives. */
export function resolveTaskLanding(saved: TaskPlace | undefined, opts: ResolveLandingOpts): TaskLanding {
  if (!saved || saved.following) {
    return { kind: "end" };
  }
  const maxScroll = Math.max(0, opts.maxScroll);
  if (saved.seq != null) {
    const turnTop = opts.findTurnTop?.(saved.seq);
    if (turnTop !== undefined && Number.isFinite(turnTop)) {
      return {
        kind: "turn",
        seq: saved.seq,
        top: Math.max(0, Math.min(maxScroll, Math.round(turnTop + (saved.offset ?? 0)))),
      };
    }
    if (!opts.historyLoaded || opts.histStale || opts.indexStale) {
      return { kind: "wait" };
    }
  }
  return {
    kind: "top",
    top: Math.max(0, Math.min(maxScroll, Math.round(saved.top))),
  };
}
