// The month's budget (design/connectors.md §10): a source over its budget drops to 只说急的, but
// the mail it has not read is never thrown away. Measured on a real home (hel, 2026-11-16 → month
// end): the one watched source crossed its 2M-token budget, every look after that read the mailbox
// and handed nothing back, the watcher marked the unread mail seen, and the next month never looked
// at it again — 14 days of mail vanished without a triage call, and even the urgent lane went blind.
// This test pins the contract: an over-budget look keeps the items pending (the watcher's seen never
// advances past them), and when the budget rolls the same mail is read and its fact reaches the ledger.
import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WATCH_FILE } from "../src/proactive/watch.ts";
import { rig, type Rig } from "./proactive-rig.ts";
import type { Fixture } from "./fixtures/inbox.ts";

const rigs: Rig[] = [];
afterEach(() => rigs.splice(0).forEach((r) => r.stop()));
const make = (...a: Parameters<typeof rig>) => {
  const r = rig(...a);
  rigs.push(r);
  return r;
};
const MIN = 60_000;
const watch = (r: Rig) =>
  JSON.parse(readFileSync(join(r.dir, WATCH_FILE), "utf8")) as { seen: Record<string, string[]>; pending: Record<string, { id: string; at: number; first: number }[]> };
const factOf = (r: Rig, id: string) => r.p.ledger.all().find((f) => f.ref.id === id);

test("an over-budget look keeps the unread mail (pending, never marked seen); the next month's look reads it", async () => {
  // The home starts at the end of November, so the month rolls within the pending window.
  const start = Date.parse("2026-11-30T23:30:00+08:00");
  const fx: Fixture = { mail: [], events: [], github: [], chat: [], triage: {} };
  fx.mail.push({ id: "m_old", from: "Alex <alex@example.org>", to: ["wey@example.com"], subject: "Please review #1", snippet: "…", date: new Date(start - 20 * MIN).toISOString() });
  fx.triage["m_old"] = { person: true, needsAnswer: true, facts: [{ type: "ask", what: "review #1" }] };
  // One triage item costs 400 tokens (recordedTriage): a 100-token month is over after the first read.
  const r = make({ fx, mode: "useful", start, monthTokens: 100 });
  await r.settle(); // the first look back reads m_old and spends the whole month's budget
  expect(r.p.look("conn_oo")!.budgetPct).toBe(100);
  expect(factOf(r, "m_old")).toBeDefined();

  // Mail arrives while the source is over its budget: the look must not mark it read.
  fx.mail.push({ id: "m_new", from: "Bob <bob@example.org>", to: ["wey@example.com"], subject: "second ask", snippet: "…", date: new Date(start + 5 * MIN).toISOString() });
  fx.triage["m_new"] = { person: true, needsAnswer: true, facts: [{ type: "ask", what: "second ask" }] };
  await r.advance(10 * MIN); // the mail watcher's next scheduled look
  expect(r.triage.seen).not.toContain("m_new"); // it was not read closely
  expect(factOf(r, "m_new")).toBeUndefined(); // it made no fact
  const held = watch(r);
  expect(Object.values(held.seen).flat()).not.toContain("m_new"); // <-- the bug: it is marked seen today
  expect(Object.values(held.pending).flat().some((p) => p.id === "m_new")).toBe(true); // <-- the bug: nothing waits

  // The month rolls (December 1st): the same mail is read now, and its fact reaches the ledger.
  await r.advance(35 * MIN);
  expect(r.triage.seen).toContain("m_new");
  expect(factOf(r, "m_new")).toBeDefined();
  const after = watch(r);
  expect(Object.values(after.seen).flat()).toContain("m_new");
  expect(Object.values(after.pending).flat().some((p) => p.id === "m_new")).toBe(false);
});

test("a second over-budget look (after the initial one read what it could) also keeps its unread mail pending", async () => {
  const start = Date.parse("2026-11-30T23:30:00+08:00");
  const fx: Fixture = { mail: [], events: [], github: [], chat: [], triage: {} };
  fx.mail.push({ id: "m_old", from: "Alex <alex@example.org>", to: ["wey@example.com"], subject: "Please review #1", snippet: "…", date: new Date(start - 20 * MIN).toISOString() });
  fx.triage["m_old"] = { person: true, needsAnswer: true, facts: [{ type: "ask", what: "review #1" }] };
  const r = make({ fx, mode: "useful", start, monthTokens: 100 });
  await r.settle();
  // The first look back finished (the items it could read were read); a second mail the backfill
  // never saw is not silently lost either: it stays pending until the budget comes back.
  fx.mail.push({ id: "m_2", from: "Cara <cara@example.org>", to: ["wey@example.com"], subject: "third ask", snippet: "…", date: new Date(start + 2 * MIN).toISOString() });
  fx.triage["m_2"] = { person: true, needsAnswer: true, facts: [{ type: "ask", what: "third ask" }] };
  await r.advance(10 * MIN);
  expect(Object.values(watch(r).seen).flat()).not.toContain("m_2");
  expect(Object.values(watch(r).pending).flat().some((p) => p.id === "m_2")).toBe(true);
});