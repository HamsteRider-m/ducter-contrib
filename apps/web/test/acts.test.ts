// D715 (tapnow): the book of taps that sent an action (src/acts.ts). A tap gets its own id
// in the same frame, is busy until that id's outcome arrives, its item leaves, core says no (the
// why in one line, tappable again), or 15 s pass; a second tap while it is busy is ignored.
import { describe, expect, test } from "bun:test";
import { ACT_WAIT_MS, Acts } from "../src/acts.ts";

describe("the book of taps (tapnow)", () => {
  test("a tap begins once and gets its own id; a second tap of it is ignored", () => {
    const acts = new Acts();
    const id = acts.begin("release:pr#1", 1000);
    expect(id).toBeTruthy();
    expect(acts.busy("release:pr#1")).toBe(true);
    expect(acts.begin("release:pr#1", 1001)).toBeUndefined();
    // Another item's control is its own tap.
    const other = acts.begin("release:pr#2", 1002);
    expect(other).toBeTruthy();
    expect(other).not.toBe(id);
  });

  test("the outcome is matched by its own id, never another tap's", () => {
    const acts = new Acts();
    const a = acts.begin("release:pr#1", 1000)!;
    const b = acts.begin("take:h1", 1000)!;
    expect(acts.resolve("someone-else", true)).toBeUndefined();
    expect(acts.busy("release:pr#1")).toBe(true);
    expect(acts.resolve(a, true)).toBe("release:pr#1");
    expect(acts.busy("release:pr#1")).toBe(false);
    expect(acts.busy("take:h1")).toBe(true);
    expect(acts.resolve(b, false, "It didn't take it.")).toBe("take:h1");
  });

  test("a failure shows its one-line why and makes the control tappable again", () => {
    const acts = new Acts();
    const id = acts.begin("take:h1", 1000)!;
    acts.fail("take:h1", "  ", "That didn't go through.");
    expect(acts.busy("take:h1")).toBe(false);
    expect(acts.err("take:h1")).toBe("That didn't go through.");
    const again = acts.begin("take:h1", 2000);
    expect(again).toBeTruthy();
    expect(again).not.toBe(id);
    expect(acts.err("take:h1")).toBeUndefined();
  });

  test("a tap with no answer is released after the wait with a gentle line, never stuck", () => {
    const acts = new Acts();
    acts.begin("look:kp1", 1000);
    expect(acts.sweep(1000 + ACT_WAIT_MS - 1, "No answer yet; try again.")).toEqual([]);
    expect(acts.busy("look:kp1")).toBe(true);
    expect(acts.sweep(1000 + ACT_WAIT_MS + 1, "No answer yet; try again.")).toEqual(["look:kp1"]);
    expect(acts.busy("look:kp1")).toBe(false);
    expect(acts.err("look:kp1")).toBe("No answer yet; try again.");
  });

  test("a successful outcome leaves no line; a reconnect forgets every tap", () => {
    const acts = new Acts();
    const id = acts.begin("end:t1", 1000)!;
    acts.resolve(id, true);
    expect(acts.err("end:t1")).toBeUndefined();
    acts.begin("end:t2", 1000);
    acts.clear();
    expect(acts.busy("end:t2")).toBe(false);
    expect(acts.begin("end:t2", 2000)).toBeTruthy();
  });
});