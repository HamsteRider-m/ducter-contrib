// D729 (research/255 A): the month budget is the person's setting, and at its cap a source
// drops to a real 只说急的 — the code's rules (stage1) still read the mail that can be urgent, from
// a reserved slice, at a small daily ceiling; the reserve's end is said once too; the month's one
// card offers the way up; and a month that silenced a source reads what it held back when it rolls.
import { afterEach, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { URGENT_ITEMS_A_DAY } from "../src/proactive/engine.ts";
import { ME, MORNING, type Fixture, type FakeMail } from "./fixtures/inbox.ts";
import { rig, type Rig } from "./proactive-rig.ts";
import { tempDir } from "./helpers.ts";

const rigs: Rig[] = [];
const cleans: (() => void)[] = [];
afterEach(() => {
  rigs.splice(0).forEach((r) => r.stop());
  cleans.splice(0).forEach((f) => f());
});
const make = (o: Parameters<typeof rig>[0]) => {
  const r = rig(o);
  rigs.push(r);
  return r;
};
const scratch = () => {
  const t = tempDir();
  cleans.push(t.cleanup);
  return t.dir;
};
/** A home whose state already says what the test needs (a spent month, a done look back). */
const seed = (dir: string, state: Record<string, unknown>) => writeFileSync(join(dir, "proactive.json"), JSON.stringify(state));
const state = (r: Rig) => JSON.parse(readFileSync(join(r.dir, "proactive.json"), "utf8")) as { month?: { tokens: Record<string, number>; told: string[] }; backfill?: Record<string, string>; budgetAsk?: { decisionId: string; next: number } };
const mailOf = (id: string, subject: string, at: number, extra: Partial<FakeMail> = {}): FakeMail => ({ id, from: "Someone <someone@example.org>", to: [ME], subject, snippet: "…", date: new Date(at).toISOString(), ...extra });
const factOf = (r: Rig, id: string) => r.p.ledger.all().find((f) => f.ref.id === id);

test("the month budget is the person's setting: 4M by default, read live", async () => {
  const r = make({ mode: "useful" });
  expect((await r.settings.view()).settings.proactiveBudget).toBe(4_000_000);
  await r.p.lookNow(3);
  expect(r.p.look("conn_oo")!.budgetPct).toBeLessThan(5); // a few hundred tokens against 4M
  r.settings.set({ proactiveBudget: 1_000 });
  expect(r.settings.get().proactiveBudget).toBe(1_000);
  expect(r.p.look("conn_oo")!.budgetPct).toBe(100);
});

test("at the cap, only the mail that can be urgent is still read; the rest waits, not lost", async () => {
  const start = MORNING;
  const fx: Fixture = { mail: [], events: [], github: [], chat: [], triage: {} };
  fx.mail.push(mailOf("m_outage", "Outage: API degraded in prod", start - 30 * 60_000, { from: "Status <status@example.com>", listUnsubscribe: true }));
  fx.mail.push(mailOf("m_lunch", "Lunch on Friday?", start - 20 * 60_000));
  fx.triage["m_outage"] = { person: false, needsAnswer: false, facts: [{ type: "service", what: "outage", name: "API", effect: "degraded", prod: true }] };
  fx.triage["m_lunch"] = { person: true, needsAnswer: true, facts: [{ type: "ask", what: "lunch on Friday" }] };
  const dir = scratch();
  // The month is already at its cap (19k of a 20k budget): the normal funnel is over, the reserve is not.
  seed(dir, { month: { key: "2026-11", tokens: { conn_oo: 19_000 }, told: [] }, backfill: { conn_oo: "done" }, lookBackRev: 3 });
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ proactive: "useful", proactiveBudget: 20_000 }));
  const r = make({ dir, mode: "useful", fx });
  await r.p.lookNow(3);
  expect(r.triage.seen).toContain("m_outage");
  expect(factOf(r, "m_outage")).toBeDefined();
  expect(r.triage.seen).not.toContain("m_lunch");
  expect(factOf(r, "m_lunch")).toBeUndefined();
  // The budget comes back (the person raises it, or the month rolls): the mail it held is read.
  r.settings.set({ proactiveBudget: 100_000_000 });
  await r.p.lookNow(3);
  expect(r.triage.seen).toContain("m_lunch");
  expect(factOf(r, "m_lunch")).toBeDefined();
});

test("the urgent lane spends at most its day's ceiling: the rest waits", async () => {
  const fx: Fixture = { mail: [], events: [], github: [], chat: [], triage: {} };
  for (let i = 0; i < URGENT_ITEMS_A_DAY + 5; i++) {
    const id = `m_n${i}`;
    fx.mail.push(mailOf(id, `Outage alert ${i}`, MORNING - (i + 1) * 60_000, { from: "Status <status@example.com>", listUnsubscribe: true }));
    fx.triage[id] = { person: false, needsAnswer: false, facts: [{ type: "service", what: "outage", name: `svc ${i}`, prod: true }] };
  }
  const dir = scratch();
  seed(dir, { month: { key: "2026-11", tokens: { conn_oo: 19_000 }, told: [] }, backfill: { conn_oo: "done" }, lookBackRev: 3 });
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ proactive: "useful", proactiveBudget: 20_000 }));
  const r = make({ dir, mode: "useful", fx });
  await r.p.lookNow(3);
  expect(r.triage.seen.filter((id) => id.startsWith("m_n")).length).toBe(URGENT_ITEMS_A_DAY);
});

test("the reserve's end is said once, plainly; the card's Go raises the setting", async () => {
  const fx: Fixture = { mail: [], events: [], github: [], chat: [], triage: {} };
  fx.mail.push(mailOf("m_outage", "Outage: API degraded in prod", MORNING - 30 * 60_000, { from: "Status <status@example.com>", listUnsubscribe: true }));
  fx.triage["m_outage"] = { person: false, needsAnswer: false, facts: [{ type: "service", what: "outage", name: "API", prod: true }] };
  const dir = scratch();
  seed(dir, { month: { key: "2026-11", tokens: { conn_oo: 19_900 }, told: [] }, backfill: { conn_oo: "done" }, lookBackRev: 3 });
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ proactive: "useful", proactiveBudget: 20_000 }));
  const r = make({ dir, mode: "useful", fx });
  await r.p.lookNow(3);
  // The cap line (offers stop) and the reserve's own line (nothing at all), each once.
  const said = r.log.read({ stream: "channel", kinds: ["ai_msg"] }).map((e) => (e.body as { text: string }).text);
  expect(said.filter((x) => x.includes("额度用完了")).length).toBe(1);
  expect(said.filter((x) => x.includes("连急事的额度")).length).toBe(1);
  // The one action: a card at the cap, its Go raises the month's budget.
  const card = r.log.read({ stream: "channel", kinds: ["decision"] }).map((e) => e.body as { decisionId: string; question: string; goLabel: string; defaultOption: string }).find((b) => b.question.includes("放宽到"));
  expect(card).toBeTruthy();
  expect(card!.defaultOption).toBe("hold");
  expect(card!.goLabel).toBe("放宽到 40K");
  r.decisions.decide(card!.decisionId, "go");
  await r.settle();
  expect(r.settings.get().proactiveBudget).toBe(40_000);
  expect(state(r).budgetAsk).toBeUndefined();
  // Nothing asks again this month: the second crossing is a line, never another card.
  r.p.ledger.add([{ ref: { connectionId: "conn_oo", service: "gmail", id: "m_more" }, label: "x", at: new Date().toISOString(), type: "service", what: "outage", name: "y", prod: true }]);
  await r.p.cross("asked");
  const cards = r.log.read({ stream: "channel", kinds: ["decision"] }).filter((e) => (e.body as { question: string }).question.includes("放宽到"));
  expect(cards).toHaveLength(1);
});

test("when the month rolls, a source the cap silenced reads what it held back (the D226 catch-up)", async () => {
  const old = MORNING - 40 * 86_400_000;
  const fx: Fixture = { mail: [], events: [], github: [], chat: [], triage: {} };
  // Far outside the look's own 3-day window; only the catch-up's 60-day look back can reach it.
  fx.mail.push(mailOf("m_old", "Your domain renews soon", old, { from: "Cloudflare <billing@cloudflare.example.com>" }));
  fx.triage["m_old"] = { person: false, needsAnswer: false, facts: [{ type: "renewal", name: "ducter.dev", due: "2026-12-16", amount: "$10.44" }] };
  // A fresh look touches the account, so the new month is noticed at all.
  fx.mail.push(mailOf("m_today", "Outage: API degraded", MORNING - 30 * 60_000, { from: "Status <status@example.com>", listUnsubscribe: true }));
  fx.triage["m_today"] = { person: false, needsAnswer: false, facts: [{ type: "service", what: "outage", name: "API", prod: true }] };
  const dir = scratch();
  seed(dir, { month: { key: "2026-10", tokens: { conn_oo: 9_000_000 }, told: ["conn_oo"] }, backfill: { conn_oo: "done" }, lookBackRev: 3 });
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ proactive: "useful" }));
  const r = make({ dir, mode: "useful", fx });
  await r.p.lookNow(3);
  await r.settle();
  expect(r.triage.seen).toContain("m_old");
  expect(factOf(r, "m_old")).toBeDefined();
  expect(state(r).month!.tokens.conn_oo ?? 0).toBeLessThan(9_000_000); // the new month's own account
});

test("the setting keeps 0 as 不限 and refuses junk; 不限 shows no percentage used", async () => {
  const r = make({ mode: "useful" });
  r.settings.set({ proactiveBudget: 0 });
  expect(r.settings.get().proactiveBudget).toBe(0);
  expect(r.p.look("conn_oo")!.budgetPct).toBe(0);
  r.settings.set({ proactiveBudget: 8_000_000 });
  expect(r.settings.get().proactiveBudget).toBe(8_000_000);
  r.settings.set({ proactiveBudget: -5 });
  expect(r.settings.get().proactiveBudget).toBe(8_000_000);
});
