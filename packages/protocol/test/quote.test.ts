// D-PENDING (#307, HamsteRider-m): 引用 / Quote, several parts of the conversation with a note
// each, in one message (design/remarks.md). This file locks the pure rules shared by the home and
// every client: the caps (8 quotes, 600 code points a quote, 280 a note), the cleaning of what a
// client sent, a cut that never splits a surrogate pair, a code quote keeping its lines, the chip's
// label in the language's own quotation marks, and plainWords keeping a fenced code block's words
// (it used to drop them, so a quote from a code block could never be found).
import { expect, test } from "bun:test";
import { QUOTES_MAX, QUOTE_MAX, QUOTE_NOTE_MAX, cleanQuotes, clipPart, plainWords, quoteLabel } from "@ducter/protocol";

test("the caps are the author's: 8 quotes, 600 code points a quote, 280 a note", () => {
  expect(QUOTES_MAX).toBe(8);
  expect(QUOTE_MAX).toBe(600);
  expect(QUOTE_NOTE_MAX).toBe(280);
});

test("plainWords keeps a fenced code block's words (the fence marks and its language go)", () => {
  expect(plainWords("Run this:\n```ts\nconst ttl = 1000;\nawait sleep(ttl)\n```\nthen try again")).toBe("Run this: const ttl = 1000; await sleep(ttl) then try again");
  // The rest of the Markdown rule is unchanged.
  expect(plainWords("## Done\n- **merged** [the PR](https://x/1) and `ran tests`")).toBe("Done merged the PR and ran tests");
});

test("cleanQuotes: at most 8, each with an id, a message and its words; the rest dropped", () => {
  const many = Array.from({ length: 11 }, (_, i) => ({ id: `q${i}`, seq: 10 + i, part: `part ${i}` }));
  const got = cleanQuotes(many);
  expect(got.length).toBe(QUOTES_MAX);
  expect(got.map((q) => q.id)).toEqual(["q0", "q1", "q2", "q3", "q4", "q5", "q6", "q7"]);
  // No words, no message, a repeated id, junk: dropped.
  expect(cleanQuotes([{ id: "a", seq: 3, part: "  " }, { id: "b", seq: -1, part: "x" }, { id: "c", seq: 4, part: "one" }, { id: "c", seq: 5, part: "two" }, null, "x", { seq: 6, part: "no id" }])).toEqual([{ id: "c", seq: 4, part: "one" }]);
  expect(cleanQuotes("nope")).toEqual([]);
  expect(cleanQuotes(undefined)).toEqual([]);
});

test("cleanQuotes: a note is cut at 280, a part at 600 code points, never splitting a surrogate pair", () => {
  const [q] = cleanQuotes([{ id: "x", seq: 9, findId: "f1", part: "𝒜".repeat(700), note: "n".repeat(400), ask: 2 }]);
  expect([...q!.part].length).toBe(QUOTE_MAX);
  expect(q!.part.endsWith("…")).toBe(true);
  expect(q!.part).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/); // no lone high surrogate
  expect([...q!.note!].length).toBe(QUOTE_NOTE_MAX);
  expect(q!.findId).toBe("f1");
  expect("ask" in q!).toBe(false); // a quote is a part of the message, never a line under it
  // An empty note is no note.
  expect(cleanQuotes([{ id: "y", seq: 9, part: "a", note: "   " }])[0]).toEqual({ id: "y", seq: 9, part: "a" });
});

test("clipPart: prose is one line; a code quote keeps its lines and indentation", () => {
  expect(clipPart("  keep the\n 55-minute   fallback ").text).toBe("keep the 55-minute fallback");
  const code = clipPart("if (ttl) {\n  await sleep(ttl)\n}\n", QUOTE_MAX, true);
  expect(code.text).toBe("if (ttl) {\n  await sleep(ttl)\n}");
  expect(code.clipped).toBe(false);
  const long = clipPart("word ".repeat(200), 50);
  expect(long.clipped).toBe(true);
  expect([...long.text].length).toBeLessThanOrEqual(50);
  expect(long.text.endsWith("word…")).toBe(true); // cut at a word
});

test("quoteLabel: the quote in the language's own marks, one line, cut", () => {
  expect(quoteLabel("第一周迁移全部接口", "zh")).toBe("「第一周迁移全部接口」");
  expect(quoteLabel("migrate all endpoints\nin week 1", "en")).toBe("“migrate all endpoints in week 1”");
  const cut = quoteLabel("a".repeat(200), "en");
  expect([...cut].length).toBeLessThanOrEqual(42);
  expect(cut).toContain("…");
});
