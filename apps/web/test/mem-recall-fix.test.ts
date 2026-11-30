// D708: the 想起了 card's 改. The corrected words go back through the same mem_fix path as
// Settings › 记忆's row (a new memory of the same kind supersedes the old id, whoever wrote it;
// D652), with the line's seq so the corrected reading follows that line on every client. The
// change itself is the confirmation: the corrected title and its quiet 你改过 mark, never a
// standing said line. A past conversation with another tool (D433) is the tool's: no Fix, no Forget.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";
import { memoryWords } from "../src/i18n-memory.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");

describe("Fix on the card the partner recalled from", () => {
  test("改 sends the memory's id, kind and the line's seq; the wait and the word belong to that card", async () => {
    const { A } = await import("../src/app.ts");
    const { Store } = await import("../src/store.ts");
    const { saidFor } = await import("../src/set-grid.tsx");
    A.L = strings("zh");
    A.S = new Store();
    A.mem = { state: "connected", noted: [], recallFixed: [] } as never;
    const sent: unknown[] = [];
    const send = A.send;
    (A as any).send = (f: unknown) => sent.push(f);
    try {
      A.memFix("m1", "周四发周报", "preference", 7);
      expect(sent.at(-1)).toEqual({ t: "mem_fix", id: "m1", title: "周四发周报", kind: "preference", seq: 7 });
      expect(A.memBusy).toEqual({ id: "m1", op: "fix", title: "周四发周报" });
      expect(saidFor("recall:7")).toBeUndefined(); // nothing is said before Mem answered
      A.receive({ t: "mem_done", id: "m1", op: "fix", ok: true, title: "周四发周报", newId: "m2", seq: 7 });
      // D708: the corrected reading is the confirmation; no standing said line is added.
      expect(saidFor("recall:7")).toBeUndefined();
      expect(saidFor("mem-about")).toBeUndefined(); // the Settings section's line is not taken
      expect(A.memFailed).toBeUndefined();
    } finally {
      (A as any).send = send;
    }
  });

  test("the card draws 改 and the corrected reading, and a thread card draws neither", () => {
    const r = src("recall.tsx");
    expect(r).toMatch(/A\.memFix\(id, w, r\.kind, seq\)/);
    expect(r).toMatch(/const fx = A\.mem\?\.recallFixed\?\.find\(\(x\) => x\.seq === seq\)/);
    expect(r).toMatch(/const id = fx\?\.memoryId \?\? r\.memoryId/);
    expect(r).toMatch(/const title = fx\?\.title \?\? r\.title/);
    // D708: the shared multi-line field at the card's content width, and the primary first
    // on the left (D533), disabled until the words changed; no standing said line.
    expect(r).toMatch(/<TextBox value=\{words\} label=\{t\("learned\.fix"\)\} onInput=\{setWords\} \/>/);
    expect(r).toMatch(/class="recall-fix"/);
    expect(r).toMatch(/<Btn kind="primary" size="sm" label=\{t\("recall\.fix\.save"\)\} disabled=\{/);
    expect(r).not.toMatch(/<Said/);
    // The thread branch (D433) has Open only, and never the fix or forget words.
    expect(r).toMatch(/thread \? \(\s*\/\/ D433:[\s\S]*?\) : busy \? \(/);
    // The corrected words are kept by the home for every client (MemView).
    const p = readFileSync(join(import.meta.dir, "../../../packages/protocol/src/index.ts"), "utf8");
    expect(p).toMatch(/recallFixed\?: \{ seq: number; title: string; memoryId\?: string; past\?: MemItemPast \}\[\]/);
  });

  test("zh and en carry every word the card uses", () => {
    for (const lang of ["zh", "en"] as const) {
      for (const k of ["learned.fix", "recall.fix.save", "learned.cancel", "learned.fixed", "mem.done.wait", "said.mem.fix"]) {
        expect(memoryWords[lang][k], `${lang} ${k}`).toBeTruthy();
      }
      expect(memoryWords[lang]["said.mem.fix"]).toContain("%s");
    }
  });
});
