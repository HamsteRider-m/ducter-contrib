// #307 (D-PENDING): 引用 / Quote over the socket. A send carries quotes (each a message, the words
// picked and a note); the home cleans and resolves them into the one user_msg; quotes alone are a
// message; and a quote of an open question never answers it.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, ServerFrame } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

async function rig() {
  const t = tempDir();
  stops.push(t.cleanup);
  const core: Core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  core.setPartner({ onTrigger: () => {} });
  stops.push(() => core.stop());
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const echo = async (clientId: string) => {
    for (let i = 0; i < 300; i++) {
      const e = core.log.read({ kinds: ["user_msg"] }).find((x) => (x.body as Bodies["user_msg"]).clientId === clientId);
      if (e) return e.body as Bodies["user_msg"];
      await Bun.sleep(10);
    }
    throw new Error("no echo");
  };
  for (let i = 0; i < 200 && !frames.some((f) => f.t === "on_hand"); i++) await Bun.sleep(10);
  return { core, send: (f: object) => ws.send(JSON.stringify(f)), echo };
}

test("a send's quotes are resolved into its user_msg, numbered, with notes; quotes alone are a message", async () => {
  const { core, send, echo } = await rig();
  const plan = core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "Week 1: migrate all endpoints. Week 2: drop the 55-minute cache fallback." } });
  send({ t: "send", text: "", clientId: "q1", quotes: [{ id: "a", seq: plan.seq, part: "migrate all endpoints", note: "split into two phases" }, { id: "b", seq: plan.seq, part: "drop the 55-minute cache fallback", note: "keep it until the metrics pass" }] });
  const b = await echo("q1");
  expect(b.text).toBe("");
  expect(b.quotes?.map((q) => [q.n, q.quote, q.note, q.found])).toEqual([
    [1, "migrate all endpoints", "split into two phases", true],
    [2, "drop the 55-minute cache fallback", "keep it until the metrics pass", true],
  ]);
});

test("a quote of an open question leaves it open", async () => {
  const { core, send, echo } = await rig();
  core.log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: "d9", question: "Merge it now?", goLabel: "Merge", defaultOption: "hold", reversible: false } });
  const ask = core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "Merge it now?", decisionId: "d9" } });
  send({ t: "send", text: "yes", clientId: "q2", quotes: [{ id: "a", seq: ask.seq, part: "Merge it now?" }] });
  const b = await echo("q2");
  expect(b.quotes?.[0]).toMatchObject({ decisionId: "d9", open: true });
  expect(core.decisions.isPending("d9")).toBe(true);
});
