// Regressions reported by the desktop workstream against the real backend (2026-11-09).
import { afterEach, expect, test } from "bun:test";
import type { Bodies, ServerFrame } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { startCore, type Core } from "../src/core.ts";
import { openTask, report, tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function boot(): Core {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  return core;
}

async function client(core: Core, origin?: string) {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url, origin ? ({ headers: { Origin: origin } } as any) : undefined);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async <T extends ServerFrame>(pred: (f: ServerFrame) => boolean): Promise<T> => {
    for (let i = 0; i < 200; i++) {
      const hit = frames.find(pred);
      if (hit) return hit as T;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  await until((f) => f.t === "on_hand");
  return { send: (f: object) => ws.send(JSON.stringify(f)), until, frames };
}

const needsInput = (core: Core, taskId: string) =>
  report(core.log, taskId, { state: "needs_input", summary: "?", questions: [{ id: "q", text: "Which file?", blocking: true, default: "a.ts", reversible: false }] });

test("task_send to a needs_you task resolves its open decision as reply, without a second forward", async () => {
  const core = boot();
  const sent: [string, string, string | undefined][] = [];
  core.setRunner({ send: async (id: string, text: string, _m?: string, from?: string) => (sent.push([id, text, from]), { delivered: "prompted" }) } as unknown as Runner);
  openTask(core.log, "t1");
  core.tasks.setState("t1", "working", "hot");
  needsInput(core, "t1");
  await Bun.sleep(5);
  const d = core.log.read({ kinds: ["decision"] })[0]!.body as Bodies["decision"];
  expect(core.tasks.get("t1")!.attention).toBe("needs_you");

  const c = await client(core);
  c.send({ t: "task_send", taskId: "t1", text: "use b.ts" });
  await c.until((f) => f.t === "sent");
  await Bun.sleep(10);
  const res = core.log.read({ kinds: ["decision_resolved"] }).map((e) => e.body as Bodies["decision_resolved"]);
  expect(res).toEqual([{ decisionId: d.decisionId, option: "reply", text: "use b.ts", by: "user", inTask: true }]); // D585: wakes nobody
  expect(sent).toEqual([["t1", "use b.ts", "user"]]); // the message itself, not a forwarded copy
  expect(core.decisions.isPending(d.decisionId)).toBe(false);
  expect(core.tasks.get("t1")!.pendingDecision).toBeUndefined();
  expect(() => core.decisions.decide(d.decisionId, "go")).toThrow(/already resolved/);
});

test("only the partner's own words in the conversation answer a task; an automated partner input never does", async () => {
  const core = boot();
  const sent: string[] = [];
  core.decisions.setHook((_id, text) => void sent.push(text));
  openTask(core.log, "t1");
  needsInput(core, "t1");
  await Bun.sleep(5);
  const [decisionId] = core.decisions.openIds();
  // A watcher's news (or any automated wake) is logged from "partner" so the transcript draws it
  // under the partner, but it is a fact for the task, never the person's answer to their card.
  core.log.append({ stream: "task:t1", origin: "task", kind: "task_event", body: { taskId: "t1", role: "user", from: "partner", text: "CI failed on the PR." } });
  await Bun.sleep(5);
  expect(core.log.read({ kinds: ["decision_resolved"] })).toHaveLength(0);
  expect(core.decisions.isPending(decisionId!)).toBe(true);
  // The partner's task_send is the one partner input marked as the conversation's.
  core.log.append({ stream: "task:t1", origin: "task", kind: "task_event", body: { taskId: "t1", role: "user", from: "partner", conversation: true, text: "a.ts is right" } });
  await Bun.sleep(5);
  expect(core.log.read({ kinds: ["decision_resolved"] })[0]).toMatchObject({ origin: "partner", body: { option: "reply", text: "a.ts is right" } });
  expect(sent).toEqual([]);
  // A forwarded decision text (logged from "user") does not resolve the task's other questions.
  needsInput(core, "t1");
  await Bun.sleep(5);
  core.log.append({ stream: "task:t1", origin: "task", kind: "task_event", body: { taskId: "t1", role: "user", from: "user", text: "User says Go: a.ts." } });
  expect(core.log.read({ kinds: ["decision_resolved"] })).toHaveLength(1);
});

test("drop marks the task dropped even if the runner no longer knows it; reopen goes through the runner", async () => {
  const core = boot();
  const reopened: string[] = [];
  core.setRunner({
    drop: async (id: string) => {
      throw new Error(`unknown task ${id}`);
    },
    reopen: async (id: string) => (reopened.push(id), core.tasks.setState(id, "working", "hot"), { delivered: "prompted" }),
  } as unknown as Runner);
  openTask(core.log, "t1");
  const c = await client(core);
  c.send({ t: "task_action", taskId: "t1", action: "drop" });
  for (let i = 0; i < 50 && core.tasks.get("t1")!.attention !== "dropped"; i++) await Bun.sleep(10);
  expect(core.tasks.get("t1")).toMatchObject({ attention: "dropped" });
  expect(core.tasks.get("t1")!.reason).toBeUndefined();
  c.send({ t: "task_action", taskId: "t1", action: "reopen" });
  const ack = await c.until<Extract<ServerFrame, { t: "sent" }>>((f) => f.t === "sent");
  expect(ack).toEqual({ t: "sent", taskId: "t1", delivered: "prompted" });
  expect(reopened).toEqual(["t1"]);
  expect(core.tasks.get("t1")).toMatchObject({ attention: "working", residency: "hot" });
});

test("issue #293: Put down on a task already put down answers so, drops nothing and logs no second state", async () => {
  const core = boot();
  let drops = 0;
  core.setRunner({ drop: async () => void drops++ } as unknown as Runner);
  openTask(core.log, "t1");
  core.tasks.setState("t1", "dropped", "parked");
  const before = core.log.read({ stream: "task:t1", kinds: ["task_state"] }).length;
  const c = await client(core);
  c.send({ t: "task_action", taskId: "t1", action: "drop" });
  const res = await c.until<Extract<ServerFrame, { t: "action_result" }>>((f) => f.t === "action_result" && f.action === "drop");
  expect(res).toEqual({ t: "action_result", taskId: "t1", action: "drop", ok: true, already: "put_down", message: "It's already put down." });
  expect(drops).toBe(0);
  expect(core.log.read({ stream: "task:t1", kinds: ["task_state"] }).length).toBe(before);
});

test("every task_action is acked with action_result (merge carries its ref; failures carry a message)", async () => {
  const core = boot();
  core.setRunner({
    interrupt: async () => {},
    merge: async () => ({ ok: true, message: "Merged ducter/fix into main.", ref: "abc123" }),
    openPr: async () => ({ ok: false, message: "GitHub CLI isn't signed in. Run gh auth login in a terminal, then try again." }),
  } as unknown as Runner);
  openTask(core.log, "t1");
  const c = await client(core);
  const results: Extract<ServerFrame, { t: "action_result" }>[] = [];
  for (const action of ["merge", "open_pr", "interrupt", "undrop"]) {
    c.send({ t: "task_action", taskId: "t1", action });
    results.push(await c.until((f) => f.t === "action_result" && f.action === action));
  }
  c.send({ t: "task_action", taskId: "nope", action: "merge" });
  results.push(await c.until((f) => f.t === "action_result" && f.taskId === "nope"));
  expect(results).toEqual([
    { t: "action_result", taskId: "t1", action: "merge", ok: true, message: "Merged ducter/fix into main.", ref: "abc123" },
    { t: "action_result", taskId: "t1", action: "open_pr", ok: false, message: "GitHub CLI isn't signed in. Run gh auth login in a terminal, then try again." },
    { t: "action_result", taskId: "t1", action: "interrupt", ok: true },
    { t: "action_result", taskId: "t1", action: "undrop", ok: false, message: "Undo isn't available." },
    { t: "action_result", taskId: "nope", action: "merge", ok: false, message: "I can't find that task." },
  ]);
});

test("a localhost Origin with a trailing slash is accepted; other sites are not", async () => {
  const core = boot();
  const ok = await fetch(`http://127.0.0.1:${core.port}/ws`, { headers: { Origin: `http://localhost:${core.port}/`, Upgrade: "websocket" } });
  expect(ok.status).not.toBe(403);
  const bad = await fetch(`http://127.0.0.1:${core.port}/ws`, { headers: { Origin: "https://evil.example/" } });
  expect(bad.status).toBe(403);
});

test("activity (D104): live sockets hear each step after the events before it; a new socket gets the current one; null ends it", async () => {
  const core = boot();
  const a = await client(core);
  const since = new Date().toISOString();
  core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "hi" } });
  core.activity!.set({ step: "thinking", since, stepSince: since });
  const f1 = await a.until((f) => f.t === "activity");
  // The user's message came first, then the activity.
  const idxEv = a.frames.findIndex((f) => f.t === "events" && f.events.some((e) => e.kind === "user_msg"));
  expect(idxEv).toBeGreaterThan(-1);
  expect(idxEv).toBeLessThan(a.frames.indexOf(f1));
  core.activity!.set({ step: "recalling", since, stepSince: since });
  const b = await client(core);
  const fb = (await b.until((f) => f.t === "activity")) as Extract<ServerFrame, { t: "activity" }>;
  expect(fb.activity?.step).toBe("recalling");
  core.activity!.set(null);
  await a.until((f) => f.t === "activity" && f.activity === null);
  const c = await client(core);
  await Bun.sleep(20);
  expect(c.frames.some((f) => f.t === "activity")).toBe(false);
});
