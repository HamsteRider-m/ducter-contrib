// Regression tests for multi-partner cross-talk and stuck pending media:
// 1. An async image upload finishing after a partner switch keeps its original target persona
//    (both on the wire and in the outbox) instead of routing into the newly shown partner.
// 2. Composer staged attachments (picks) and mention refs are isolated per partner across switches.
// 3. A stale welcome (and its trailing partners/events frames) from an earlier hello never clears
//    switchTo, never wipes state, and never leaks the old partner's conversation or glance cache
//    into the newly selected partner.
// 4. A same-socket partner switch preserves p.media on restored outbox pending messages.
import { afterAll, describe, expect, test } from "bun:test";
import type { ClientFrame, LogEvent, ServerFrame } from "@ducter/protocol";
import { strings } from "../src/i18n.ts";
import { memoryStore, Outbox } from "../src/outbox.ts";
import type { Pic } from "../src/media-up.ts";

const talk = (tag: string, from: number, n: number): LogEvent[] =>
  Array.from({ length: n }, (_, i) => [
    { seq: from + 2 * i, ts: new Date(Date.UTC(2026, 11, 2, 9, i)).toISOString(), persona: "default", stream: "channel", origin: "user", kind: "user_msg", body: { text: `${tag} 问 ${i}` } },
    { seq: from + 2 * i + 1, ts: new Date(Date.UTC(2026, 11, 2, 9, i)).toISOString(), persona: "default", stream: "channel", origin: "partner", kind: "ai_msg", body: { text: `${tag} 答 ${i}`, replyTo: from + 2 * i } },
  ]).flat() as LogEvent[];

const partners = [
  { id: "default", name: "Default", look: "sand" as const },
  { id: "p2", name: "Health", look: "sage" as const },
  { id: "p3", name: "Research", look: "sky" as const },
];

async function rig() {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const sent: ClientFrame[] = [];
  let hellos = 0;
  const priv = A as unknown as { convs: Map<string, unknown>; peeked: Set<string>; switchTo?: string; switchSameSock: boolean; lifted: (() => void)[] };
  delete (A as unknown as { send?: unknown }).send;
  priv.convs = new Map();
  priv.peeked = new Set();
  priv.switchTo = undefined;
  priv.switchSameSock = false;
  priv.lifted = [];
  A.S = new Store();
  A.L = strings("zh");
  A.partnerShown = "default";
  A.status = "connected";
  A.pending = [];
  A.picks.clear();
  A.refsFor.clear();
  A.outbox = new Outbox(memoryStore());
  // The socket as Connection keeps it (#382): each hello said owes one welcome, answered in order.
  const conn = { helloOwed: 0, send: (f: ClientFrame) => sent.push(f), rehello: () => (hellos++, conn.helloOwed++) };
  (A as unknown as { conn: object }).conn = conn;
  await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 900 } as ServerFrame);
  A.receive({ t: "partners", partners, shown: "default" } as unknown as ServerFrame);
  A.receive({ t: "events", events: talk("默认", 100, 3) } as ServerFrame);
  A.receive({ t: "on_hand", onHand: { tasks: [], counts: { needs_you: 0, working: 0, waiting: 0, done_today: 0 }, waiters: [], missed: [] } } as unknown as ServerFrame);
  return { A, sent, hellos: () => hellos, priv, conn };
}

afterAll(async () => {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const priv = A as unknown as { convs: Map<string, unknown>; switchTo?: string; switchSameSock: boolean; lifted: (() => void)[] };
  priv.convs = new Map();
  priv.switchTo = undefined;
  priv.switchSameSock = false;
  priv.lifted = [];
  A.partners = undefined;
  A.partnerShown = "default";
  A.S = new Store();
  A.pending = [];
  A.picks.clear();
  A.refsFor.clear();
  A.draft = "";
  (A as unknown as { conn?: object }).conn = undefined;
});

/** A frame as Connection.take hands it on: a welcome first pays one hello owed. */
async function hear(f: ServerFrame) {
  const { A } = await import("../src/app.ts");
  const conn = (A as unknown as { conn?: { helloOwed: number } }).conn;
  if (f.t === "welcome" && conn) conn.helloOwed = Math.max(0, conn.helloOwed - 1);
  A.receive(f);
}

function fakePic(key: string, state: Pic["state"] = "uploading"): Pic {
  return {
    key,
    kind: "picture",
    name: `${key}.jpg`,
    local: `blob:${key}`,
    w: 800,
    h: 600,
    state,
    progress: state === "done" ? 1 : 0.4,
    file: new File([new Uint8Array([1, 2, 3])], `${key}.jpg`, { type: "image/jpeg" }),
    ...(state === "done" ? { ref: { id: `ref_${key}`, mime: "image/jpeg", bytes: 3, w: 800, h: 600, k: "k" } } : {}),
  };
}

describe("multi-partner isolation & switch race", () => {
  test("image-only message whose upload finishes after switching partners still targets original persona", async () => {
    const { A, sent, priv } = await rig();
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 900 } as ServerFrame);
    A.receive({ t: "events", events: talk("健康", 200, 2) } as ServerFrame);

    // Pick a photo in p2 that is still uploading when Send is tapped.
    const pic = fakePic("m1", "uploading");
    A.picks.set("", [pic]);
    expect(A.sendMessage("")).toBe(true);
    expect(A.pending).toHaveLength(1);
    const cid = A.pending[0]!.clientId;

    // User switches to p3 before the upload finishes.
    A.switchPartner("p3");
    await hear({ t: "welcome", persona: "p3", personaName: "Research", headSeq: 900 } as ServerFrame);
    expect(A.S.persona).toBe("p3");

    // Upload completes now while p3 is shown.
    pic.state = "done";
    pic.progress = 1;
    pic.ref = { id: "media_p2_img", mime: "image/jpeg", bytes: 1234, w: 800, h: 600, k: "k1" };
    for (const fn of priv.lifted.splice(0)) fn();

    // The send frame and outbox entry MUST target p2, never p3.
    const sendFrame = sent.find((f) => f.t === "send" && f.clientId === cid) as Extract<ClientFrame, { t: "send" }> | undefined;
    expect(sendFrame).toBeDefined();
    expect(sendFrame!.persona).toBe("p2");
    expect(sendFrame!.media).toEqual(["media_p2_img"]);
    const outItem = A.outbox.items.find((i) => i.kind === "send" && i.clientId === cid);
    expect(outItem && outItem.kind === "send" ? outItem.persona : undefined).toBe("p2");

    // Switching back to p2 and receiving the echo clears pending and thinking().
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 901 } as ServerFrame);
    A.receive({
      t: "events",
      events: [{ seq: 901, ts: "2026-12-02T09:23:14.000Z", persona: "p2", stream: "channel", origin: "user", kind: "user_msg", body: { text: "", clientId: cid, media: [pic.ref] } }],
    } as ServerFrame);
    A.rows();
    expect(A.pending).toHaveLength(0);
    expect(A.thinking()).toBe(false);
    expect(A.outbox.items.some((i) => i.kind === "send" && i.clientId === cid)).toBe(false);
  });

  test("staged composer attachments (picks) are isolated per partner across switches", async () => {
    const { A } = await rig();
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 900 } as ServerFrame);

    const pic = fakePic("m_staged", "done");
    A.picks.set("", [pic]);
    expect(A.picks.get("")).toHaveLength(1);

    // Switch to default: p2's staged photo must not leak into default's composer.
    A.switchPartner("default");
    expect(A.picks.get("")).toBeUndefined();

    // Switch back to p2: staged photo returns intact.
    A.switchPartner("p2");
    expect(A.picks.get("")?.map((p) => p.key)).toEqual(["m_staged"]);
  });

  test("stale welcome and trailing events from previous partner never leak into switched partner", async () => {
    const { A, conn } = await rig();
    // Visit p2 first so both default and p2 have distinct histories.
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 900 } as ServerFrame);
    A.receive({ t: "events", events: talk("健康", 300, 2) } as ServerFrame);

    // Now switch back to default while a stale hello response for p2 is still in flight
    // (e.g. from mobile app resume / reconnect right before tapping Default).
    conn.helloOwed++; // the resume's hello for p2, not answered yet
    A.switchPartner("default");
    expect(A.S.persona).toBe("default");
    expect(A.S.personaName).toBe("Default");

    // Stale frames from the earlier p2 hello arrive before default's welcome.
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 910 } as ServerFrame);
    A.receive({ t: "partners", partners, shown: "p2" } as unknown as ServerFrame);
    A.receive({ t: "events", events: talk("串台消息", 905, 2) } as ServerFrame);
    A.receive({ t: "activity", activity: { step: "thinking", since: 1, stepSince: 1 } } as ServerFrame);

    // None of p2's stale frames may overwrite Default's name, messages, or activity.
    expect(A.S.persona).toBe("default");
    expect(A.S.personaName).toBe("Default");
    expect(A.S.activity).toBeUndefined();
    const textsBefore = A.rows().rows.map((r) => r.user?.text ?? r.ai?.text ?? "");
    expect(textsBefore.some((t) => t.includes("串台消息"))).toBe(false);
    expect(textsBefore.some((t) => t.includes("默认"))).toBe(true);

    // Now default's real welcome + delta events arrive and settle normally.
    await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 920 } as ServerFrame);
    A.receive({ t: "events", events: talk("默认新增", 915, 1) } as ServerFrame);
    const textsAfter = A.rows().rows.map((r) => r.user?.text ?? r.ai?.text ?? "");
    expect(textsAfter.some((t) => t.includes("串台消息"))).toBe(false);
    expect(textsAfter.some((t) => t.includes("默认新增"))).toBe(true);
  });

  test("same-socket switch welcome preserves media ids on restored outbox pending sends", async () => {
    const { A, sent } = await rig();
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 900 } as ServerFrame);
    A.switchPartner("default");
    await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 900 } as ServerFrame);

    // Simulate an image-only send restored from IndexedDB outbox for p2 (has media[], no pics[]).
    A.outbox.put({ kind: "send", device: "local", persona: "p2", clientId: "p_restored_img", text: "", media: ["media_only_1"], at: Date.now() });
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 900 } as ServerFrame);

    const resent = sent.find((f) => f.t === "send" && f.clientId === "p_restored_img") as Extract<ClientFrame, { t: "send" }> | undefined;
    expect(resent).toBeDefined();
    expect(resent!.persona).toBe("p2");
    expect(resent!.media).toEqual(["media_only_1"]);
  });

  // #382, the escort's: a welcome is matched to its hello by order, not by the partner it names.
  test("switching default, p3, p2 before any welcome: only the last welcome is the answer; nothing held is lost", async () => {
    const { A, sent } = await rig();
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 900 } as ServerFrame);
    A.receive({ t: "events", events: talk("健康", 300, 2) } as ServerFrame);
    A.sendWords("还在吗"); // not echoed yet: it waits in p2's pending
    const cid = A.pending[0]!.clientId;

    // Three quick taps over a slow link: three hellos out, none answered yet.
    A.switchPartner("default");
    A.switchPartner("p3");
    A.switchPartner("p2");
    expect(A.pending.map((p) => p.clientId)).toEqual([cid]);

    // The answers come in order: default's and p3's are for conversations no longer asked for.
    await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 930 } as ServerFrame);
    A.receive({ t: "events", events: talk("默认迟到", 925, 1) } as ServerFrame);
    await hear({ t: "welcome", persona: "p3", personaName: "Research", headSeq: 930 } as ServerFrame);
    A.receive({ t: "events", events: talk("研究迟到", 927, 1) } as ServerFrame);
    expect(A.S.persona).toBe("p2");
    expect(A.pending.map((p) => p.clientId)).toEqual([cid]);
    sent.length = 0;
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 930 } as ServerFrame);

    const texts = A.rows().rows.map((r) => r.user?.text ?? r.ai?.text ?? "");
    expect(texts.some((t) => t.includes("健康"))).toBe(true);
    expect(texts.some((t) => t.includes("迟到"))).toBe(false);
    // p2's unsent words go again, to p2; the default's conversation is still held for a switch back.
    expect(A.pending.map((p) => p.clientId)).toEqual([cid]);
    const again = sent.find((f) => f.t === "send" && f.clientId === cid) as Extract<ClientFrame, { t: "send" }> | undefined;
    expect(again?.persona).toBe("p2");
    A.switchPartner("default");
    expect(A.rows().rows.some((r) => (r.user?.text ?? r.ai?.text ?? "").includes("默认"))).toBe(true);
  });

  test("p2 then p3 then p2 again before any welcome: p2's first welcome is not the answer", async () => {
    const { A } = await rig();
    A.switchPartner("p2");
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 900 } as ServerFrame);
    A.receive({ t: "events", events: talk("健康", 300, 2) } as ServerFrame);
    A.sendWords("还在吗");
    const cid = A.pending[0]!.clientId;
    A.switchPartner("default");
    A.switchPartner("p2");
    A.switchPartner("default");
    A.switchPartner("p2");
    // The first answer names p2 too, but three more hellos are owed: it must not end the switch.
    await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 930 } as ServerFrame);
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 930 } as ServerFrame);
    await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 930 } as ServerFrame);
    A.receive({ t: "events", events: talk("默认迟到", 925, 1) } as ServerFrame);
    expect(A.S.persona).toBe("p2");
    expect(A.pending.map((p) => p.clientId)).toEqual([cid]);
    await hear({ t: "welcome", persona: "p2", personaName: "Health", headSeq: 930 } as ServerFrame);
    expect(A.pending.map((p) => p.clientId)).toEqual([cid]);
    expect(A.rows().rows.some((r) => (r.user?.text ?? r.ai?.text ?? "").includes("迟到"))).toBe(false);
  });

  test("a partner removed before its switch is answered: the home's default welcome is the answer, never waited past", async () => {
    const { A, conn } = await rig();
    A.switchPartner("p2");
    // p2 was removed on another device; the home answers this hello with the default's.
    await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 950 } as ServerFrame);
    A.receive({ t: "partners", partners: partners.filter((p) => p.id !== "p2"), shown: "default" } as unknown as ServerFrame);
    A.receive({ t: "events", events: talk("默认", 100, 3) } as ServerFrame);
    // Whatever hello the page said again to settle it is answered too.
    for (let i = 0; i < 4 && conn.helloOwed > 0; i++) {
      await hear({ t: "welcome", persona: "default", personaName: "Default", headSeq: 950 } as ServerFrame);
      A.receive({ t: "events", events: talk("默认", 100, 3) } as ServerFrame);
    }
    expect(conn.helloOwed).toBe(0);
    expect((A as unknown as { switchTo?: string }).switchTo).toBeUndefined();
    expect(A.S.persona).toBe("default");
    expect(A.partnerShown).toBe("default");
    expect(A.rows().rows.some((r) => (r.user?.text ?? r.ai?.text ?? "").includes("默认"))).toBe(true);
  });
});

describe("the socket counts its hellos (#382)", () => {
  test("each hello said owes one welcome; never below none", async () => {
    const { Connection } = await import("../src/conn.ts");
    const made: FakeWs[] = [];
    class FakeWs {
      static OPEN = 1;
      readyState = 0;
      sent: string[] = [];
      binaryType = "";
      onopen?: () => void;
      onmessage?: (m: { data: string }) => void;
      onclose?: () => void;
      constructor() {
        made.push(this);
      }
      send(s: string) {
        this.sent.push(s);
      }
      close() {}
    }
    const real = globalThis.WebSocket;
    (globalThis as { WebSocket: unknown }).WebSocket = FakeWs;
    const frames: string[] = [];
    try {
      const c = new Connection("ws://127.0.0.1:9/ws", () => undefined, () => ({ t: "hello" }) as ClientFrame, (f) => void frames.push(f.t), () => {});
      c.start();
      const ws = made[0]!;
      ws.readyState = 1;
      ws.onopen!();
      expect(c.helloOwed).toBe(1);
      c.rehello();
      c.rehello();
      expect(c.helloOwed).toBe(3);
      expect(ws.sent.filter((s) => s.includes('"hello"'))).toHaveLength(3);
      const welcome = JSON.stringify({ t: "welcome", persona: "default", personaName: "D", headSeq: 1 });
      ws.onmessage!({ data: welcome });
      expect(c.helloOwed).toBe(2);
      ws.onmessage!({ data: welcome });
      ws.onmessage!({ data: welcome });
      expect(c.helloOwed).toBe(0);
      ws.onmessage!({ data: welcome });
      expect(c.helloOwed).toBe(0);
      expect(frames.filter((t) => t === "welcome")).toHaveLength(4);
      c.stop();
    } finally {
      (globalThis as { WebSocket: unknown }).WebSocket = real;
    }
  });
});
