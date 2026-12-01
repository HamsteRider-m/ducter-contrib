// D-PENDING (#353): 不用问我的 / Without asking for connection writes. The person's own to-do server (a
// fake MCP server that declares its tools' reach) is connected as "Tasks". They said adding to-dos may
// go without asking; ticking one off was kept by a tap (the service names its Undo: reopen); sharing a
// list is set to Never. In the conversation: one sentence, two to-dos added with no card, and the one
// line that tells them; then a new action's card offers Always do this. Done for you shows Undo where
// one exists and says plainly where none does. A stub runner and no model: the partner's words are
// scripted as the eval's pass looks.
//   DUCTER_PORT=7995 DEMO_LANG=zh bun apps/web/demo-write-goes.ts
// then open http://127.0.0.1:7995/app (the conversation) and /app#settings=partner.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { toldLine } from "@ducter/protocol/src/write-told.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import { fakeOwnMcp } from "../../packages/core/test/fake-mcp.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const scratch = mkdtempSync(join(tmpdir(), "ducter-demo-writegoes-"));
const dataDir = process.env.DUCTER_DATA_DIR ?? join(scratch, "data");
const srv = fakeOwnMcp({ zh });
const core = startCore({ ooSource: noOo, dataDir, persona: { id: "default", name: zh ? "小鸭" : "Duckie", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1" });
core.setRunner(stubRunner(core) as never);
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const added = await core.connections.add({ url: `${srv.url}/mcp`, name: "Tasks" });
if (!added.ok) throw new Error("the demo's to-do server didn't connect");
const id = added.id;
const at = () => new Date().toISOString();
const said = zh ? "往清单里加待办不用问我" : "adding to-dos to my list, don't ask me";
const fa = (await core.connections.facts!(id, "add_task"))!;
const fc = (await core.connections.facts!(id, "complete_task"))!;
const add = core.standing.hear("demo:add", { kind: "grant", action: "connection_write", quote: said, conn: { connectionId: id, connection: "Tasks", action: "add_task", title: fa.title, kind: fa.kind } }, at())!.kept!;
const done = core.standing.tapWrite({ connectionId: id, connection: "Tasks", action: "complete_task", inverse: { action: "reopen_task", by: "service" }, title: fc.title, kind: fc.kind }, at(), zh ? "以后这类直接做" : "Always do this")!;
// Never, said by the service's own name (share_task) and, where it names none, by what it does (send_message).
await core.connections.facts!(id, "share_task");
core.connections.setNever!(id, "share_task", true);
core.connections.setNever!(id, "send_message", true);

const log = core.log;
const say = (origin: "user" | "partner", text: string, more: Record<string, unknown> = {}) => log.append({ stream: "channel", origin, kind: origin === "user" ? "user_msg" : "ai_msg", body: { text, ...more } } as never);
const u = say("user", zh ? "清单里加上买牛奶和交电费，再把「取快递」勾掉" : "Add milk and the electricity bill to my list, and tick off “pick up the parcel”");
const items = zh ? ["加上「买牛奶」", "加上「交电费」"] : ["Add “milk”", "Add “electricity bill”"];
for (const [i, what] of items.entries()) await core.connections.runCovered!(id, "add_task", { title: what }, undefined, { standing: add.id, said: add.text, what });
const tick = zh ? "勾掉「取快递」" : "Tick off “pick up the parcel”";
await core.connections.runCovered!(id, "complete_task", { id: "t1" }, undefined, { standing: done.id, said: done.text, tapped: true, what: tick });
core.standing.firstUse(add.id);
say("partner", toldLine(zh ? "zh" : "en", { done: [...items, tick], first: true })!, { replyTo: u.seq });

// A new action on the same connection: its card offers Always do this (code set it: own data, not destructive).
say("user", zh ? "把「买牛奶」那条标成重要" : "Mark the milk one as important");
const d: Bodies["decision"] = {
  decisionId: "d_tag",
  question: zh ? "在 Tasks 里把「买牛奶」标成重要？" : "Mark “milk” as important in Tasks?",
  goLabel: zh ? "标成重要" : "Mark important",
  defaultOption: "hold",
  reversible: false,
  write: { connection: id, action: "reopen_task" },
  always: { action: "connection_write", where: [`${id} reopen_task`], conn: { connectionId: id, connection: "Tasks", action: "reopen_task" } },
};
core.connections.stage(id, "reopen_task", { id: "t9" }, d.decisionId);
log.append({ stream: "channel", origin: "partner", kind: "decision", body: d } as never);
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir}; scratch: ${scratch})`);
