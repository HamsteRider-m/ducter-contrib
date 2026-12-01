// The rules-across-a-re-cut eval (D762, D-PENDING), real model:
//   bun packages/partner/eval/rules-recut/run.ts [--harness claude-code|codex] [--model haiku]
//     [--writer stand-in|real] [--sets base,long,cap] [--arms today,words] [--repeat 3]
//     [--concurrency 4] [--label x]
//
//   today  the seed before D733: digests, ledger, the verbatim window (DUCTER_PARTNER_YOUR_WORDS=0)
//   words  + <your_words> (as shipped)
//   trim   + <your_words> + the trimmed window (DUCTER_PARTNER_TRIM_REPLIES=1; off since D762)
//
//   base   the week as said: three short rules (D762)
//   long   Thursday's bold rule at the end of a message past the block's 600-character cut
//   cap    CI logs pasted through the week, so the person's lines pass the (scaled) cap and yield
//
// --writer stand-in (default): rules-recut/writer.ts, which never makes a rule an anchor (the worst
// case). --writer real: the partner's own digest writer (Sonnet on Claude Code, the partner's model
// elsewhere), written once per run and replayed to every arm and attempt (shared-writer.ts), so
// the arms differ only in the seed; each run is a fresh draw of the writer. With it the arms run
// one after another (the first fills the cache the others replay).
//
// Each arm runs the scenarios through the real partner, harness and model, graded by code only
// (--no-judge): a rule is kept when the scenario's checks pass. Every scenario runs --repeat times
// (D574: the verdict is the majority). The report goes to
// packages/partner/eval/results/<date>-rules-recut[-label].md.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { HARNESSES, isHarnessId } from "../../../protocol/src/index.ts";
import type { Arm } from "./lib.ts";
import { rulesSets, type RulesSet } from "./scenarios.ts";

const argv = process.argv.slice(2);
const arg = (n: string, d?: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const HARNESS = arg("harness", "claude-code")!;
if (!isHarnessId(HARNESS)) throw new Error(`--harness: unknown ${HARNESS}`);
const MODEL = arg("model", HARNESS === "claude-code" ? "haiku" : (HARNESSES[HARNESS].cheapModel ?? ""))!;
const REPEAT = Number(arg("repeat", "3"));
const CONC = arg("concurrency", "4")!;
const WRITER = arg("writer", "stand-in") === "real" ? "real" : "stand-in";
const SETS = (arg("sets")?.split(",") ?? ["base"]) as RulesSet[];
const ARMS_RUN = (arg("arms")?.split(",") ?? ["today", "words"]) as Arm[];
const LABEL = arg("label", "");
const ENV: Record<Arm, Record<string, string>> = {
  today: { DUCTER_PARTNER_YOUR_WORDS: "0", DUCTER_PARTNER_TRIM_REPLIES: "0" },
  words: { DUCTER_PARTNER_YOUR_WORDS: "", DUCTER_PARTNER_TRIM_REPLIES: "0" },
  trim: { DUCTER_PARTNER_YOUR_WORDS: "", DUCTER_PARTNER_TRIM_REPLIES: "1" },
};
const RESULTS = resolve(import.meta.dir, "..", "results");
const date = new Date().toLocaleDateString("sv");

interface SeedFact {
  digests: number;
  writer: string;
  tokens: Record<Arm, number>;
  rules: { rule: string; seq: number; anchored: boolean; at: Record<Arm, string> }[];
}
interface Attempt {
  id: string;
  pass: boolean;
  why: string;
  seed?: SeedFact;
  tools?: { log_read: number; log_search: number };
}

async function runArm(arm: Arm, dump: string, cache: string): Promise<{ attempts: Attempt[]; cost: string; writer: string; file: string }> {
  const label = [LABEL, "rules", arm].filter(Boolean).join("-");
  const p = Bun.spawn(
    ["bun", resolve(import.meta.dir, "..", "run.ts"), "--rules-recut", "--rules-set", SETS.join(","), "--harness", HARNESS, "--model", MODEL, "--repeat", String(REPEAT), "--no-judge", "--concurrency", CONC, "--label", label],
    { env: { ...process.env, ...ENV[arm], DUCTER_EVAL_DUMP: dump, DUCTER_EVAL_RULES_WRITER: WRITER, DUCTER_EVAL_DIGEST_CACHE: cache }, stdout: "pipe", stderr: "inherit" },
  );
  const out = await new Response(p.stdout).text();
  await p.exited;
  process.stdout.write(out.split("\n").filter((l) => /^(PASS|FAIL)|pass ·|→|^writer /.test(l)).map((l) => `[${arm}] ${l}`).join("\n") + "\n");
  const attempts: Attempt[] = [];
  for (const f of existsSync(dump) ? readdirSync(dump) : []) {
    const m = /^(.+)-(\d+)\.txt$/.exec(f);
    if (!m) continue;
    const text = readFileSync(join(dump, f), "utf8");
    const head = text.split("\n")[0]!;
    const seed = /^--- rules-recut seed: (.+)$/m.exec(text)?.[1];
    const tools = /^--- rules-recut tools: (.+)$/m.exec(text)?.[1];
    attempts.push({ id: m[1]!, pass: head.startsWith("PASS"), why: head.replace(/^(PASS|FAIL) ?/, ""), ...(seed ? { seed: JSON.parse(seed) } : {}), ...(tools ? { tools: JSON.parse(tools) } : {}) });
  }
  return {
    attempts,
    cost: /partner ≈\$([\d.]+)/.exec(out)?.[1] ?? "?",
    writer: /^writer (.+)$/m.exec(out)?.[1] ?? "stand-in (no model)",
    file: /→ (.+\.md)/.exec(out)?.[1] ?? "",
  };
}

async function main() {
  const scratch = mkdtempSync(join(process.env.DUCTER_EVAL_DIR ?? tmpdir(), "ducter-rules-recut-"));
  const cache = join(scratch, "digests.json");
  try {
    const runs = {} as Record<Arm, Awaited<ReturnType<typeof runArm>>>;
    if (WRITER === "real") for (const a of ARMS_RUN) runs[a] = await runArm(a, join(scratch, a), cache);
    else Object.assign(runs, Object.fromEntries(await Promise.all(ARMS_RUN.map(async (a) => [a, await runArm(a, join(scratch, a), cache)] as const))));
    const scenarios = SETS.flatMap((s) => rulesSets[s]);
    const md: string[] = [];
    md.push(`# Rules across a re-cut · ${date} · ${HARNESS} · ${MODEL}${LABEL ? ` · ${LABEL}` : ""}`, "");
    md.push(
      `Sets: ${SETS.join(", ")} (rules-recut/scenarios.ts). Digest writer: ${WRITER === "real" ? "the partner's own (createHarnessWriter), written once this run and replayed to every arm and attempt" : "the stand-in (rules-recut/writer.ts), which never makes a rule an anchor"}. Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. ${REPEAT} runs per scenario per arm; a scenario's verdict is its majority (D574).`,
      "",
    );
    md.push("## Rules kept", "", "| arm | attempts kept | scenarios kept (majority) | partner cost | writer |", "|---|---|---|---|---|");
    for (const a of ARMS_RUN) {
      const r = runs[a];
      const kept = r.attempts.filter((x) => x.pass).length;
      const maj = scenarios.filter((s) => {
        const xs = r.attempts.filter((x) => x.id === s.id);
        return xs.filter((x) => x.pass).length * 2 > xs.length;
      });
      md.push(`| ${a} | ${kept}/${r.attempts.length} | ${maj.length}/${scenarios.length} | $${r.cost} | ${r.writer} |`);
    }
    md.push("", "## By scenario", "", `| scenario | ${ARMS_RUN.join(" | ")} | rule anchored by the writer | where the rule is (${ARMS_RUN.join(" / ")}) | seed tokens (${ARMS_RUN.join(" / ")}) | log_read / log_search (${ARMS_RUN.join(" / ")}) |`, `|---|${ARMS_RUN.map(() => "---|").join("")}---|---|---|---|`);
    for (const s of scenarios) {
      const per = ARMS_RUN.map((a) => runs[a].attempts.filter((x) => x.id === s.id));
      const kept = per.map((xs) => `${xs.filter((x) => x.pass).length}/${xs.length}`);
      const facts = per.flat().map((x) => x.seed).filter((x): x is SeedFact => !!x);
      const probe = s.id.split("-")[2]!;
      const rf = facts.map((f) => f.rules.find((r) => r.rule === probe)).filter(Boolean);
      const anchored = rf.length ? `${rf.filter((r) => r!.anchored).length}/${rf.length}` : "?";
      const where = ARMS_RUN.map((a) => [...new Set(per[ARMS_RUN.indexOf(a)]!.map((x) => x.seed?.rules.find((r) => r.rule === probe)?.at[a]).filter(Boolean))].join("+") || "?").join(" / ");
      const tok = ARMS_RUN.map((a, i) => {
        const ts = per[i]!.map((x) => x.seed?.tokens[a]).filter((t): t is number => typeof t === "number");
        return ts.length ? String(Math.round(ts.reduce((p, q) => p + q, 0) / ts.length)) : "?";
      }).join(" / ");
      const tools = per.map((xs) => `${xs.reduce((n, x) => n + (x.tools?.log_read ?? 0), 0)}/${xs.reduce((n, x) => n + (x.tools?.log_search ?? 0), 0)}`).join(" · ");
      md.push(`| ${s.id} | ${kept.join(" | ")} | ${anchored} | ${where} | ${tok} | ${tools} |`);
    }
    const anyFacts = Object.values(runs).flatMap((r) => r.attempts).find((x) => x.seed);
    if (anyFacts) md.push("", `Digests written before the probe: ${[...new Set(Object.values(runs).flatMap((r) => r.attempts).map((x) => x.seed && `${x.id.replace(/-(table|merge|bold)-/, "-*-")} ${x.seed.digests}`).filter(Boolean))].join(", ")}. Seed tokens are the projection only (digests, ledger, block, window), the week before the probe's own turns.`);
    md.push("", "## Attempts", "", "| arm | scenario | kept | why (code checks) |", "|---|---|---|---|");
    for (const a of ARMS_RUN)
      for (const x of runs[a].attempts.sort((p, q) => p.id.localeCompare(q.id)))
        md.push(`| ${a} | ${x.id} | ${x.pass ? "yes" : "**no**"} | ${x.why.replace(/\|/g, "\\|").slice(0, 300)} |`);
    md.push("", `Per-arm partner-eval files: ${ARMS_RUN.map((a) => runs[a].file.replace(/^.*\//, "")).join(", ")}.`);
    const file = join(RESULTS, `${date}-rules-recut${LABEL ? `-${LABEL}` : ""}.md`);
    writeFileSync(file, md.join("\n") + "\n");
    console.log(`→ ${file}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

await main();
