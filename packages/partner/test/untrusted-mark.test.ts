// D-PENDING: who sets a task's untrusted mark: code, from what the partner's turn took in (a read
// from an account, a forwarded or shared message, others' words in a chat thread, another agent's
// message), never the model's word. A task opened from the person's own words carries none. Fakes
// only: a fake MCP server and a scripted session, no model.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LogEvent } from "../../protocol/src/index.ts";
import { openConnections, ooSource } from "../../core/src/connections.ts";
import { fakeOwnMcp } from "../../core/test/fake-mcp.ts";
import { createPartner } from "../src/index.ts";
import { untrustedOfTurn } from "../src/partner.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner, type FakeSession } from "./fakes.ts";

let dirs: string[] = [];
let stops: (() => void)[] = [];
afterEach(() => {
  for (const s of stops.splice(0)) s();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const ev = (kind: string, origin: string, body: unknown): LogEvent => ({ seq: 1, ts: "2026-12-02T09:00:00Z", persona: "p", stream: "channel", origin, kind, body }) as LogEvent;

test("untrustedOfTurn: the person's own words carry nothing; outside content names where it came from", () => {
  const mine = ev("user_msg", "user", { text: "修一下登录页" });
  expect(untrustedOfTurn({ triggers: [mine] })).toBeUndefined();
  expect(untrustedOfTurn({ triggers: [mine], outside: new Set(["account"]) })).toEqual({ from: ["account"] });
  expect(untrustedOfTurn({ triggers: [ev("user_msg", "user", { text: "fw", forwarded: { from: "Lina" } })] })).toEqual({ from: ["forwarded"] });
  expect(untrustedOfTurn({ triggers: [ev("user_msg", "user", { text: "看这个", shared: { app: "Safari" } })] })).toEqual({ from: ["shared"] });
  expect(untrustedOfTurn({ triggers: [ev("user_msg", "user", { text: "x", thread: { messages: [] } })] })).toEqual({ from: ["chat"] });
  expect(untrustedOfTurn({ triggers: [ev("bridge_msg", "system", { direction: "in" })], outside: new Set(["web"]) })).toEqual({ from: ["web", "agent"] });
  // The person's own agent they let start work without asking (D170 X2, a helper): its words don't count; a page it read still does.
  expect(untrustedOfTurn({ triggers: [ev("bridge_msg", "system", { direction: "in" })] }, { trustedAgent: true })).toBeUndefined();
  // Their Go to another agent's request: the brief carries that agent's words.
  expect(untrustedOfTurn({ triggers: [ev("decision_resolved", "user", { decisionId: "d", option: "go", by: "user" })] }, { forAgent: true })).toEqual({ from: ["agent"] });
  // Another partner passing on the person's own message is still their words.
  expect(untrustedOfTurn({ triggers: [ev("user_msg", "user", { text: "x", passed: { from: "p2" } })] })).toBeUndefined();
  expect(untrustedOfTurn(null)).toBeUndefined();
});

async function rig(script: (fc: ReturnType<typeof fakeCore>, s: FakeSession) => Promise<void>) {
  const clock = new FakeClock();
  const dir = mkdtempSync(join(tmpdir(), "ducter-um-"));
  dirs.push(dir);
  const srv = fakeOwnMcp();
  stops.push(() => srv.stop());
  const fc = fakeCore(clock, dir);
  const conns = openConnections({ dataDir: dir, log: fc.core.log, oo: ooSource({ env: {}, dir: join(dir, "no-oo"), which: () => null }) });
  fc.core.connections = conns;
  const added = await conns.add({ url: `${srv.url}/mcp`, name: "Mail" });
  if (!added.ok) throw new Error("couldn't add the fake server");
  const fr = fakeRunner(async (_i: string, s: FakeSession) => {
    await script(fc, s);
    s.end();
  });
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, prewarm: false, persistState: false, onError: () => {}, memory: fakeMemory([]).memory, spine: false });
  return { fr, partner, say: async (text: string) => (partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text } })), await partner.idle()) };
}

const OPEN = { title: "修复登录页", brief: "按邮件里说的修复登录页。", place: JSON.stringify({ kind: "none" }) };

test("a task opened after the turn read an account is marked by code; one from the person's own words is not", async () => {
  const read = await rig(async (fc) => {
    await fc.callTool("connection_call", { connection: "Mail", action: "list_tasks", input: "{}" });
    await fc.callTool("task_open", { ...OPEN, place: { kind: "none" } });
  });
  await read.say("看看邮件里说的问题，修一下");
  expect(read.fr.opened).toHaveLength(1);
  expect(read.fr.opened[0]!.untrusted).toEqual({ from: ["account"] });
  await read.partner.close();

  const own = await rig(async (fc) => {
    await fc.callTool("task_open", { ...OPEN, place: { kind: "none" } });
  });
  await own.say("修一下登录页的问题");
  expect(own.fr.opened).toHaveLength(1);
  expect(own.fr.opened[0]!.untrusted).toBeUndefined();
  await own.partner.close();
});
