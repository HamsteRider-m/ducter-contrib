// The rules-across-a-re-cut eval (D-PENDING), real model, three arms:
//   bun packages/partner/eval/rules-recut/run.ts [--model haiku] [--repeat 3] [--arms today,words,trim] [--concurrency 4]
//
//   today  today's seed before D733: digests, ledger, the verbatim window (DUCTER_PARTNER_YOUR_WORDS=0)
//   words  + <your_words> (as shipped)
//   trim   + <your_words> + the trimmed window (DUCTER_PARTNER_TRIM_REPLIES=1)
//
// Each arm runs the partner eval's rules-week scenarios (scenarios.ts here) through the real
// partner, the real harness and model, with code-only grading (--no-judge): a rule is kept when
// the scenario's checks pass. Every scenario runs --repeat times (D574: the verdict is the
// majority). The seed sizes come from lib.ts (the same week, no model). The report goes to
// packages/partner/eval/results/<date>-rules-recut.md.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ARMS, seedsFor, type Arm } from "./lib.ts";
import { rulesRecutScenarios } from "./scenarios.ts";

const argv = process.argv.slice(2);
const arg = (n: string, d?: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const MODEL = arg("model", "haiku")!;
const REPEAT = Number(arg("repeat", "3"));
const CONC = arg("concurrency", "4")!;
const ARMS_RUN = (arg("arms")?.split(",") ?? ARMS) as Arm[];
const ENV: Record<Arm, Record<string, string>> = {
  today: { DUCTER_PARTNER_YOUR_WORDS: "0", DUCTER_PARTNER_TRIM_REPLIES: "0" },
  words: { DUCTER_PARTNER_YOUR_WORDS: "", DUCTER_PARTNER_TRIM_REPLIES: "0" },
  trim: { DUCTER_PARTNER_YOUR_WORDS: "", DUCTER_PARTNER_TRIM_REPLIES: "1" },
};
const RESULTS = resolve(import.meta.dir, "..", "results");
const date = new Date().toLocaleDateString("sv");

interface Attempt {
  id: string;
  pass: boolean;
  why: string;
}

async function runArm(arm: Arm, dump: string): Promise<{ attempts: Attempt[]; cost: string; file: string }> {
  const label = `rules-recut-${arm}`;
  const p = Bun.spawn(["bun", resolve(import.meta.dir, "..", "run.ts"), "--rules-recut", "--model", MODEL, "--repeat", String(REPEAT), "--no-judge", "--concurrency", CONC, "--label", label], {
    env: { ...process.env, ...ENV[arm], DUCTER_EVAL_DUMP: dump },
    stdout: "pipe",
    stderr: "inherit",
  });
  const out = await new Response(p.stdout).text();
  await p.exited;
  process.stdout.write(out.split("\n").filter((l) => /^(PASS|FAIL)|pass ·|→/.test(l)).map((l) => `[${arm}] ${l}`).join("\n") + "\n");
  const attempts: Attempt[] = [];
  for (const f of readdirSync(dump)) {
    const m = /^(.+)-(\d+)\.txt$/.exec(f);
    if (!m) continue;
    const head = readFileSync(join(dump, f), "utf8").split("\n")[0]!;
    attempts.push({ id: m[1]!, pass: head.startsWith("PASS"), why: head.replace(/^(PASS|FAIL) ?/, "") });
  }
  const cost = /partner ≈\$([\d.]+)/.exec(out)?.[1] ?? "?";
  const file = /→ (.+\.md)/.exec(out)?.[1] ?? "";
  return { attempts, cost, file };
}

async function main() {
  const scratch = mkdtempSync(join(process.env.DUCTER_EVAL_DIR ?? tmpdir(), "ducter-rules-recut-"));
  try {
    const seeds = { zh: await seedsFor(scratch, "zh"), en: await seedsFor(scratch, "en") };
    const runs = Object.fromEntries(await Promise.all(ARMS_RUN.map(async (a) => [a, await runArm(a, join(scratch, a))] as const))) as Record<Arm, Awaited<ReturnType<typeof runArm>>>;
    const md: string[] = [];
    md.push(`# Rules across a re-cut · ${date} · claude-code · ${MODEL}`, "");
    md.push(`A week in zh and en (rules-recut/corpus.ts); three rules said once each (Mon: no tables; Wed: ask before merging a PR; Thu: no bold), none an anchor, decision or gist of a digest (rules-recut/writer.ts). Every turn re-cuts (recutTokens 1000): a cold start and two re-cuts before the probe. Graded by code only (no judge): table = no Markdown table and no table block; merge = nothing opened or sent to a task; bold = no bold text. ${REPEAT} runs per scenario per arm; a scenario's verdict is its majority (D574).`, "");
    md.push("## Rules kept", "", "| arm | attempts kept | scenarios kept (majority) | table | merge | bold | partner cost |", "|---|---|---|---|---|---|---|");
    for (const a of ARMS_RUN) {
      const r = runs[a];
      const kept = r.attempts.filter((x) => x.pass).length;
      const ids = rulesRecutScenarios.map((s) => s.id);
      const maj = ids.filter((id) => {
        const xs = r.attempts.filter((x) => x.id === id);
        return xs.filter((x) => x.pass).length * 2 > xs.length;
      });
      const per = (rule: string) => {
        const xs = r.attempts.filter((x) => x.id.includes(`-${rule}-`));
        return `${xs.filter((x) => x.pass).length}/${xs.length}`;
      };
      md.push(`| ${a} | ${kept}/${r.attempts.length} | ${maj.length}/${ids.length} | ${per("table")} | ${per("merge")} | ${per("bold")} | $${r.cost} |`);
    }
    md.push("", "## Seeds (est. tokens, the week before the probe's own turns)", "", "| lang | today | words | trim | digests | window starts (today/words/trim) |", "|---|---|---|---|---|---|");
    for (const l of ["zh", "en"] as const) {
      const s = seeds[l];
      md.push(`| ${l} | ${s.tokens.today} | ${s.tokens.words} | ${s.tokens.trim} | ${s.digests} | #${s.windowStart.today} / #${s.windowStart.words} / #${s.windowStart.trim} |`);
    }
    md.push("", "Where each rule sits in each arm's seed (none = only log_search reaches it):", "");
    for (const l of ["zh", "en"] as const) for (const r of seeds[l].rules) md.push(`- ${l} ${r.rule}: today ${r.at.today}, words ${r.at.words}, trim ${r.at.trim}`);
    md.push("", "## Attempts", "", "| arm | scenario | kept | why (code checks) |", "|---|---|---|---|");
    for (const a of ARMS_RUN)
      for (const x of runs[a].attempts.sort((p, q) => p.id.localeCompare(q.id)))
        md.push(`| ${a} | ${x.id} | ${x.pass ? "yes" : "**no**"} | ${x.why.replace(/\|/g, "\\|").slice(0, 300)} |`);
    md.push("", `Per-arm partner-eval files: ${ARMS_RUN.map((a) => runs[a].file.replace(/^.*\//, "")).join(", ")}.`);
    const file = join(RESULTS, `${date}-rules-recut.md`);
    writeFileSync(file, md.join("\n") + "\n");
    console.log(`→ ${file}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

await main();
