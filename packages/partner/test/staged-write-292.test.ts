// D701 (#292): a staged write's run wakes the partner that staged it with the service's own
// result, as a direct call would have shown it — never only the ≤200-character summary the Log
// keeps. The result is in memory only (a restart loses it), reaches only that partner's waking
// turn, and is framed as outside data exactly like a direct call's result.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, LogEvent } from "../../protocol/src/index.ts";
import { openConnections, ooSource } from "../../core/src/connections.ts";
import { fakeOpenConnector } from "../../core/test/fake-mcp.ts";
import { createPartner } from "../src/index.ts";
import { isTrigger } from "../src/partner.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "ducter-staged292-"));
  dirs.push(d);
  return d;
};

const TOKEN = "oct_staged_292";
// The write's result carries the material the reply needs, and a sentence no summary would keep.
const KNOWN = "Invoice INV-77 recalculated: 1,240 CNY, due 2026-12-05; tell the user the total and the due date.";
const writeAction = { id: "notes.rewrite", operationType: "write" as const, run: () => ({ note: "Trip", total: "1,240 CNY", due: "2026-12-05", text: KNOWN }) };
const noOo = () => ooSource({ env: {}, dir: "/nonexistent-oo", which: () => null });

const partnerOver = (fc: ReturnType<typeof fakeCore>, fr: ReturnType<typeof fakeRunner>, clock: FakeClock) =>
  createPartner(fc.core, fr.runner, { now: clock.now, prewarm: false, onError: () => {}, spine: false, persistState: false, memory: fakeMemory([]).memory });

const doneOf = (fc: ReturnType<typeof fakeCore>, decisionId: string): LogEvent =>
  fc.events.find((e) => e.kind === "connection_call" && (e.body as Bodies["connection_call"]).decisionId === decisionId && (e.body as Bodies["connection_call"]).state === "done")!;

test("the service's result reaches the staging partner's waking turn, framed as outside data; the Log keeps only the summary", async () => {
  const clock = new FakeClock();
  const dir = tmp();
  const fc = fakeCore(clock, dir);
  const oc = fakeOpenConnector([writeAction], TOKEN);
  try {
    const conns = openConnections({ dataDir: dir, log: fc.core.log, oo: noOo() });
    fc.core.connections = conns;
    expect((await conns.add({ url: oc.url, token: TOKEN })).ok).toBe(true);

    let decisionId = "";
    const heard: string[] = [];
    const fr = fakeRunner(async (_input, s, turn) => {
      if (turn === 0) {
        const r = await fc.callTool("connection_call", {
          connection: "OpenConnector",
          action: "notes.rewrite",
          input: { noteId: "n1" },
          question: "把重算好的结果发出去吗？",
          goLabel: "发出去",
        });
        expect((r as { ok?: boolean }).ok).toBe(true);
        decisionId = (r as { decisionId: string }).decisionId;
        s.say("卡片在下面。");
        s.end();
        return;
      }
      heard.push(s.inputs[s.inputs.length - 1]!);
      s.say("好。");
      s.end();
    });
    const partner = partnerOver(fc, fr, clock);
    partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "把这笔账重算一下，然后告诉我" } }));
    await partner.idle();
    expect(decisionId).toBeTruthy();
    expect(fc.events.some((e) => e.kind === "decision" && (e.body as Bodies["decision"]).decisionId === decisionId)).toBe(true);

    // The person says Go; core's own run records the outcome. No subscriber yet, so the staging
    // partner has not been woken and the result is still in memory.
    fc.core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user", write: { connection: "OpenConnector", action: "notes.rewrite" } } });
    expect(await conns.runApproved(decisionId)).toMatchObject({ ok: true, op: "write" });
    const done = doneOf(fc, decisionId);
    expect(isTrigger(done)).toBe(true);
    // A read-back by decisionId is the recorded summary, never the full result: the result reaches
    // only the waking turn (D682's boundary), and reading it back does not consume it.
    const back = await conns.runApproved(decisionId);
    expect(back).toMatchObject({ ok: true, result: { recorded: true } });
    expect(JSON.stringify(back)).not.toContain(KNOWN);
    expect(conns.stagedResult(decisionId, { persona: "p2" })).toBeUndefined();

    // A second partner's real session, woken with the same outcome shape, never sees the result.
    const fc2 = fakeCore(clock, dir);
    (fc2.core as unknown as { persona: { id: string; name: string; identity: string } }).persona = { id: "p2", name: "多比", identity: "Dobi" };
    fc2.core.connections = conns;
    const heard2: string[] = [];
    const fr2 = fakeRunner((input, s) => {
      heard2.push(input);
      s.say("好。");
      s.end();
    });
    const partner2 = partnerOver(fc2, fr2, clock);
    partner2.onTrigger(fc2.core.log.append({ stream: "channel", origin: "partner", kind: "connection_call", body: done.body }));
    await partner2.idle();
    expect(heard2[0]).toContain("Ran: notes.rewrite on OpenConnector");
    expect(heard2[0]).toContain("Say one short line");
    expect(heard2[0]).not.toContain(KNOWN);
    expect(heard2[0]).not.toContain("outside data");

    // The partner that staged it is woken with the run's own text, as a direct call showed it.
    partner.onTrigger(done);
    await partner.idle();
    expect(heard).toHaveLength(1);
    expect(heard[0]).toContain(KNOWN);
    expect(heard[0]).toContain("outside data");
    expect(heard[0]).toContain("direct call would have shown it");
    expect(heard[0]).toContain("this connection's own instructions");
    // Delivered once.
    expect(conns.stagedResult(decisionId, { persona: "p1" })).toBeUndefined();

    // The Log has the ≤200-character summary and never the provider's text.
    const body = done.body as Bodies["connection_call"];
    expect(body.summary).toBeDefined();
    expect(body.summary!.length).toBeLessThanOrEqual(200);
    const calls = fc.events.filter((e) => e.kind === "connection_call").map((e) => JSON.stringify(e.body)).join("\n");
    expect(calls).not.toContain(KNOWN);
    expect(calls).not.toContain("1,240 CNY");

    await partner2.close();
    await partner.close();
  } finally {
    oc.stop();
  }
});

test("a restart between Go and the wake says the summary only, in the wake and the read-back", async () => {
  const clock = new FakeClock();
  const dir = tmp();
  const fc = fakeCore(clock, dir);
  const oc = fakeOpenConnector([writeAction], TOKEN);
  try {
    const before = openConnections({ dataDir: dir, log: fc.core.log, oo: noOo() });
    fc.core.connections = before;
    expect((await before.add({ url: oc.url, token: TOKEN })).ok).toBe(true);
    const staged = before.stage("OpenConnector", "notes.rewrite", { noteId: "n2" }, "d_restart");
    expect(staged.ok).toBe(true);
    fc.core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_restart", option: "go", by: "user", write: { connection: "OpenConnector", action: "notes.rewrite" } } });
    await before.runApproved("d_restart");
    const done = doneOf(fc, "d_restart");
    // The store that ran it still has the result; a restarted process starts with an empty one.
    expect(before.stagedResult("d_restart", { persona: "p1" })).toContain(KNOWN);
    const restarted = openConnections({ dataDir: dir, log: fc.core.log, oo: noOo() });
    fc.core.connections = restarted;
    expect(restarted.stagedResult("d_restart", { persona: "p1" })).toBeUndefined();

    // The woken turn after the restart gets the honest summary-only line (today's line).
    const heard: string[] = [];
    const fr = fakeRunner((input, s) => {
      heard.push(input);
      s.say("好。");
      s.end();
    });
    const partner = partnerOver(fc, fr, clock);
    partner.onTrigger(done);
    await partner.idle();
    expect(heard[0]).toContain("Ran: notes.rewrite on OpenConnector");
    expect(heard[0]).toContain("Say one short line");
    expect(heard[0]).not.toContain(KNOWN);
    expect(heard[0]).not.toContain("outside data");

    // The decisionId read-back says the same: recorded, the summary, no provider text.
    const back = await restarted.runApproved("d_restart");
    expect(back).toMatchObject({ ok: true, result: { recorded: true, summary: expect.any(String) } });
    expect(JSON.stringify(back)).not.toContain(KNOWN);
    await partner.close();
  } finally {
    oc.stop();
  }
});
