// D704 (#294, HamsteRider-m): a demo core for shooting 点选 / Point in the
// web and phone client: the spend app opened, already filled, the stand-in
// partner applying a change the pins asked for. For screenshots of the sheet's
// states (at rest, point mode with pins and notes, the composer with chips).
//   DUCTER_PORT=7988 DUCTER_DATA_DIR=/tmp/x DUCTER_SHOT=<out dir> DEMO_LANG=zh bun apps/web/demo-apps-point294.ts
// Prints APP_ID=<id> when the app is ready; the driver visits #app=<id>.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, LogEvent } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan" }], kind: async () => "laptop" },
});
core.setRunner(stubRunner(core));
const persona = core.persona.id;
const file = readFileSync(join(import.meta.dir, "demo-apps-spend.html"), "utf8");
const w = zh
  ? { name: "这个月的花销", changed: "按你点选的改好了：合计放大了，按钮也换了颜色。", note: "合计放大，按钮蓝色" }
  : { name: "Spending this month", changed: "Changed as you pointed: the total is bigger, and the button got its color.", note: "bigger total, blue button" };
const made = core.apps.make(persona, {
  name: w.name,
  html: file,
  note: "这个月记的花销",
  icon: "coins",
  data: {
    costs: [
      { amount: 48, cat: "eat", what: "午饭", at: "2026-11-19T12:10:00+08:00" },
      { amount: 320, cat: "go", what: "打车去机场", at: "2026-11-20T06:40:00+08:00" },
      { amount: 118, cat: "home", what: "超市", at: "2026-11-20T19:30:00+08:00" },
      { amount: 1212, cat: "home", what: "酒店", at: "2026-11-20T22:00:00+08:00" },
      { amount: 36, cat: "fun", what: "咖啡", at: "2026-11-21T09:20:00+08:00" },
    ],
  },
});
if (!made.ok) throw new Error(made.error);
// Pins the person drops in the driver are sent; the stand-in partner lands a
// change the anchors make reachable (the walk's own budget line), as a model
// would land a find on the pointed piece.
core.setPartner({
  onTrigger(e: LogEvent) {
    if (e.kind !== "user_msg") return;
    const b = e.body as Bodies["user_msg"];
    if (!b.app || b.app.ask || !b.points?.length) return;
    const app = b.app.id;
    setTimeout(() => {
      const r = core.apps.change(app, { edits: [{ find: "const BUDGET_ON = false;", replace: "const BUDGET_ON = true;" }], note: w.note });
      if (!r.ok) return;
      core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: w.changed, replyTo: e.seq, app: { id: r.app.id, name: r.app.name, version: r.app.version, change: "changed" } } });
    }, 1400);
  },
});
writeFileSync(join(process.env.DUCTER_SHOT ?? (() => { throw new Error("DUCTER_SHOT must name an existing dir"); })(), "app-id.txt"), made.app.id);
console.log(`APP_ID=${made.app.id}`);
console.log(`demo-apps-point294 ready on :${process.env.DUCTER_PORT ?? "?"} (${zh ? "zh" : "en"})`);