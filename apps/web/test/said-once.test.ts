// D680 (after D677's lead review): a result is said once.
//  (a) The agent's message whose words its report says again is the card only (an identity, never
//      a likeness).
//  (b) The turn's last message, when it is directly followed by that turn's report (no step, no
//      other message between), is the card only too, its own words one tap away on the card.
// The Mac: TestSaidOnce.
import { expect, test } from "bun:test";
import type { Block } from "@ducter/protocol/src/transcript.ts";
import { saidOnce } from "../src/transcript.tsx";

const seqs = (bs: Block[]) => bs.map((b) => b.seq);
const saidOf = (b: Block) => (b.k === "report" ? b.said : undefined);

test("a message its report says again word for word is the card only, with no second tap", () => {
  const body = [
    { k: "voice", seq: 1, text: "#11230 is open:  all 64 tests pass." },
    { k: "steps", seq: 2, lines: [] },
    { k: "report", seq: 3, state: "progress", text: "#11230 is open: all 64 tests pass." },
  ] as Block[];
  const out = saidOnce(body);
  expect(seqs(out)).toEqual([2, 3]);
  expect(saidOf(out[1]!)).toBeUndefined(); // identical words: the card already says them
});

test("the last message directly before the report is the card only, its words one tap away", () => {
  const body = [
    { k: "voice", seq: 1, text: "独立复审通过，两条评审意见均已解决。", full: 42_000 },
    { k: "report", seq: 2, state: "done", text: "独立复审完成，两条行内意见均已解决。" },
  ] as Block[];
  const out = saidOnce(body);
  expect(seqs(out)).toEqual([2]);
  // The whole words stay openable (D320's Show all) from the card.
  expect(saidOf(out[0]!)).toEqual({ seq: 1, text: "独立复审通过，两条评审意见均已解决。", full: 42_000 });
});

test("a step or another message between them keeps both, as before", () => {
  const stepped = [
    { k: "voice", seq: 1, text: "Independent review passed." },
    { k: "steps", seq: 2, lines: [] },
    { k: "report", seq: 3, state: "done", text: "Independent review is done." },
  ] as Block[];
  expect(seqs(saidOnce(stepped))).toEqual([1, 2, 3]);
  expect(saidOf(saidOnce(stepped)[2]!)).toBeUndefined();

  const twoMessages = [
    { k: "voice", seq: 1, text: "Reading the review." },
    { k: "steps", seq: 2, lines: [] },
    { k: "voice", seq: 3, text: "Independent review passed." },
    { k: "report", seq: 4, state: "done", text: "Independent review is done." },
  ] as Block[];
  // Only the last message is the one directly before the report; the earlier one stays.
  expect(seqs(saidOnce(twoMessages))).toEqual([1, 2, 4]);
  expect(saidOf(saidOnce(twoMessages)[2]!)).toEqual({ seq: 3, text: "Independent review passed." });
});

test("identical text anywhere keeps (a): no second tap when an earlier rule already said it", () => {
  const body = [
    { k: "voice", seq: 1, text: "  Independent review passed. " },
    { k: "report", seq: 2, state: "progress", text: "A different summary." },
    { k: "report", seq: 3, state: "done", text: "Independent review passed." },
  ] as Block[];
  const out = saidOnce(body);
  expect(seqs(out)).toEqual([2, 3]);
  expect(saidOf(out[0]!)).toBeUndefined();
});

test("a provider's error is a failure, not the agent's own words: it stays", () => {
  const body = [
    { k: "voice", seq: 1, text: "⚠️ Error: RESOURCE_EXHAUSTED (code 429): rate limited" },
    { k: "report", seq: 2, state: "blocked", text: "Waiting on the limit." },
  ] as Block[];
  const out = saidOnce(body);
  expect(seqs(out)).toEqual([1, 2]);
  expect(saidOf(out[1]!)).toBeUndefined();
});

test("a report with no message before it is untouched", () => {
  const body = [{ k: "report", seq: 1, state: "done", text: "Done." }] as Block[];
  const out = saidOnce(body);
  expect(seqs(out)).toEqual([1]);
  expect(saidOf(out[0]!)).toBeUndefined();
});
