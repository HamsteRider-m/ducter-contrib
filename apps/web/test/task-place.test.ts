import { afterEach, describe, expect, test } from "bun:test";
import { AT_END } from "../src/follow.ts";
import {
  captureTaskPlace,
  clearTaskPlaces,
  readTaskPlace,
  resetTaskPlaces,
  resolveTaskLanding,
  saveTaskPlace,
  TASK_PLACE_KEEP,
  TASK_PLACE_KEY,
  type TaskPlaceStore,
} from "../src/task-place.ts";

function memStore(initial?: Record<string, string>): TaskPlaceStore & { raw: Map<string, string> } {
  const raw = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    raw,
    getItem: (k) => raw.get(k) ?? null,
    setItem: (k, v) => void raw.set(k, v),
    removeItem: (k) => void raw.delete(k),
  };
}

afterEach(() => {
  resetTaskPlaces();
});

describe("task-place persistence", () => {
  test("saves and reads round-trip, stripping seq/offset when following is true", () => {
    const store = memStore();
    resetTaskPlaces(store);

    saveTaskPlace("t1", { following: true, seq: 42, offset: 15, top: 1234.6, at: 1000 });
    expect(readTaskPlace("t1")).toEqual({ following: true, top: 1235, at: 1000 });

    saveTaskPlace("t2", { following: false, seq: 18, offset: -12.4, top: 640, at: 2000 });
    expect(readTaskPlace("t2")).toEqual({ following: false, seq: 18, offset: -12, top: 640, at: 2000 });

    clearTaskPlaces();
    expect(readTaskPlace("t1")).toBeUndefined();
    expect(readTaskPlace("t2")).toBeUndefined();
    expect(store.raw.has(TASK_PLACE_KEY)).toBe(false);
  });

  test("recovers cleanly from corrupt JSON and invalid entries", () => {
    const store = memStore({ [TASK_PLACE_KEY]: "{not valid json" });
    resetTaskPlaces(store);
    expect(readTaskPlace("t1")).toBeUndefined();

    const mixed = memStore({
      [TASK_PLACE_KEY]: JSON.stringify({
        bad1: { following: "yes", top: 10, at: 1 },
        bad2: { following: false, top: Number.NaN, at: 1 },
        ok: { following: false, seq: 9, offset: 24, top: 300, at: 500 },
      }),
    });
    resetTaskPlaces(mixed);
    expect(readTaskPlace("bad1")).toBeUndefined();
    expect(readTaskPlace("bad2")).toBeUndefined();
    expect(readTaskPlace("ok")).toEqual({ following: false, seq: 9, offset: 24, top: 300, at: 500 });
  });

  test("evicts oldest entries past TASK_PLACE_KEEP", () => {
    const store = memStore();
    resetTaskPlaces(store);
    for (let i = 0; i < TASK_PLACE_KEEP + 5; i++) {
      saveTaskPlace(`task-${i}`, { following: false, seq: i + 1, offset: 0, top: i * 10, at: 1000 + i });
    }
    for (let i = 0; i < 5; i++) {
      expect(readTaskPlace(`task-${i}`)).toBeUndefined();
    }
    for (let i = 5; i < TASK_PLACE_KEEP + 5; i++) {
      expect(readTaskPlace(`task-${i}`)).toBeDefined();
    }
  });
});

describe("resolveTaskLanding", () => {
  test("first open or saved at bottom resolves to end", () => {
    expect(resolveTaskLanding(undefined, { historyLoaded: true, histStale: false, indexStale: false, maxScroll: 2000 })).toEqual({ kind: "end" });
    expect(
      resolveTaskLanding({ following: true, top: 900, at: 1 }, { historyLoaded: true, histStale: false, indexStale: false, maxScroll: 2000 }),
    ).toEqual({ kind: "end" });
  });

  test("saved scrolled up with seq present lands on turn plus offset clamped to maxScroll", () => {
    const saved = { following: false, seq: 25, offset: 36, top: 800, at: 1 };
    expect(
      resolveTaskLanding(saved, {
        historyLoaded: true,
        histStale: false,
        indexStale: false,
        findTurnTop: (seq) => (seq === 25 ? 1100 : undefined),
        maxScroll: 2400,
      }),
    ).toEqual({ kind: "turn", seq: 25, top: 1136 });

    expect(
      resolveTaskLanding(
        { following: false, seq: 25, offset: 200, top: 800, at: 1 },
        {
          historyLoaded: true,
          histStale: false,
          indexStale: false,
          findTurnTop: () => 2350,
          maxScroll: 2400,
        },
      ),
    ).toEqual({ kind: "turn", seq: 25, top: 2400 });
  });

  test("waits when seq is not yet loaded and history or index is stale/unloaded", () => {
    const saved = { following: false, seq: 25, offset: 10, top: 800, at: 1 };
    expect(resolveTaskLanding(saved, { historyLoaded: false, histStale: false, indexStale: false, findTurnTop: () => undefined, maxScroll: 2000 })).toEqual({
      kind: "wait",
    });
    expect(resolveTaskLanding(saved, { historyLoaded: true, histStale: true, indexStale: false, findTurnTop: () => undefined, maxScroll: 2000 })).toEqual({
      kind: "wait",
    });
    expect(resolveTaskLanding(saved, { historyLoaded: true, histStale: false, indexStale: true, findTurnTop: () => undefined, maxScroll: 2000 })).toEqual({
      kind: "wait",
    });
  });

  test("falls back to top when seq is absent after history and index settle, or when saved at top", () => {
    expect(
      resolveTaskLanding(
        { following: false, seq: 25, offset: 10, top: 800, at: 1 },
        { historyLoaded: true, histStale: false, indexStale: false, findTurnTop: () => undefined, maxScroll: 2000 },
      ),
    ).toEqual({ kind: "top", top: 800 });

    expect(
      resolveTaskLanding(
        { following: false, top: 0, at: 1 },
        { historyLoaded: true, histStale: false, indexStale: false, findTurnTop: () => 500, maxScroll: 2000 },
      ),
    ).toEqual({ kind: "top", top: 0 });
  });
});

describe("captureTaskPlace", () => {
  const scroller = (scrollTop: number, scrollHeight: number, clientHeight: number) => ({
    scrollTop,
    scrollHeight,
    clientHeight,
    getBoundingClientRect: () => ({ top: 100, bottom: 100 + clientHeight }),
  });

  const turn = (seq: number, top: number, bottom: number) => ({
    dataset: { seq: String(seq) },
    getBoundingClientRect: () => ({ top, bottom }),
  });

  test("captures following when following=true or within AT_END slack", () => {
    expect(captureTaskPlace(scroller(500, 2000, 600), null, true)).toEqual({ following: true, top: 500 });
    expect(captureTaskPlace(scroller(2000 - 600 - AT_END, 2000, 600), null, false)).toEqual({
      following: true,
      top: 2000 - 600 - AT_END,
    });
  });

  test("captures top=0 when scrolled right to head without attaching a turn seq", () => {
    const box = { querySelectorAll: () => [turn(1, 220, 340)] };
    expect(captureTaskPlace(scroller(0, 2000, 600), box, false)).toEqual({ following: false, top: 0 });
    expect(captureTaskPlace(scroller(4, 2000, 600), box, false)).toEqual({ following: false, top: 0 });
  });

  test("captures first intersecting turn seq and signed viewport offset mid-transcript", () => {
    const box = {
      querySelectorAll: () => [
        turn(1, -200, 50), // above viewport (vr.top = 100)
        turn(2, 65, 240), // crosses top edge: offset = 100 - 65 = 35
        turn(3, 268, 420),
      ],
    };
    expect(captureTaskPlace(scroller(520, 2400, 600), box, false)).toEqual({
      following: false,
      seq: 2,
      offset: 35,
      top: 520,
    });
  });
});
