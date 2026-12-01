// D-PENDING: an offline replay of when the partner's session should be cut, from the Log's own
// `partner_session` events (turn_used, recut) and the idle gaps between turns. No model call.
//
// It reads what each turn used, rebuilds a trace (when, how many model calls, how much the context
// grew), and replays that trace under three policies:
//   (a) fixed:  cold after 55 minutes idle (the threshold before D733);
//   (b) ttl:    cold after the harness's own cache TTL for its sign-in (D733, harness-facts.ts);
//   (c) rule:   (b), plus the cost rule: re-cut ⇔ over ∨ cheap ∨ (cold ∧ w·(C−R) > W),
//               over = C ≥ Q, cheap = n·(C−R) ≥ 2·(w·R + W)/ρ.
// Every policy also re-cuts at Q (today's recutAt) and starts fresh where the real one was forced
// to (a restart, a new release's prompt): those are not the policy's to choose.
//
// The weight is in base-input tokens: cache writes (and uncached input) at w, cache reads at ρ,
// output at 1, as `usageWeight` counts output. It holds for quota as for money.
//
// Usage: bun packages/partner/eval/cache-replay.ts <events.jsonl> [--persona default]
// where each line is a Log event ({ ts, persona?, kind, body }), e.g. a `kind = 'partner_session'`
// export of ducter.db. The data stays outside git.
import { readFileSync } from "node:fs";
import type { Bodies } from "../../protocol/src/index.ts";
import { CACHE_TTL_FALLBACK_MS, cachePrice, cacheTtlMs } from "../../protocol/src/harness-facts.ts";
import { isHarnessId } from "../../protocol/src/harnesses.ts";

export interface ReplayEvent {
  ts: string;
  persona?: string;
  kind: string;
  body: Bodies["partner_session"];
}

/** One partner turn, as the replay sees it. */
export interface TraceTurn {
  at: number;
  persona: string;
  harness: string;
  model?: string;
  /** Model calls in the turn (a tool call adds one). */
  calls: number;
  /** What the context grew by in the turn: the input's new part, tool results, the reply. */
  growth: number;
  output: number;
  /** The real session started fresh on this turn (after a re-cut, an idle drop, a restart). */
  fresh: boolean;
  /** The real session resumed, but the provider's cache had gone (the first call was uncached). */
  missed: boolean;
  /** A fresh start no idle policy chose: a restart, a release, a re-cut at Q. Kept in every policy. */
  forced: boolean;
  /** The rebuild's size, estimated where the real one started fresh. */
  rebuild?: number;
  /** A fresh start whose first call still read most of its seed from the provider's cache (a prefix shared with an earlier seed). */
  seedCached?: true;
  /** The idle gap before the turn (ms); Infinity for the first. */
  gap: number;
}

/** A warm turn's uncached part is its growth (a few K); a first call that read nothing is more. INFERRED. */
const FRESH_UNCACHED = 8_000;

/**
 * The trace from a Log. A turn's `input` sums every model call's input (cache reads included), so
 * the call count is input / the context at the start, and the growth follows from calls growing
 * linearly from that context to the last one. A first call that read little from the cache is a
 * fresh start (its uncached part is near the last rebuild size) or a resumed session whose cache
 * had gone (its uncached part is near the context it resumed). Where the Log already has the
 * context after the turn (`contextTokens`, D-PENDING), that is used instead.
 */
export function trace(events: readonly ReplayEvent[], fixedColdMs = CACHE_TTL_FALLBACK_MS): TraceTurn[] {
  const out: TraceTurn[] = [];
  const by = new Map<string, { c?: number; r?: number; at?: number; recut?: boolean }>();
  const sorted = [...events].filter((e) => e.kind === "partner_session").sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  for (const e of sorted) {
    const p = e.persona ?? "default";
    const s = by.get(p) ?? {};
    by.set(p, s);
    const b = e.body;
    if (b.event === "recut") {
      s.recut = true;
      continue;
    }
    if (b.event !== "turn_used" || !b.turn) continue;
    const at = Date.parse(e.ts);
    const gap = s.at === undefined ? Number.POSITIVE_INFINITY : at - s.at;
    const { input, output } = b.turn;
    const cached = b.turn.cached ?? 0;
    const uncached = Math.max(0, input - cached);
    const prev = s.c;
    // The idle policy of the turn's day. The Log has no "why": a turn from a D733 build (it logs
    // `written`) used the harness's TTL, an older one the fixed 55 minutes.
    const coldThen = b.turn.written !== undefined && isHarnessId(b.harness) ? cacheTtlMs(b.harness, "subscription") : fixedColdMs;
    // Fresh by the code's own rule: the first turn seen, after a re-cut, a logged rebuild, or idle past the policy.
    const byRule = prev === undefined || b.rebuildTokens !== undefined || s.recut === true || gap > coldThen;
    const firstUncached = uncached >= Math.max(FRESH_UNCACHED, 0.5 * Math.min(prev ?? uncached, s.r ?? prev ?? uncached));
    // Otherwise a first call that read little from the cache is a restart (its uncached part is
    // near the last rebuild) or a resumed session whose cache had gone (near the context).
    const fresh = byRule || (firstUncached && s.r !== undefined && prev !== undefined && Math.abs(uncached - s.r) < Math.abs(uncached - prev));
    const missed = !fresh && firstUncached;
    const base = fresh ? (b.rebuildTokens ?? (firstUncached ? uncached : (s.r ?? input))) : (prev ?? uncached);
    const calls = Math.max(1, Math.round(input / Math.max(1, base)));
    let after: number;
    if (b.contextTokens) after = b.contextTokens;
    else if (calls === 1) after = Math.max(base, input) + output;
    else after = 2 * (input / calls) - base + output;
    const growth = b.contextTokens ? Math.max(0, after - base) : Math.min(Math.max(output, after - base), input + output);
    // A fresh start no idle policy chose (a restart, a new prompt).
    const forced = fresh && s.recut !== true && !(gap > coldThen) && s.at !== undefined;
    const t: TraceTurn = { at, persona: p, harness: b.harness, ...(b.model ? { model: b.model } : {}), calls, growth, output, fresh, missed, forced, gap };
    if (fresh) t.rebuild = base;
    if (fresh && !firstUncached && s.at !== undefined) t.seedCached = true;
    out.push(t);
    s.c = base + growth;
    if (fresh) s.r = base;
    s.at = at;
    s.recut = false;
  }
  return out;
}

export interface Prices {
  write: number;
  read: number;
}

export interface Policy {
  name: string;
  /** Idle past this and the session is cold (a policy's choice). */
  coldMs: number;
  /** How long the provider really keeps the cache (a fact, not a choice): a resumed session past it re-writes. */
  cacheLifeMs: number;
  /** The cost rule (c), with its quality weight W. */
  rule?: { W: number };
}

export interface ReplayResult {
  /** Weight per day (YYYY-MM-DD, UTC), in base-input tokens. */
  days: Record<string, number>;
  total: number;
  fresh: number;
  misses: number;
  recuts: number;
}

/**
 * Replays a trace. A fresh start writes the rebuild R and the turn's growth; a warm resume reads
 * the context C and writes the growth; a resume past the cache's life writes C again. Later calls
 * in a turn read what the earlier ones wrote.
 */
export function replay(turns: readonly TraceTurn[], prices: Prices, policy: Policy, Q = 120_000): ReplayResult {
  const days: Record<string, number> = {};
  let total = 0;
  let fresh = 0;
  let misses = 0;
  let recuts = 0;
  const st = new Map<string, { c: number; n: number; r: number; recut: boolean }>();
  const W = policy.rule?.W ?? 0;
  const { write: w, read: rho } = prices;
  for (const t of turns) {
    let s = st.get(t.persona);
    const r = t.rebuild ?? s?.r ?? 60_000;
    let start: "fresh" | "warm" | "miss";
    if (!s || t.forced || s.recut) start = "fresh";
    else if (t.gap > policy.coldMs) start = policy.rule && !(w * (s.c - r) > W) ? (t.gap > policy.cacheLifeMs ? "miss" : "warm") : "fresh";
    else start = t.gap > policy.cacheLifeMs ? "miss" : "warm";
    if (s?.recut && !t.forced) recuts++;
    if (!s) s = { c: r, n: 0, r, recut: false };
    if (start === "fresh") (s.c = r), (s.n = 0), fresh++;
    if (start === "miss") misses++;
    const B = s.c;
    const k = t.calls;
    const written = (start === "warm" ? 0 : B) + t.growth;
    const read = (start === "warm" ? k * B : (k - 1) * B) + (t.growth * (k - 1)) / 2;
    const weight = written * w + read * rho + t.output;
    const day = new Date(t.at).toISOString().slice(0, 10);
    days[day] = (days[day] ?? 0) + weight;
    total += weight;
    s.c = B + t.growth;
    s.n++;
    s.r = t.rebuild ?? s.r;
    const over = s.c >= Q;
    const cheap = !!policy.rule && s.n * (s.c - s.r) >= (2 * (w * s.r + W)) / rho;
    s.recut = over || cheap;
    st.set(t.persona, s);
  }
  return { days, total, fresh, misses, recuts };
}

/** The resumes after an idle gap and whether the provider's cache held: the measured P(warm). */
export function warmAfterIdle(turns: readonly TraceTurn[], minGapMs = 5 * 60_000): { gapMin: number; warm: boolean }[] {
  return turns.filter((t) => !t.fresh && Number.isFinite(t.gap) && t.gap > minGapMs).map((t) => ({ gapMin: Math.round(t.gap / 60_000), warm: !t.missed }));
}

export interface Scenario {
  label: string;
  prices: Prices;
  policies: Policy[];
}

/** The three policies for one harness and sign-in, priced from harness-facts.ts. */
export function scenario(label: string, harness: "claude-code" | "codex", auth: "apiKey" | "subscription", model: string, cacheLifeMs?: number): Scenario {
  const prices = cachePrice(harness, auth, model);
  if (!prices) throw new Error(`no cache price for ${harness} ${auth}`);
  const ttl = cacheTtlMs(harness, auth);
  const life = cacheLifeMs ?? (Number.isFinite(ttl) ? ttl : Number.POSITIVE_INFINITY);
  return {
    label,
    prices,
    policies: [
      { name: "a fixed 55m", coldMs: CACHE_TTL_FALLBACK_MS, cacheLifeMs: life },
      { name: "b ttl", coldMs: ttl, cacheLifeMs: life },
      { name: "c rule", coldMs: ttl, cacheLifeMs: life, rule: { W: 10_000 } },
    ],
  };
}

function main(argv: string[]) {
  const file = argv[0];
  if (!file) throw new Error("usage: cache-replay.ts <events.jsonl> [--persona name]");
  const only = argv.includes("--persona") ? argv[argv.indexOf("--persona") + 1] : undefined;
  const events = readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as ReplayEvent)
    .filter((e) => !only || (e.persona ?? "default") === only);
  const turns = trace(events);
  const model = turns.find((t) => t.model)?.model ?? "";
  const scenarios = [
    scenario(`codex plan (${model}), cache kept with the thread`, "codex", "subscription", model, Number.POSITIVE_INFINITY),
    scenario(`codex plan (${model}), provider cache 30 min`, "codex", "subscription", model, 30 * 60_000),
    scenario("claude-code subscription (opus)", "claude-code", "subscription", "opus"),
    scenario("claude-code API key (opus)", "claude-code", "apiKey", "opus"),
  ];
  const k = (n: number) => `${(n / 1000).toFixed(0)}K`;
  console.log(
    `turns ${turns.length}; real fresh starts ${turns.filter((t) => t.fresh).length} (forced ${turns.filter((t) => t.forced).length}, seed read from the cache ${turns.filter((t) => t.seedCached).length}); real cache misses on resume ${turns.filter((t) => t.missed).length}`,
  );
  const rs = turns.filter((t) => t.rebuild).map((t) => t.rebuild!);
  if (rs.length) console.log(`rebuild R: median ${k([...rs].sort((a, b) => a - b)[rs.length >> 1]!)}, range ${k(Math.min(...rs))}–${k(Math.max(...rs))}`);
  const g = turns.filter((t) => !t.fresh && t.calls === 1).map((t) => t.growth);
  if (g.length) console.log(`growth per single-call turn: median ${k([...g].sort((a, b) => a - b)[g.length >> 1]!)}`);
  console.log(`resumed after idle > 5 min (gap min: warm?): ${warmAfterIdle(turns).map((x) => `${x.gapMin}:${x.warm ? "warm" : "miss"}`).join(" ")}`);
  for (const sc of scenarios) {
    console.log(`\n## ${sc.label}: write ${sc.prices.write}, read ${sc.prices.read}`);
    const results = sc.policies.map((p) => ({ p, r: replay(turns, sc.prices, p) }));
    const days = [...new Set(results.flatMap((x) => Object.keys(x.r.days)))].sort();
    console.log(["day", ...results.map((x) => x.p.name)].join("\t"));
    for (const d of days) console.log([d, ...results.map((x) => k(x.r.days[d] ?? 0))].join("\t"));
    console.log(["total", ...results.map((x) => k(x.r.total))].join("\t"));
    console.log(["vs a", ...results.map((x) => `${(((x.r.total - results[0]!.r.total) / results[0]!.r.total) * 100).toFixed(1)}%`)].join("\t"));
    console.log(["fresh/miss/recut", ...results.map((x) => `${x.r.fresh}/${x.r.misses}/${x.r.recuts}`)].join("\t"));
  }
}

if (import.meta.main) main(process.argv.slice(2));
