// #407: four partners; 小家 posted a report that needs nothing after the person last read its
// conversation, 小新 asked a question nobody read, 多比 and the default are read. The list shows the
// quiet dot on 小家 and 小新 only (never on the conversation in view), and no count moves for it.
//   DUCTER_PORT=7947 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-407.ts
import { startCore, stubRunner, realClock } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: "Ducter", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1", clock: realClock, partners: true });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;

type Line = ["you" | "me", string];
function talk(stream: string, lines: Line[], readAll: boolean) {
  let last = 0;
  for (const [who, text] of lines) last = log.append({ stream, origin: who === "you" ? "user" : "partner", kind: who === "you" ? "user_msg" : "ai_msg", body: { text } }).seq;
  if (readAll) log.append({ stream, origin: "user", kind: "read_receipt", body: { upToSeq: last } });
}

core.partners.set("default", { about: w("工作、代码和发布", "work, code and releases") });
talk(
  "channel",
  [
    ["you", w("hel 上那个 PR 的 CI 怎么样了", "How's CI on the PR on hel?")],
    ["me", w("全过了，0 fail。截图在 gallery 里，没有要你做的。", "All green, 0 fail. The shots are in the gallery; nothing needs you.")],
    ["you", w("明早的站会挪到十点吧", "Move tomorrow's stand-up to 10")],
    ["me", w("改好了，日历里是十点。", "Done, it's at 10 in the calendar.")],
  ],
  true,
);
const ids: Record<string, string> = {};
for (const [key, name, look, about] of [
  ["home", w("小家", "Home"), "sage", w("家里的事、看病、孩子", "home, the doctor, the kids")],
  ["read", w("多比", "Dobby"), "sky", w("读书、跑步和周末的安排", "reading, running and weekend plans")],
  ["money", w("小新管账单报销和保险的事", "Bills and insurance desk"), "plum", w("账单、报销和保险", "bills, expenses and insurance")],
] as const) {
  const p = core.partners.add({ name, look, about });
  if (p.ok) ids[key] = p.partner.id;
}
const home = `channel:${ids.home}`;
talk(
  home,
  [
    ["you", w("每周日晚上帮我看一眼家务和药", "Every Sunday evening, look over the chores and the prescriptions")],
    ["me", w("好，每周日晚上 8 点看一次。", "Will do, every Sunday at 8 pm.")],
  ],
  true,
);
// The scheduled run's report, after the person last read: nothing for them to do, but new.
log.append({ stream: home, origin: "schedule", kind: "ai_msg", body: { text: w("这周的家务和药都看过了，没有要你处理的。", "This week's chores and prescriptions are checked; nothing needs you.") } });
talk(
  `channel:${ids.read}`,
  [
    ["you", w("这周跑了多少公里？", "How far did I run this week?")],
    ["me", w("23.6 公里，四次，最长一次 8.2 公里。", "23.6 km over four runs; the longest 8.2 km.")],
  ],
  true,
);
const money = `channel:${ids.money}`;
talk(money, [["you", w("这个月的报销帮我整理一下", "Sort out this month's expenses")], ["me", w("找到 7 张发票，合计 2,318 元。", "I found 7 receipts, 2,318 in all.")]], true);
log.append({ stream: money, origin: "partner", kind: "decision", body: { decisionId: "d_money", question: w("让司机重开那张打车发票吗？", "Ask for the taxi receipt to be reissued?"), goLabel: w("好", "Yes"), defaultOption: "hold", reversible: true } });

console.log(`[demo] Ducter demo is up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir})`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});
