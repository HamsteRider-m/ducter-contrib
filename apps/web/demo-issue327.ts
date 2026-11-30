// Issue #327 (HamsteRider-m): the phone's conversation feed panned sideways when one thing in it was
// wider than the column. A conversation holding each thing that used to be: a long choice chip, a
// long Go label on a question, a long URL and path, a code block, a wide table, an @ reference with
// a long name, a reply's imprint and a subject card with a long title. No model, no network.
//   DUCTER_PORT=7327 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-issue327.ts
// then open http://127.0.0.1:7327/app
import { parseRich } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: zh ? "小鸭" : "Duckie", identity: "" }, bridgeLink: { run: async () => undefined, env: {} } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const fence = (o: object) => "```ducter-ui\n" + JSON.stringify(o) + "\n```";
const user = (text: string, extra: object = {}) => log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text, ...extra } } as never);
const says = (words: string, replyTo?: number) => {
  const r = parseRich(words, zh ? "zh" : "en");
  return log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: r.text, ...(r.ui.length ? { ui: r.ui } : {}), ...(replyTo !== undefined ? { replyTo } : {}) } } as never);
};

const URL = "https://github.com/example/hawdb/actions/runs/12093847561/job/33724519087?pr=578#step:7:1432";
const PATH = "/Users/ada/projects/hawdb/storage/compaction/leveled_compaction_picker_with_overlap_test.go";
const label = w("PR #578 下载按钮修复，CI 缓存清理", "PR #578 download button fix and the CI cache cleanup");
const u1 = user(w(`@${label} 失败的那一步在这：${URL}`, `@${label} the failing step is here: ${URL}`), { refs: [{ kind: "pr", id: "https://github.com/example/site/pull/578", label }] });
says(
  `${w(`挂在 ${PATH} 这个测试上，是缓存的旧依赖：`, `It fails in ${PATH}, on a stale cached dependency:`)}\n\n\`\`\`\nerror: lockfile had changes, but lockfile is frozen; run \`bun install --no-frozen-lockfile\` in /Users/ada/projects/hawdb\n\`\`\`\n\n${fence({
    type: "table",
    title: w("三次运行", "Three runs"),
    columns: [w("运行", "Run"), w("分支", "Branch"), w("耗时", "Took"), w("结果", "Result"), w("出错的步骤", "Failing step")],
    rows: [
      ["#4412", "fix/download-button", "6m 12s", w("失败", "failed"), "bun install --frozen-lockfile"],
      ["#4413", "fix/download-button", "6m 40s", w("失败", "failed"), "bun install --frozen-lockfile"],
      ["#4414", "main", "5m 58s", w("通过", "passed"), "—"],
    ],
  })}\n\n${fence({ type: "choices", options: [w("清掉 CI 缓存，用新的 lockfile 再跑一遍整个流水线", "Clear the cache, then rerun the pipeline"), w("先不管", "Leave it for now")] })}`,
  u1.seq,
);
const q = user(w("先清缓存吧", "Clear the cache first"), { reply: { seq: u1.seq + 1, from: "partner", kind: "message", quote: w(`挂在 ${PATH} 这个测试上`, `It fails in ${PATH}`), ts: new Date().toISOString() } });
log.append({
  stream: "channel",
  origin: "system",
  kind: "decision",
  body: {
    decisionId: "d_cache",
    question: w("清掉 example/hawdb 的 CI 缓存，再跑一遍？", "Clear example/hawdb's CI cache and run it again?"),
    goLabel: w("清掉缓存并重新运行整个 CI 流水线", "Clear the cache and rerun the whole CI pipeline"),
    defaultOption: "hold",
    reversible: true,
    // An agent's own ask (D170): its Go is its option as it named it, whole.
    asker: { messageId: "m_cache", agent: "terminal-claude", mine: true, where: "~/dev/hawdb", other: w("只重跑失败的那一步", "Rerun only the failed step") },
  },
} as never);
log.append({
  stream: "channel",
  origin: "system",
  kind: "subject_card",
  body: {
    card: {
      key: "pr:example/site#578",
      msgSeq: q.seq,
      title: w("官网下载页的下载按钮和 CI 缓存里过期的 lockfile_with_a_very_long_name", "The download button on our site and the stale lockfile_in_ci_cache_with_a_long_name"),
      state: "working",
      line: URL,
      taskId: "t_fix",
      at: new Date().toISOString(),
    },
  },
} as never);
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
