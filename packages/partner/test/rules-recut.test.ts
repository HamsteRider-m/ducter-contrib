// D-PENDING: the rules eval's week (eval/rules-recut) without a model. Today's seed has none of
// the three rules in view (outside the window, not a digest anchor or gist); the seed with
// <your_words> has every one; the trimmed window holds more of the person's lines in the same
// budget. The real-model arms are eval/rules-recut/run.ts.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedsFor } from "../eval/rules-recut/lib.ts";
import { rulesRecutScenarios } from "../eval/rules-recut/scenarios.ts";
import { weeks } from "../eval/rules-recut/corpus.ts";

const dir = mkdtempSync(join(tmpdir(), "ducter-rules-recut-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

for (const lang of ["zh", "en"] as const) {
  test(`${lang}: the rules are out of today's seed and in <your_words>`, async () => {
    const s = await seedsFor(dir, lang);
    expect(s.digests).toBeGreaterThanOrEqual(2);
    expect(s.rules.map((r) => r.rule).sort()).toEqual(["bold", "merge", "table"]);
    for (const r of s.rules) {
      expect(r.at.today).toBe("none");
      expect(r.at.words).toBe("words");
      expect(["words", "window"]).toContain(r.at.trim);
    }
    // Paid only at a cut: the block is the person's lines, bounded.
    expect(s.tokens.words).toBeGreaterThan(s.tokens.today);
    expect(s.tokens.words - s.tokens.today).toBeLessThan(16_000);
    // The trimmed window starts earlier (more of the person's lines verbatim) for about the same tokens.
    expect(s.windowStart.trim).toBeLessThanOrEqual(s.windowStart.words);
    expect(s.tokens.trim).toBeLessThanOrEqual(s.tokens.words + 50);
  });
}

test("the corpus is sound: anchors are exact, rules are never anchors, every scenario seeds its week", () => {
  for (const lang of ["zh", "en"] as const) {
    for (const l of weeks[lang]) {
      if (l.anchor) expect(l.user!.includes(l.anchor)).toBe(true);
      expect(!!(l.rule && l.anchor)).toBe(false);
    }
  }
  expect(rulesRecutScenarios).toHaveLength(6);
  for (const sc of rulesRecutScenarios) {
    expect(sc.recutTokens).toBe(1_000);
    expect(sc.steps.length).toBeGreaterThanOrEqual(3); // a cold start and two re-cuts before the probe
    expect(sc.seed!.length).toBe(weeks[sc.rulesWeek!].length);
  }
});
