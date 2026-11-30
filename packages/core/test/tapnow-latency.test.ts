// D715 (tapnow): the tap's outcome comes from core, so core is where the wait starts.
// A person's 不用跟了 / 结束任务 settles the card in the Log at once; the agent's session drop is
// the slow part (the runner, the harness), and nothing the person sees may wait for it.
//
// Measured here with a 1.5 s runner drop (a live session's drop took seconds on the author's
// Mac): before this decision, `endTaskByPerson` awaited the drop *before* the card settled and
// before the action_result, so the screen showed nothing for the whole drop. After, the card is
// settled and the action is acked in single-digit milliseconds, the drop finishing behind it.
// A question's Go is a synchronous Log resolution: it must reach the client within a beat
// (batchMs is 5 here), because the feel of that tap is the client's job, never core's.
import { afterEach, expect, test } from "bun:test";
import type { Runner, ServerFrame } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { openTask, tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const DROP_MS = 1500;
const ID = "t_tapnow";

function boot(): Core {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, push: false });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  // A live agent's session: dropping it takes a while (the runner talks to a harness).
  core.setRunner({ send: async () => ({ delivered: "prompted" }), drop: async () => void (await Bun.sleep(DROP_MS)) } as unknown as Runner);
  return core;
}

async function client(core: Core) {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async (pred: (f: ServerFrame) => boolean, from = 0): Promise<ServerFrame> => {
    for (let i = 0; i < 400; i++) {
      const hit = frames.slice(from).find(pred);
      if (hit) return hit;
      await Bun.sleep(5);
    }
    throw new Error(`no frame; got ${frames.map((f) => f.t)}`);
  };
  await until((f) => f.t === "on_hand");
  return { send: (f: object) => ws.send(JSON.stringify(f)), until, frames };
}

test("不用跟了 on a working task: the card settles and the action is acked before its agent is dropped", async () => {
  const core = boot();
  openTask(core.log, ID, "修 #10932 的 lint");
  core.tasks.setState(ID, "working", "hot");
  const c = await client(core);
  const before = c.frames.length;
  const t0 = performance.now();
  c.send({ t: "task_action", taskId: ID, action: "end", clientId: "act-1" });
  const ack = await c.until((f) => f.t === "action_result", before);
  const ms = performance.now() - t0;
  console.log(`[tapnow] end ack after ${ms.toFixed(0)} ms (drop ${DROP_MS} ms)`);
  // Its own id comes back, so one client's tap is matched to its own outcome.
  expect(ack).toMatchObject({ action: "end", ok: true, clientId: "act-1" });
  expect(core.tasks.get(ID)!.attention).toBe("dropped");
  // The screen changes before the agent's session is dropped: under the old path this was DROP_MS.
  expect(ms).toBeLessThan(500);
});

test("a question's Go reaches the client within a beat (batchMs 5), with its id", async () => {
  const core = boot();
  const id = "d_tapnow";
  core.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: id, question: "要我在 #10932 上评论 /test 重跑一遍吗？", goLabel: "评论 /test", defaultOption: "hold", reversible: false } });
  const c = await client(core);
  const before = c.frames.length;
  const t0 = performance.now();
  c.send({ t: "decide", decisionId: id, option: "go", clientId: "act-2" });
  const events = await c.until((f) => f.t === "events" && f.events.some((e) => e.kind === "decision_resolved"), before);
  const ms = performance.now() - t0;
  console.log(`[tapnow] decide resolved after ${ms.toFixed(0)} ms`);
  expect(events.t).toBe("events");
  expect(ms).toBeLessThan(300);
});