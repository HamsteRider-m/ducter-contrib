// D-PENDING: the offline re-cut replay reads a small Log and prices three policies; no model call.
import { expect, test } from "bun:test";
import type { Bodies } from "../../protocol/src/index.ts";
import { replay, scenario, trace, warmAfterIdle, type ReplayEvent } from "../eval/cache-replay.ts";

const T0 = Date.parse("2026-11-30T08:00:00Z");
const at = (min: number) => new Date(T0 + min * 60_000).toISOString();
const used = (min: number, turn: { input: number; cached: number; output: number; written?: number }, more: Partial<Bodies["partner_session"]> = {}): ReplayEvent => ({
  ts: at(min),
  kind: "partner_session",
  body: { event: "turn_used", harness: "claude-code", model: "opus", turn, ...more },
});

// A fresh start (50K), three warm single-call turns growing ~2K, a two-call turn, then 30 min idle
// (a resume whose cache held), then 3 hours idle and a fresh start again (the old build: 55 min).
const log: ReplayEvent[] = [
  used(0, { input: 50_000, cached: 0, output: 100 }),
  used(2, { input: 52_000, cached: 50_000, output: 100 }),
  used(4, { input: 54_000, cached: 52_000, output: 100 }),
  used(6, { input: 56_000, cached: 54_000, output: 100 }),
  used(8, { input: 116_000, cached: 112_000, output: 200 }),
  used(38, { input: 62_000, cached: 60_000, output: 100 }),
  used(220, { input: 51_000, cached: 0, output: 100 }),
];

test("the trace: fresh starts, calls, growth and the idle resume read from the Log", () => {
  const t = trace(log);
  expect(t.map((x) => x.fresh)).toEqual([true, false, false, false, false, false, true]);
  expect(t.map((x) => x.calls)).toEqual([1, 1, 1, 1, 2, 1, 1]);
  expect(t[1]!.growth).toBeGreaterThan(1_500);
  expect(t[1]!.growth).toBeLessThan(2_500);
  expect(t[6]!.forced).toBe(false); // 3 hours idle on the 55-minute build: the policy's own fresh start
  expect(t[0]!.rebuild).toBe(50_000);
  expect(warmAfterIdle(t)).toEqual([{ gapMin: 30, warm: true }]);
});

test("a logged context replaces the estimate, and a restart inside the TTL is forced in every policy", () => {
  const t = trace([used(0, { input: 50_000, cached: 0, output: 10, written: 0 }, { rebuildTokens: 50_000 }), used(5, { input: 49_000, cached: 0, output: 10, written: 0 }, { rebuildTokens: 49_000, contextTokens: 49_500 })]);
  expect(t[1]!.forced).toBe(true);
  expect(t[1]!.growth).toBe(500);
});

test("the replay: on an API key (5 min) the TTL starts fresh where 55 minutes resumes a dead cache", () => {
  const t = trace(log);
  const sc = scenario("claude-code API key", "claude-code", "apiKey", "opus");
  const [a, b, c] = sc.policies.map((p) => replay(t, sc.prices, p));
  // (a) resumes after 30 min on a 5-min cache: a miss that rewrites the whole context.
  expect(a!.misses).toBe(1);
  expect(b!.misses).toBe(0);
  expect(b!.fresh).toBe(3);
  expect(b!.total).toBeLessThan(a!.total);
  expect(Object.keys(a!.days)).toEqual(["2026-11-30"]);
  // (c) at ~62K the rewrite costs less than its quality weight: it keeps the session.
  expect(c!.misses).toBe(1);
});

test("the replay: on a subscription (1 h) the 30-min idle stays warm and the three policies agree", () => {
  const t = trace(log);
  const sc = scenario("claude-code subscription", "claude-code", "subscription", "opus");
  const [a, b] = sc.policies.map((p) => replay(t, sc.prices, p));
  expect(a!.misses).toBe(0);
  expect(a!.total).toBeCloseTo(b!.total, 0);
  // Every number is base-input tokens: a fresh 50K start alone weighs w·50K.
  expect(a!.total).toBeGreaterThan(2 * 50_000);
});

test("the replay: a context past Q re-cuts at the next turn in every policy", () => {
  // The second turn read a large file: the harness says the context holds 125K after it.
  const recut: ReplayEvent = { ts: at(2), kind: "partner_session", body: { event: "recut", harness: "codex", contextTokens: 125_000 } };
  const big = [used(0, { input: 50_000, cached: 0, output: 10 }), used(1, { input: 52_000, cached: 50_000, output: 10 }, { contextTokens: 125_000 }), recut, used(2.1, { input: 60_000, cached: 0, output: 10 })];
  const t = trace(big);
  expect(t[2]!.forced).toBe(false); // the Log's own re-cut, not a restart
  const sc = scenario("codex", "codex", "subscription", "gpt-6.2-astra");
  for (const p of sc.policies) expect(replay(t, sc.prices, p).recuts).toBe(1);
});
