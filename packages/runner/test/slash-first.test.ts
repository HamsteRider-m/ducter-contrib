// #295: a leading /command the person typed stays the message's first word, whatever note would
// otherwise sit before it: what the user changed in the workbench (takeEdits), what waits for the
// next turn after a compaction (deliver's prefix), a fresh session's seed (seedThen), and the
// line direct.ts adds under the person's own words. One shared helper, each path.
import { expect, test } from "bun:test";
import { afterCompaction, seedThen, userEditsNote } from "../src/brief.ts";
import { withDirectNote } from "../src/direct.ts";
import { slashKeepsFirst } from "../src/slash-first.ts";

const note = (n: string) => n;

test("the helper: a note goes before the words, after a leading /command", () => {
  expect(slashKeepsFirst("looks good, carry on", note("X"))).toBe("X\n\nlooks good, carry on");
  expect(slashKeepsFirst("/review", note("X"))).toBe("/review\n\nX");
  expect(slashKeepsFirst("  /compact now", note("X"))).toBe("  /compact now\n\nX");
  expect(slashKeepsFirst("", note("X"))).toBe("X");
  // The spaces-to-note separator is the caller's (deliver's "---").
  expect(slashKeepsFirst("/compact", note("Y"), "\n\n---\n\n")).toBe("/compact\n\n---\n\nY");
});

test("takeEdits' note: after a /command, before otherwise (the workbench test runs it end to end)", () => {
  const edits = userEditsNote([{ path: "a.ts", how: "edited" }]);
  expect(slashKeepsFirst("/review", edits).startsWith("/review\n\n")).toBe(true);
  expect(slashKeepsFirst("/skill:marker", edits).split("\n\n")[1]).toContain("edited a.ts");
  expect(slashKeepsFirst("carry on", edits).startsWith(edits)).toBe(true);
});

test("the compaction prefix: the brief and progress follow a /command (deliver's separator)", () => {
  const after = afterCompaction("THE BRIEF", undefined);
  expect(slashKeepsFirst("/compact", after, "\n\n---\n\n").startsWith("/compact\n\n---\n\n")).toBe(true);
  expect(slashKeepsFirst("carry on", after, "\n\n---\n\n").startsWith("Your context was just compacted")).toBe(true);
});

test("a fresh session's seed: the message that woke it keeps a /command first", () => {
  const seed = "The task moved here; check the work stands.";
  expect(seedThen(seed, "carry on")).toContain("The latest message for you:\ncarry on");
  expect(seedThen(seed, "/compact")).toBe("/compact\n\n" + seed);
  expect(seedThen(seed, "/skill:marker").startsWith("/skill:marker\n\n")).toBe(true);
});

test("withDirectNote: a slash command goes as typed with nothing after it", () => {
  expect(withDirectNote("都有哪些 space?")).toBe("都有哪些 space?\n\n(The user wrote this to you in this task's own box; they read your reply right under it.)");
  expect(withDirectNote("/review")).toBe("/review");
  expect(withDirectNote(" /compact")).toBe(" /compact");
});