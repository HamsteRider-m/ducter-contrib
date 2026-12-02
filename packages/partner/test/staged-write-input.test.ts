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
  const { fc, srv, partner, say } = await rig(fakeStrictMcp(), async (fc) => {
    const bad = (await fc.callTool("connection_call", { ...ask, input: JSON.stringify({ amount: 12.5, note: "lunch" }) })) as { ok: boolean; error?: string };
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain("missing required `kind`, `quote`");
    expect(bad.error).toContain("`amount` must be a string (got a number)");
    expect(bad.error).toContain("Nothing was put on a card");
    expect(bad.error).toContain("kind is out or in"); // the action's own guide
    expect(bad.error).toContain('"required":["kind","amount","quote"]');
    expect(cards(fc)).toHaveLength(0);
    expect(staged(fc)).toHaveLength(0);
    const off = (await fc.callTool("connection_call", { ...ask, input: JSON.stringify({ kind: "expense", amount: "12.5", quote: "lunch 12.5" }) })) as { ok: boolean; error?: string };
    expect(off.error).toContain('`kind` must be one of "out", "in"');
    expect(cards(fc)).toHaveLength(0);
    const good = (await fc.callTool("connection_call", { ...ask, input: JSON.stringify({ kind: "out", amount: "12.5", quote: "lunch 12.5" }) })) as { ok: boolean; needsGo?: boolean };
    expect(good).toMatchObject({ ok: true, needsGo: true });
  });
  await say("lunch 12.5");
  expect(cards(fc)).toHaveLength(1);
  expect(srv.executed).toHaveLength(0); // nothing ran before Go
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
