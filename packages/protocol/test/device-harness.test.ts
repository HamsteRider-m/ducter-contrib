// D-PENDING (issue #365): a device's view of an agent carries whether it never takes a task that
// reads web pages, from the harness table (D416), so the clients can say so beside its Use it for
// tasks switch. Absent (never false) for every agent that can.
import { expect, test } from "bun:test";
import { deviceHarness, HARNESS_IDS, HARNESSES } from "../src/harnesses.ts";

test("deviceHarness carries noWebTasks from the table, and only there", () => {
  for (const id of HARNESS_IDS) {
    const h = deviceHarness({ harness: id, installed: true, loggedIn: true });
    if (HARNESSES[id].noWebTasks) expect(h.noWebTasks).toBe(true);
    else expect("noWebTasks" in h).toBe(false);
  }
  expect(deviceHarness({ harness: "antigravity", installed: true, loggedIn: true }).noWebTasks).toBe(true);
  // Said whether or not it is signed in: the limit is the agent's, not its account's.
  expect(deviceHarness({ harness: "antigravity", installed: false, loggedIn: false }).noWebTasks).toBe(true);
  for (const web of ["claude-code", "codex", "pi", "deepseek-harness"] as const) expect(deviceHarness({ harness: web, installed: true, loggedIn: true }).noWebTasks).toBeUndefined();
  // An agent plugin (issue #343) isn't in the table: nothing said.
  expect(deviceHarness({ harness: "my-acp", installed: true, loggedIn: true }).noWebTasks).toBeUndefined();
});
