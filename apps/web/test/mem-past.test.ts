// D710: a corrected memory's past on the web client. A corrected memory says so quietly, with the
// day Nowledge Mem recorded the correction (改过了 · {day} / Fixed · {day}), on Settings › 记忆's
// row, in 这周记下的 and on the 想起了 card; opening it (the row) or tapping the fact (the card and
// the week's line) shows the pair: what it said before, who wrote the original and when. The past
// is Mem's own answer (the EVOLVES link a correction writes); a memory Mem has no link for shows
// nothing. The Mac's twin is mem_past_test.go; the data is read in core's mem-past.ts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";
import { memoryWords } from "../src/i18n-memory.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");

describe("a corrected memory's past (D710)", () => {
  test("Settings › 记忆's row carries the quiet fact and opens the pair", () => {
    const m = src("memory.tsx");
    // The fact, with Mem's day, on the row itself.
    expect(m).toMatch(/m\.past && <small class="mem-past-mark" dir="auto">\{t\("mem\.past\.fixed", calDay\(A\.L, m\.past\.fixedAt\)\)\}<\/small>/);
    // Opened, the pair: what it said before, who wrote the original and when (each its own fact).
    expect(m).toMatch(/\{open && m\.past && !busy && <div class="chat-foot mem-item-past"><PastPair past=\{m\.past\} \/><\/div>\}/);
    expect(m).toMatch(/function PastPair\(\{ past \}/);
    expect(m).toMatch(/t\("mem\.past\.was", past\.title\)/);
    expect(m).toMatch(/bySource\(\{ by: past\.by/);
    expect(m).toMatch(/calDay\(A\.L, past\.at\)/);
  });

  test("the 想起了 card and the week's line say it, and the pair opens on request", () => {
    const r = src("recall.tsx");
    // The card: the fact is a quiet button (the shared control) that opens the pair; the plain
    // 你改过 stands only while Mem hasn't answered the past.
    expect(r).toMatch(/past && !fixing \? \(\s*<Btn kind="text" size="sm" flush chev expanded=\{showPast\} label=\{t\("mem\.past\.fixed", calDay\(A\.L, past\.fixedAt\)\)\}/);
    expect(r).toMatch(/\{past && showPast && !fixing && <PastPair past=\{past\} \/>\}/);
    // The week's line: the same fact, the same pair behind it.
    expect(r).toMatch(/n\.past \? \(\s*<Btn kind="text" size="sm" flush chev expanded=\{showPast\} label=\{t\("mem\.past\.fixed", calDay\(A\.L, n\.past\.fixedAt\)\)\}/);
    expect(r).toMatch(/\{n\.past && showPast && <PastPair past=\{n\.past\} \/>\}/);
    // Without Mem's answer the old marks stay, and nothing invents a day.
    expect(r).toMatch(/\) : \(\s*n\.corrected && t\("learned\.fixed"\)/);
    expect(r).toMatch(/\) : fx && !fixing \? \(/);
  });

  test("both languages carry the words; the day is Mem's, never typed in", () => {
    for (const lang of ["zh", "en"] as const) {
      expect(memoryWords[lang]["mem.past.fixed"]).toBeTruthy();
      expect(memoryWords[lang]["mem.past.fixed"]).toContain("%s");
      expect(memoryWords[lang]["mem.past.was"]).toBeTruthy();
      expect(memoryWords[lang]["mem.past.was"]).toContain("%s");
    }
    expect(memoryWords.zh["mem.past.fixed"]).toBe("改过了 %s");
    expect(memoryWords.en["mem.past.fixed"]).toBe("Fixed %s");
    // The day comes from the memory's own ISO time through calDay, not from a label.
    const f = src("format.ts");
    expect(f).toMatch(/export function calDay\(L: Strings, ymd: string \| undefined/);
  });

  test("the protocol carries the past on a row, a noted line, and a corrected recalled line", () => {
    const p = readFileSync(join(import.meta.dir, "../../../packages/protocol/src/index.ts"), "utf8");
    expect(p).toMatch(/export interface MemItemPast \{[\s\S]*?fixedAt: string;[\s\S]*?\}/);
    expect(p).toMatch(/past\?: MemItemPast/);
    expect(p).toMatch(/corrected\?: boolean; \/\*\* D710[^*]*\*\/ past\?: MemItemPast \}/);
    expect(p).toMatch(/recallFixed\?: \{ seq: number; title: string; memoryId\?: string; past\?: MemItemPast \}\[\]/);
  });
});
