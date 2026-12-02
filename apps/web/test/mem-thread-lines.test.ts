// D-PENDING: the 想起了 card for a past conversation with another AI tool (D433) shows which part of it the
// answer leaned on: the lines Nowledge Mem returned to that turn's search, each with who said it (你 /
// the tool), and 不再显示这条 / Don't show this again, which only hides the line (the conversation is
// the tool's; nothing is written to Mem). An older line without lines keeps today's card.
// The Mac has the same rules (apps/desktop/internal/views/mem_thread_lines_test.go).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { memoryWords } from "../src/i18n-memory.ts";
import { threadLines } from "../src/mem-view.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");

describe("the past conversation's card shows its lines (D-PENDING)", () => {
  test("each line names who said it: the person, or the tool the conversation was with", () => {
    const r = { by: "tool" as const, from: "Codex", thread: true as const, lines: [{ who: "user" as const, text: "the recall test is flaky again" }, { who: "assistant" as const, text: "It raced the index build; await indexReady() first." }] };
    expect(threadLines(r)).toEqual([
      { who: "you", text: "the recall test is flaky again" },
      { who: "Codex", text: "It raced the index build; await indexReady() first." },
    ]);
  });

  test("nothing for a memory, an older line without lines, or a tool Mem didn't name", () => {
    expect(threadLines({ by: "tool", from: "Codex", thread: true })).toEqual([]);
    expect(threadLines({ by: "tool", from: "Claude Code", lines: [{ who: "user", text: "x" }] })).toEqual([]);
    expect(threadLines({ by: "tool", thread: true, lines: [{ who: "user", text: "x" }] })).toEqual([]);
  });

  test("never more than two, never a blank one", () => {
    const lines = [
      { who: "user" as const, text: " " },
      { who: "user" as const, text: "one" },
      { who: "assistant" as const, text: "two" },
      { who: "user" as const, text: "three" },
    ];
    expect(threadLines({ by: "tool", from: "Codex", thread: true, lines }).map((l) => l.text)).toEqual(["one", "two"]);
  });

  test("the card draws the lines and 不再显示这条, which only hides the line", () => {
    const r = src("recall.tsx");
    expect(r).toMatch(/const said = thread \? threadLines\(r\) : \[\]/);
    expect(r).toMatch(/class="recall-said"/);
    // The hide is the same hidden-line path as Forget's (the home writes nothing to Mem for a thread).
    expect(r).toMatch(/label=\{t\("recall\.thread\.hide"\)\}[^\n]*onClick=\{\(\) => \(A\.forget\(r\.seq\), closeSheet\(\)\)\}/);
    // Still no Fix and no Forget for a conversation: the tool's.
    const branch = r.slice(r.indexOf("thread ? (\n            // D433:"), r.indexOf(") : busy ? ("));
    expect(branch).not.toMatch(/learned\.fix|partner\.memory\.forget/);
  });

  test("zh and en carry the card's words; the speakers are short", () => {
    for (const lang of ["zh", "en"] as const) {
      for (const k of ["recall.thread.hide", "recall.thread.you", "recall.thread.said"]) expect(memoryWords[lang][k], `${lang} ${k}`).toBeTruthy();
      expect(memoryWords[lang]["recall.thread.you"]!.length).toBeLessThanOrEqual(4);
      expect(memoryWords[lang]["recall.thread.hide"]).not.toContain(" · ");
    }
  });
});
