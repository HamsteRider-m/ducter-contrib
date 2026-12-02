// A staged write whose input the action's own schema rules out gets no card: the person's Go is
// never spent on a call that can only fail, and the corrected write is the only card they see.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { inputProblems, openConnections, ooSource } from "../../core/src/connections.ts";
import { fakeOwnMcp, fakeStrictMcp } from "../../core/test/fake-mcp.ts";
import { createPartner } from "../src/index.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner, type FakeSession } from "./fakes.ts";

let dirs: string[] = [];
let stops: (() => void)[] = [];
afterEach(() => {
  for (const s of stops.splice(0)) s();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function rig(srv: ReturnType<typeof fakeStrictMcp>, script: (fc: ReturnType<typeof fakeCore>, s: FakeSession) => Promise<void>) {
  const clock = new FakeClock();
  const dir = mkdtempSync(join(tmpdir(), "ducter-staged-input-"));
  dirs.push(dir);
  stops.push(() => srv.stop());
  const fc = fakeCore(clock, dir);
  const conns = openConnections({ dataDir: dir, log: fc.core.log, oo: ooSource({ env: {}, dir: join(dir, "no-oo"), which: () => null }) });
  fc.core.connections = conns;
  const added = await conns.add({ url: `${srv.url}/mcp`, name: "Book" });
  if (!added.ok) throw new Error("couldn't add the fake server");
  const fr = fakeRunner(async (_i: string, s: FakeSession) => {
    await script(fc, s);
    s.end();
  });
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, prewarm: false, persistState: false, onError: () => {}, memory: fakeMemory([]).memory, spine: false });
  return { fc, srv, partner, say: async (text: string) => (partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text } })), await partner.idle()) };
}
const cards = (fc: ReturnType<typeof fakeCore>) => fc.events.filter((e) => e.kind === "decision").map((e) => e.body as Bodies["decision"]);
const staged = (fc: ReturnType<typeof fakeCore>) => fc.events.filter((e) => e.kind === "connection_call").map((e) => e.body as Bodies["connection_call"]);

test("an input the schema rules out is refused with the guide and no card; the fixed one is the only card", async () => {
  const ask = { connection: "Book", action: "add_entry", question: "记一笔？", goLabel: "记上" };
  // What each call returned, checked after the turn: an expect inside the fake session's script
  // is swallowed with the turn (onError), so it could never fail this test.
  type Got = { ok: boolean; error?: string; needsGo?: boolean };
  const got: Got[] = [];
  let seen = { cards: -1, staged: -1 };
  const { fc, srv, partner, say } = await rig(fakeStrictMcp(), async (fc) => {
    got.push((await fc.callTool("connection_call", { ...ask, input: JSON.stringify({ amount: 12.5, note: "lunch" }) })) as Got);
    got.push((await fc.callTool("connection_call", { ...ask, input: JSON.stringify({ kind: "expense", amount: "12.5", quote: "lunch 12.5" }) })) as Got);
    seen = { cards: cards(fc).length, staged: staged(fc).length };
    got.push((await fc.callTool("connection_call", { ...ask, input: JSON.stringify({ kind: "out", amount: "12.5", quote: "lunch 12.5" }) })) as Got);
  });
  await say("lunch 12.5");
  const [bad, off, good] = got;
  expect(bad?.ok).toBe(false);
  expect(bad?.error).toContain("missing required `kind`, `quote`");
  expect(bad?.error).toContain("`amount` must be a string (got a number)");
  expect(bad?.error).toContain("Nothing was put on a card");
  expect(bad?.error).toContain("kind is out or in"); // the action's own guide
  expect(bad?.error).toContain('"required":["kind","amount","quote"]');
  expect(off?.ok).toBe(false);
  expect(off?.error).toContain('`kind` must be one of "out", "in"');
  expect(seen).toEqual({ cards: 0, staged: 0 }); // nothing logged before the fixed input
  expect(good).toMatchObject({ ok: true, needsGo: true });
  expect(cards(fc)).toHaveLength(1);
  expect((staged(fc)[0]?.input as { input?: unknown }).input).toEqual({ kind: "out", amount: "12.5", quote: "lunch 12.5" });
  expect(srv.executed).toHaveLength(0); // nothing ran before Go
  await partner.close();
});

test("a write that fails on Go and is staged again, corrected, in the turn its failure woke: one card asks again, saying so, and names the one it replaces", async () => {
  const clock = new FakeClock();
  const dir = mkdtempSync(join(tmpdir(), "ducter-staged-retry-"));
  dirs.push(dir);
  const srv = fakeStrictMcp();
  stops.push(() => srv.stop());
  const fc = fakeCore(clock, dir);
  const conns = openConnections({ dataDir: dir, log: fc.core.log, oo: ooSource({ env: {}, dir: join(dir, "no-oo"), which: () => null }) });
  fc.core.connections = conns;
  expect((await conns.add({ url: `${srv.url}/mcp`, name: "Book" })).ok).toBe(true);
  const ask = { connection: "Book", action: "add_entry", question: "记一笔午饭 12.5？", goLabel: "记上" };
  const ids: string[] = [];
  const fr = fakeRunner(async (_i: string, s: FakeSession, turn: number) => {
    // Turn 0: a category the schema can't judge (its values are only in the guide). Turn 1, woken
    // by that write failing on Go: the corrected input. Turn 2, the person's own turn: a new entry.
    const input = { kind: "out", amount: turn === 2 ? "30" : "12.5", quote: "lunch", category: turn === 0 ? "dining" : "food" };
    const r = (await fc.callTool("connection_call", { ...ask, input: JSON.stringify(input) })) as { decisionId?: string };
    if (r.decisionId) ids.push(r.decisionId);
    s.end();
  });
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, prewarm: false, persistState: false, onError: () => {}, memory: fakeMemory([]).memory, spine: false });
  partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "午饭 12.5" } }));
  await partner.idle();
  expect(ids).toHaveLength(1);
  const first = ids[0]!;

  const go = (decisionId: string) => fc.core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user", write: { connection: "Book", action: "add_entry" } } });
  go(first);
  expect((await conns.runApproved(first)).ok).toBe(false);
  const failed = fc.events.find((e) => e.kind === "connection_call" && (e.body as Bodies["connection_call"]).decisionId === first && (e.body as Bodies["connection_call"]).state === "failed");
  expect(failed).toBeDefined();
  partner.onTrigger(failed!);
  await partner.idle();
  expect(ids).toHaveLength(2);
  const retry = cards(fc).find((d) => d.decisionId === ids[1])!;
  expect(retry.retries).toBe(first);
  expect(retry.question).toBe("上一次没成，这次改过了。记一笔午饭 12.5？");
  expect(cards(fc).find((d) => d.decisionId === first)!.retries).toBeUndefined();

  // A later entry the person asks for in their own turn is a card of its own, not a retry.
  go(ids[1]!);
  expect((await conns.runApproved(ids[1]!)).ok).toBe(true);
  partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "晚饭 30" } }));
  await partner.idle();
  expect(ids).toHaveLength(3);
  const third = cards(fc).find((d) => d.decisionId === ids[2])!;
  expect(third.retries).toBeUndefined();
  expect(third.question).toBe(ask.question);
  await partner.close();
});

test("a server that states no fields is staged as before", async () => {
  const { fc, partner, say } = await rig(fakeOwnMcp(), async (fc) => {
    const r = (await fc.callTool("connection_call", { connection: "Book", action: "add_task", input: JSON.stringify({ title: 7 }), question: "加上？", goLabel: "加上" })) as { ok: boolean; needsGo?: boolean };
    expect(r).toMatchObject({ ok: true, needsGo: true });
  });
  await say("加上");
  expect(cards(fc)).toHaveLength(1);
  await partner.close();
});

test("inputProblems checks only what the schema states outright", () => {
  const schema = { type: "object", properties: { n: { type: "integer" }, tags: { type: "array" }, on: { type: "boolean" }, any: { anyOf: [{ type: "string" }, { type: "null" }] }, opt: { type: "string" } }, required: ["n"] };
  expect(inputProblems(schema, { n: 3, tags: ["a"], on: true, any: 5, extra: "kept", opt: null })).toEqual([]);
  expect(inputProblems(schema, { n: 1.5, tags: "a", on: "yes" })).toEqual(["`n` must be an integer (got a number)", "`tags` must be an array (got a string)", "`on` must be a boolean (got a string)"]);
  expect(inputProblems(schema, "text")).toEqual(["the input must be a JSON object"]);
  expect(inputProblems(undefined, { a: 1 })).toEqual([]);
  expect(inputProblems({ type: "string" }, "x")).toEqual([]);
  expect(inputProblems({}, { a: 1 })).toEqual([]);
});
