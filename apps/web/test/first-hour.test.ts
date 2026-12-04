// The first hour on a bare computer (research/264), the web's half: the key card's door to the
// other way to think says the same as the Mac's (i18n/firstwords.go), and the first task this
// device sees finish live gets the first-result line once ever (never a replay, never a second).
import { expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";

test("the door and the first result's words, zh and en", () => {
  for (const lang of ["zh", "en"] as const)
    for (const k of ["key.agent.line", "key.agent.go", "firstresult.line", "firstresult.ok"]) expect(strings(lang).t(k)).not.toBe(k);
  expect(strings("zh").t("key.agent.go")).toBe("添一个 AI agent");
  expect(strings("en").t("firstresult.ok")).toBe("Got it");
});

const ev = (seq: number, kind: string, body: Record<string, unknown>) => ({ seq, ts: "2026-12-04T09:00:00.000Z", persona: "default", stream: "task", origin: "system", kind, body });

test("the first task done live says the line once; a replay or a second done never", async () => {
  const store = new Map<string, string>();
  const was = (globalThis as { localStorage?: unknown }).localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const { A } = await import("../src/app.ts");
  const head = A.S.headSeq;
  try {
    A.S.headSeq = 10;
    // A replay (at or under the head) is never the moment.
    A.S.apply({ t: "events", events: [ev(4, "task_open", { taskId: "t0", title: "old" }), ev(5, "task_state", { taskId: "t0", attention: "done" })] } as never);
    A.noteFirstResult([ev(5, "task_state", { taskId: "t0", attention: "done" })] as never);
    expect(A.firstDone).toBeUndefined();
    expect(store.size).toBe(0);
    // Live, but the Log already held a finished task: marked, never said.
    A.S.apply({ t: "events", events: [ev(11, "task_open", { taskId: "t1", title: "sort" }), ev(12, "task_state", { taskId: "t1", attention: "done" })] } as never);
    A.noteFirstResult([ev(12, "task_state", { taskId: "t1", attention: "done" })] as never);
    expect(A.firstDone).toBeUndefined();
    expect(store.size).toBe(1);
    // A fresh device whose first finished task arrives live: said, once.
    store.clear();
    A.S.tasks.delete("t0");
    A.noteFirstResult([ev(12, "task_state", { taskId: "t1", attention: "done" })] as never);
    expect(A.firstDone?.taskId).toBe("t1");
    A.firstDone = undefined;
    A.S.apply({ t: "events", events: [ev(13, "task_open", { taskId: "t2", title: "next" }), ev(14, "task_state", { taskId: "t2", attention: "done" })] } as never);
    A.noteFirstResult([ev(14, "task_state", { taskId: "t2", attention: "done" })] as never);
    expect(A.firstDone).toBeUndefined();
  } finally {
    A.S.headSeq = head;
    A.S.tasks.delete("t1");
    A.S.tasks.delete("t2");
    A.firstDone = undefined;
    (globalThis as { localStorage?: unknown }).localStorage = was;
  }
});
