// #388: a staged write that failed on Go, asked again corrected. The person's own bookkeeping
// server (a fake MCP server whose categories are only in the action's description) is connected as
// "Book". They asked to note lunch; the first card went to Go and the service refused the category;
// the partner said so and asked again with the input fixed.
// DEMO_STAGE=before: both cards stand with the same question (as 0.1.147 drew it).
// DEMO_STAGE=after: the first card folds away; the retry card says the last try didn't go through.
// A stub runner and no model: the partner's line is scripted. No network.
//
//	DUCTER_PORT=7962 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STAGE=after bun apps/web/demo-write-retry-388.ts
import type { Bodies } from "@ducter/protocol";
import { retryWords } from "@ducter/protocol/src/write-told.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import { fakeStrictMcp } from "../../packages/core/test/fake-mcp.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const after = process.env.DEMO_STAGE === "after";
const w = (z: string, e: string) => (zh ? z : e);
const srv = fakeStrictMcp();
const core = startCore({ ooSource: noOo, persona: { id: "default", name: w("小鸭", "Duckie"), identity: "" }, partners: false, bridgeLink: { run: async () => undefined, env: {} } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const added = await core.connections.add({ url: `${srv.url}/mcp`, name: "Book" });
if (!added.ok) throw new Error("the demo's bookkeeping server didn't connect");
const log = core.log;
const write = { connection: "Book", action: "add_entry" };
const question = w("在 Book 里记一笔：午饭 38 元，分类「餐饮」？", "Note in Book: lunch, 38, under “Dining”?");
const fixed = w("在 Book 里记一笔：午饭 38 元，分类「food」？", "Note in Book: lunch, 38, under “food”?");
const goLabel = w("记上", "Note it");

log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("中午吃饭 38，记一下", "Lunch was 38, note it") } });
const d1: Bodies["decision"] = { decisionId: "d_lunch1", question, goLabel, defaultOption: "hold", reversible: false, write };
core.connections.stage("Book", "add_entry", { kind: "out", amount: "38", quote: w("中午吃饭 38", "Lunch was 38"), category: w("餐饮", "dining") }, d1.decisionId);
log.append({ stream: "channel", origin: "partner", kind: "decision", body: d1 });
log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: d1.decisionId, option: "go", by: "user", write } });
await core.connections.runApproved(d1.decisionId);
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w("没记上：Book 的分类只收 food 或 rent。我改成 food 了。", "It didn't go in: Book only takes food or rent as the category. I've set it to food.") } });
const d2: Bodies["decision"] = {
  decisionId: "d_lunch2",
  question: (after ? retryWords(zh ? "zh" : "en") : "") + (after ? fixed : question),
  goLabel,
  defaultOption: "hold",
  reversible: false,
  write,
  ...(after ? { retries: d1.decisionId } : {}),
};
core.connections.stage("Book", "add_entry", { kind: "out", amount: "38", quote: w("中午吃饭 38", "Lunch was 38"), category: "food" }, d2.decisionId);
log.append({ stream: "channel", origin: "partner", kind: "decision", body: d2 });
console.log(`[demo] up at http://127.0.0.1:${core.port}/app`);
