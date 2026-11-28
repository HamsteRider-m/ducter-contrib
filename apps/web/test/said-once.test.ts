// D677 (lead review): the agent's message whose words its report says again is drawn once, as the
// result card; words that differ stay (an identity, never a likeness). The Mac: TestSaidOnce.
import { expect, test } from "bun:test";
import type { Block } from "@ducter/protocol/src/transcript.ts";
import { saidOnce } from "../src/transcript.tsx";

test("a message its report says again word for word is the card only", () => {
  const body = [
    { k: "voice", seq: 1, text: "#11230 is open:  all 64 tests pass." },
    { k: "steps", seq: 2, lines: [] },
    { k: "report", seq: 3, state: "progress", text: "#11230 is open: all 64 tests pass." },
    { k: "voice", seq: 4, text: "Merged by Tide." },
    { k: "report", seq: 5, state: "done", text: "#11230 merged by Tide." },
  ] as Block[];
  expect(saidOnce(body).map((b) => b.seq)).toEqual([2, 3, 4, 5]);
});
