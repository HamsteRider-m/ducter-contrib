// D-PENDING (native feel; D715, D543): a tap that sends a task action while the home is away is
// busy at once (D715), waits in memory for a short drop (D209: a blip still lands), and at D715's
// 15 s is let go: it is taken back out of the connection's outbox so it can never land late (D543:
// a merge half an hour later is not what was asked), the control is tappable again, and one toast
// says why: 还没连上 {home}。这一步不能晚点再发，连上后再点一次。 Never a 正在合进 main… that waits forever.
import { describe, expect, test } from "bun:test";
import type { ClientFrame } from "@ducter/protocol";
import { Acts } from "../src/acts.ts";
import { Connection } from "../src/conn.ts";
import { strings } from "../src/i18n.ts";

const conn = () =>
  new Connection(
    "ws://127.0.0.1:9/ws",
    () => "t",
    () => ({ t: "hello" }) as ClientFrame,
    () => {},
    () => {},
  );

describe("a tap while the home is away (native feel)", () => {
  test("the connection keeps a task action for a blip, and gives it back by its tap's id", () => {
    const c = conn();
    c.send({ t: "task_action", taskId: "nf-t1", action: "merge", clientId: "act-1" } as ClientFrame);
    c.send({ t: "task_action", taskId: "nf-t2", action: "drop", clientId: "act-2" } as ClientFrame);
    expect(c.pending).toBe(2);
    expect(c.unsend("act-1")).toBe(true);
    expect(c.pending).toBe(1);
    expect(c.unsend("act-1")).toBe(false);
    expect(c.unsend(undefined)).toBe(false);
  });

  test("the book keeps a released tap's id", () => {
    const acts = new Acts();
    const id = acts.begin("task:nf-t1:merge", 1000)!;
    expect(acts.sweep(1000 + 15_001, "No answer yet; try again.")).toEqual(["task:nf-t1:merge"]);
    expect(acts.idOf("task:nf-t1:merge")).toBe(id);
    expect(acts.idOf("task:none:merge")).toBeUndefined();
  });

  test("at the wait, an unsent merge is let go with the can't-send-later line, never sent late", async () => {
    const { A } = await import("../src/app.ts");
    A.L = strings("zh");
    const c = conn();
    A.conn = c;
    A.acts.clear();
    const send = A.send;
    delete (A as { send?: unknown }).send; // the prototype's: another file may have stubbed it
    const toasts: string[] = [];
    const toast = A.toast.bind(A);
    A.toast = ((s: string) => void toasts.push(s)) as typeof A.toast;
    A.S.tasks.set("nf-t1", { id: "nf-t1", sends: [] } as never);
    try {
      A.taskAction("nf-t1", "merge");
      expect(A.acting("task:nf-t1:merge")).toBe(true);
      expect(A.S.tasks.get("nf-t1")!.acting).toBe("merge");
      expect(c.pending).toBe(1);
      // 15 s with no link: the sweep's repaint.
      const realNow = Date.now;
      Date.now = () => realNow() + 15_100;
      try {
        A.changed();
      } finally {
        Date.now = realNow;
      }
      expect(c.pending).toBe(0);
      expect(A.acting("task:nf-t1:merge")).toBe(false);
      expect(A.S.tasks.get("nf-t1")!.acting).toBeUndefined();
      expect(toasts.some((s) => s.startsWith("还没连上") && s.includes("连上后再点一次"))).toBe(true);
    } finally {
      A.toast = toast;
      if (send !== A.send) A.send = send;
      A.conn = undefined;
      A.S.tasks.delete("nf-t1");
      A.acts.clear();
    }
  });

  test("a tap the socket did write waits for its answer: the gentle line, and nothing is taken back", async () => {
    const { A } = await import("../src/app.ts");
    A.L = strings("en");
    const c = conn();
    A.conn = c;
    A.acts.clear();
    const send = A.send;
    delete (A as { send?: unknown }).send; // the prototype's: another file may have stubbed it
    const toasts: string[] = [];
    const toast = A.toast.bind(A);
    A.toast = ((s: string) => void toasts.push(s)) as typeof A.toast;
    A.S.tasks.set("nf-t2", { id: "nf-t2", sends: [] } as never);
    try {
      A.taskAction("nf-t2", "drop");
      c.unsend(A.acts.idOf("task:nf-t2:drop")); // as if it went out on an open socket
      const realNow = Date.now;
      Date.now = () => realNow() + 15_100;
      try {
        A.changed();
      } finally {
        Date.now = realNow;
      }
      expect(A.actErr("task:nf-t2:drop")).toBe(strings("en").t("act.timeout"));
      expect(toasts).toEqual([]);
    } finally {
      A.toast = toast;
      if (send !== A.send) A.send = send;
      A.conn = undefined;
      A.S.tasks.delete("nf-t2");
      A.acts.clear();
    }
  });
});
