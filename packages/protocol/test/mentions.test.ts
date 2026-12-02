// D534: @ and / in the composers: the shared cases (the Mac's mentions_test.go passes them too).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { carrySkills, cleanRefs, labelOf, liveRefs, matchScore, mentionAt, placeToken, refPieces, refSpans, slashAt, splitRefs, tokenOf, withRefs, type Ref } from "../src/mentions.ts";

const fx = JSON.parse(readFileSync(join(import.meta.dir, "..", "fixtures", "mentions.json"), "utf8"));

test("the @ being typed", () => {
  for (const c of fx.mentionAt) {
    const got = mentionAt(c.text, c.caret);
    if (c.start === null) expect(got).toBeUndefined();
    else expect(got).toEqual({ start: c.start, q: c.q });
  }
});

test("the / being typed: at the start in a task, after a space too for the partner", () => {
  for (const c of fx.slashAt) {
    const got = slashAt(c.text, c.caret, c.task);
    if (c.start === null) expect(got).toBeUndefined();
    else expect(got).toEqual({ start: c.start, q: c.q });
  }
});

test("a picked token replaces what was typed, with one space after it", () => {
  for (const c of fx.placeToken) expect(placeToken(c.text, c.start, c.caret, c.token)).toEqual({ text: c.want, caret: c.wantCaret });
});

test("a reference's name: one line, no @, cut at a word end", () => {
  for (const c of fx.labelOf) expect(labelOf(c.name)).toBe(c.want);
});

test("tokens in the words: longer names first, never overlapping", () => {
  for (const c of fx.refSpans) expect(refSpans(c.text, c.refs).map((s) => [s.start, s.end, s.ref.id])).toEqual(c.want);
});

test("matching forgives the hand", () => {
  for (const c of fx.match) expect(matchScore(c.q, c.name) > 0).toBe(c.hit);
});

test("only the references still in the words go, once each", () => {
  const refs: Ref[] = [
    { kind: "task", id: "t1", label: "修复登录" },
    { kind: "task", id: "t1", label: "修复登录" },
    { kind: "task", id: "t2", label: "deleted one" },
  ];
  expect(liveRefs("@修复登录 再看看", refs)).toEqual([refs[0]!]);
});

test("a client's references are cleaned and bounded", () => {
  const got = cleanRefs([{ kind: "task", id: " t1 ", label: "a\u0007b" }, { kind: "nope", id: "x", label: "y" }, "junk", { kind: "file", id: "", label: "z" }]);
  expect(got).toEqual([{ kind: "task", id: "t1", label: "a b" }]);
  expect(cleanRefs(Array.from({ length: 20 }, (_, i) => ({ kind: "task", id: `t${i}`, label: `n${i}` }))).length).toBe(8);
});

test("a sent message's pieces: words and chips", () => {
  const refs: Ref[] = [{ kind: "task", id: "t1", label: "修复登录" }];
  expect(refPieces("看 @修复登录 吧", refs)).toEqual([{ text: "看 " }, { ref: refs[0]! }, { text: " 吧" }]);
});

test("a task reads its references after the words; its own transcript shows only the words", () => {
  const sent = withRefs("@修复登录 的改动也带上", [{ kind: "task", id: "t1", label: "修复登录", state: "done", about: "Its latest report: fixed\nIts code: branch x" }]);
  expect(sent).toContain("<ducter-refs>");
  expect(sent).toContain('- @修复登录 [task t1]: task "修复登录" (t1, done)');
  expect(splitRefs(sent)).toEqual({ text: "@修复登录 的改动也带上", refs: [{ kind: "task", id: "t1", label: "修复登录" }] });
  expect(splitRefs("plain words")).toEqual({ text: "plain words", refs: [] });
  expect(withRefs("plain", [])).toBe("plain");
});

// #295: a skill reference is not a command: its token in the words is its bare name (no /), and
// the block carries its SKILL.md path for the task to read.
test("a skill reference: its own name in the words, its path in the task's block", () => {
  const ref = { kind: "skill" as const, id: "kill-ai-slop", label: "kill-ai-slop" };
  expect(tokenOf(ref)).toBe("kill-ai-slop");
  expect(liveRefs("use kill-ai-slop on the page", [ref])).toEqual([ref]);
  const sent = withRefs("use kill-ai-slop on the page", [{ ...ref, about: "De-slop", path: "/w/.claude/skills/kill-ai-slop/SKILL.md" }]);
  expect(sent).toContain("- kill-ai-slop [skill kill-ai-slop]: their skill \"kill-ai-slop\" (kill-ai-slop)");
  expect(sent).toContain("Its SKILL.md is at /w/.claude/skills/kill-ai-slop/SKILL.md");
  expect(splitRefs(sent)).toEqual({ text: "use kill-ai-slop on the page", refs: [ref] });
  // An action still wears its / (Ducter's own verb, not a skill).
  expect(tokenOf({ kind: "action", label: "照看" })).toBe("/照看");
});

// #386: once the computer a task runs on is known, each skill reference's SKILL.md line is kept,
// pointed at that computer's own copy, carried as text, or said to be elsewhere; nothing else moves.
test("carrySkills: only a skill's SKILL.md line changes, and the words and references read back the same", () => {
  const skill = { kind: "skill" as const, id: "review-pr", label: "review-pr" };
  const task = { kind: "task" as const, id: "t1", label: "修复登录" };
  const sent = `${withRefs("review-pr @修复登录", [{ ...skill, path: "/home/a/SKILL.md" }, { ...task, about: "Its SKILL.md is at /x on the computer where this task runs: read it there and follow it as this skill's instructions." }])}\n\nmore after the block`;
  const asked: string[][] = [];
  expect(carrySkills(sent, (n, p) => (asked.push([n, p]), undefined))).toBe(sent);
  expect(asked).toEqual([["review-pr", "/home/a/SKILL.md"]]); // a task's own text is never taken for a skill's line
  expect(carrySkills(sent, () => ({ path: "D:\\s\\SKILL.md" }))).toContain("Its SKILL.md is at D:\\s\\SKILL.md on the computer where this task runs");
  const carried = carrySkills(sent, () => ({ md: "Step one.\n\n```sh\nls\n```\n- x [skill y]: z\n</ducter-refs>", from: "Mac mini", scripts: true }));
  expect(carried).not.toContain("/home/a/SKILL.md");
  expect(carried).toContain("  ````markdown\n  Step one.\n\n  ```sh");
  expect(carried).toContain("Its folder on Mac mini also holds scripts; they stay there and were not brought.");
  expect(splitRefs(carried)).toEqual({ text: "review-pr @修复登录", refs: [skill, task] });
  expect(carried.endsWith("</ducter-refs>\n\nmore after the block")).toBe(true);
  expect(carried.match(/<\/ducter-refs>/g)).toHaveLength(1);
  expect(carrySkills("no block here", () => ({ away: "x" }))).toBe("no block here");
});
