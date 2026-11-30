// D713 (persoffer): every write about another partner's work carries that partner, whatever
// stream it lands on. D312's router moved conversation writes to the right conversation but left
// the event's `persona` at the default on a task's own stream: a waiter's look on 小新's task read
// "default" while the waiter was its own. Streams that are not conversations (a task's, a Keep's,
// a wait's) keep their stream and are stamped with the owner.
import { afterEach, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, TaskCard } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function home(dir: string) {
  const core = startCore({ dataDir: dir, port: 0, batchMs: 5, partners: true });
  core.setPartner({ onTrigger: () => {} });
  core.setPartnerFactory(() => ({ onTrigger: () => {} }));
  stops.push(() => core.stop());
  return core;
}

/** Another partner opens a task through its own view, as its session does. */
function taskOf(core: Core, id: string, taskId: string, title: string): TaskCard {
  core.partnerView(id).log.append({
    stream: `task:${taskId}`,
    origin: "partner",
    kind: "task_open",
    body: { taskId, title, project: "", place: { kind: "none" }, harness: "claude-code", brief: "Do it." },
  });
  const card = core.tasks.get(taskId);
  expect(card?.persona).toBe(id);
  return card!;
}

test("a waiter's look on another partner's task is logged as that partner, not the default", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = home(t.dir);
  core.partners.add({ name: "小新" });
  taskOf(core, "p2", "t_p2", "scan the LLM papers");

  const w = core.waiters.arm({
    reason: "the scan comes back",
    taskId: "t_p2",
    check: { argv: ["cat", join(t.dir, "scan.out")], succeedWhen: { matches: "three" } },
    everyMs: 60_000,
  });
  writeFileSync(join(t.dir, "scan.out"), "three new\n");
  await core.waiters.look(w.waiterId);

  const looks = core.log.read({ stream: "task:t_p2", kinds: ["waiter_look"] });
  expect(looks.length).toBe(1);
  expect(looks[0]!.persona).toBe("p2");
  // The waiter itself is in the partner's conversation, and it is its own.
  expect(core.log.read({ stream: "channel:p2", kinds: ["waiter"] })[0]!.persona).toBe("p2");
});

test("a task state, a report's living message and the task's own system writes carry the task's partner", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = home(t.dir);
  core.partners.add({ name: "小新" });
  taskOf(core, "p2", "t_p2", "scan the LLM papers");

  core.tasks.setState("t_p2", "working", "hot");
  expect(core.log.read({ stream: "task:t_p2", kinds: ["task_state"] }).at(-1)!.persona).toBe("p2");

  core.log.append({
    persona: "p2",
    stream: "task:t_p2",
    origin: "task",
    kind: "report",
    body: { taskId: "t_p2", state: "done", summary: "Three papers worth your morning.", questions: [], evidence: [] },
  });
  await Bun.sleep(30);
  core.living.render();
  const living = core.log.read({ stream: "channel:p2", kinds: ["living_msg"] });
  expect(living.length).toBeGreaterThan(0);
  expect(living.every((e) => e.persona === "p2")).toBe(true);
});

test("a Keep's round carries the Keep's partner, learned from the Keep itself", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = home(t.dir);
  core.partners.add({ name: "小新" });

  // A Keep made in the second partner's conversation (keeps.ts stamps its persona).
  core.log.append({ stream: "keep:k_xin", origin: "system", kind: "keep", persona: "p2", body: { keepId: "k_xin", persona: "p2", title: "LLM 论文", said: "每天的论文", from: { kind: "routine", routineId: "r1" }, run: "fresh", wakes: [{ kind: "at", words: "eight" }], life: "on", createdAt: new Date().toISOString(), made: "keep_make" } as never });
  // A round written about it, without naming a persona: the router learns the Keep's owner.
  core.log.append({ stream: "keep:k_xin", origin: "system", kind: "keep_round", body: { keepId: "k_xin", round: "2026-11-30", line: "read three", woke: "at", spoke: "silent", state: "done" } });
  expect(core.log.read({ stream: "keep:k_xin", kinds: ["keep_round"] }).at(-1)!.persona).toBe("p2");
});

test("one partner, and the default's own task: nothing gains another partner's persona", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = home(t.dir);
  core.log.append({ stream: "task:t_def", origin: "partner", kind: "task_open", body: { taskId: "t_def", title: "Ship it", project: "", place: { kind: "none" }, harness: "codex", brief: "Ship it." } });
  core.tasks.setState("t_def", "working", "hot");
  expect(core.log.read({ stream: "task:t_def", kinds: ["task_state"] }).at(-1)!.persona).toBe("default");
  expect((core.log.read({ stream: "task:t_def", kinds: ["task_state"] }).at(-1)!.body as Bodies["task_state"]).taskId).toBe("t_def");
});
