// D709: the quiet 记下了 / 想起了 line reaches every window of the one conversation — once per
// reply, and never ringing the person's phone a second time. Per surface:
//  - Telegram: one separate message with disable_notification;
//  - Slack and Feishu / Lark: appended to the reply by an edit, while the reply is still fresh;
//  - WeChat, DingTalk, WeCom: folded into the reply's own text when the event is known before the
//    reply starts (a recall, same synchronous batch) — a save at the turn's end arrives too late
//    there and is skipped.
import { afterEach, describe, expect, test } from "bun:test";
import type { Bodies, ChannelKind } from "@ducter/protocol";
import { channelRig, PERSON, waitFor } from "./channels-rig.ts";
import { SCANNER } from "./fake-wechat.ts";

type Rig = ReturnType<typeof channelRig>;
let rig: Rig | undefined;
afterEach(() => {
  rig?.stop();
  rig = undefined;
});

const KINDS: ChannelKind[] = ["telegram", "slack", "feishu", "dingtalk", "wecom", "wechat"];
/** "edit" surfaces: the line must arrive as an edit, never a second message. */
const EDITS = ["slack", "feishu"];
/** "silent" surfaces: one separate silent message. */
const SILENT = ["telegram"];
/** "fold" surfaces: the line must be inside the reply's own words. */
const FOLDS = ["dingtalk", "wecom", "wechat"];

function inbound(r: Rig, kind: ChannelKind, text: string): string {
  switch (kind) {
    case "telegram":
      return r.tg.says(PERSON, text);
    case "slack":
      return r.sl.says("UWEY", text);
    case "feishu":
      return r.fs.says("ou_wey", text);
    case "dingtalk":
      return r.dt.says("st_wey", text);
    case "wecom":
      return r.wc.says("u_wey", text);
    case "wechat":
      return r.wx.says(SCANNER, text);
  }
}

/** The reply message bodies on that surface, newest last. */
function posts(r: Rig, kind: ChannelKind): { text: string; silent?: boolean; link?: string }[] {
  switch (kind) {
    case "telegram":
      return r.tg.sent("sendMessage").map((m) => ({ text: String(m.text ?? ""), silent: m.disable_notification === true, ...(m.entities ? { link: JSON.stringify(m.entities) } : {}) }));
    case "slack":
      return r.sl.sent("chat.postMessage").map((m) => ({ text: String(m.text ?? "") }));
    case "feishu":
      return r.fs.sends().map((b) => ({ text: String((JSON.parse(String(b.content)) as { text?: string }).text ?? "") }));
    case "dingtalk":
      return r.dt.sends().map((b) => ({ text: String((JSON.parse(String(b.msgParam)) as { content?: string }).content ?? "") }));
    case "wecom":
      return r.wc.sends().map((x) => ({ text: String(x.body?.markdown?.content ?? "") }));
    case "wechat":
      return r.wx.texts().map((text) => ({ text }));
  }
}

/** The bodies of edits made on an edit surface, newest last. */
function edits(r: Rig, kind: ChannelKind): string[] {
  switch (kind) {
    case "slack":
      return r.sl.sent("chat.update").map((m) => String(m.text ?? ""));
    case "feishu":
      return r.fs.edits().map((b) => String((JSON.parse(String(b.content)) as { text?: string }).text ?? ""));
    default:
      return [];
  }
}

/** The words that surface has sent so far, including edits' results, joined. */
function allWords(r: Rig, kind: ChannelKind): string[] {
  return kind === "slack" || kind === "feishu" ? [...posts(r, kind).map((p) => p.text), ...edits(r, kind)] : posts(r, kind).map((p) => p.text);
}

/**
 * The person's words arrive and the partner's reply is logged. `after` runs synchronously right
 * after the reply is appended — exactly as the partner appends a memory_recalled — so a surface
 * that folds the line into the reply sees it before the reply's send starts (one microtask later).
 */
async function turn(r: Rig, kind: ChannelKind, reply: string, after?: (ai: number, user: number) => void): Promise<{ u: { seq: number }; ai: { seq: number } }> {
  inbound(r, kind, "记一下周五发周报");
  const u = await waitFor(() => r.userMsgs().find((x) => x.via === kind && x.text === "记一下周五发周报"));
  const ai = r.say(reply, u.seq);
  if (after) after(ai.seq, u.seq);
  return { u, ai };
}

const recalled = (ai: number, user: number): Bodies["memory_recalled"] => ({ memoryId: "m-1", title: "周报每周五下午发", by: "said", date: "2026-11-10", aboutSeq: ai, replyTo: user });
const LINE = "想起了你 11 月 10 日 说的";
const NOTE = "记下了「周报每周五下午发」";

describe("the memory line in every chat app", () => {
  for (const kind of KINDS) {
    test(`${kind}: a recall is one line, by the surface's own way, never a second ring`, async () => {
      rig = channelRig({ openUrl: "https://home.test" });
      await rig.linked(kind);
      await turn(rig, kind, "好，周五下午发周报。", (ai, u) => rig!.log.append({ stream: "channel", origin: "partner", kind: "memory_recalled", body: recalled(ai, u) }));

      if (SILENT.includes(kind)) {
        // One separate message, silent; the reply itself is untouched.
        const line = await waitFor(() => rig!.tg.sent("sendMessage").find((m) => String(m.text).includes(LINE)));
        expect(line.disable_notification).toBe(true);
        expect(JSON.stringify(line.entities ?? []).includes("https://home.test/#settings=memory")).toBe(true);
        expect(rig!.tg.sent("editMessageText").length).toBe(0);
      } else if (EDITS.includes(kind)) {
        // The reply is edited in place; no second message.
        await waitFor(() => posts(rig!, kind).some((p) => p.text.includes("周五下午发周报")));
        const before = posts(rig!, kind).length;
        const edited = await waitFor(() => edits(rig!, kind).find((t) => t.includes(LINE)));
        expect(edited).toContain("周五下午发周报");
        if (kind === "slack") expect(edited).toContain("<https://home.test/#settings=memory|");
        else expect(edited).not.toContain("https://home.test/"); // Feishu: plain words, no link
        expect(posts(rig!, kind).length).toBe(before);
      } else {
        // Folded into the reply's own words: one message, with the line inside, plain.
        const list = await waitFor<(typeof posts)[0][] | undefined>(() => (posts(rig!, kind).some((p) => p.text.includes("周五下午发周报")) ? posts(rig!, kind) : undefined));
        const reply = list!.find((p) => p.text.includes("周五下午发周报"))!;
        expect(reply.text).toContain(`好，周五下午发周报。\n\n${LINE}`);
        expect(reply!.text).not.toContain("[");
        expect(posts(rig!, kind).filter((p) => p.text.includes("周报") || p.text.includes(LINE)).length).toBe(1);
      }
      await rig.hub.idle();
      expect(allWords(rig, kind).filter((w) => w.includes(LINE)).length).toBe(1);
    });

    test(`${kind}: a save at the turn's end is one line; fold surfaces skip it (too late, no second ring)`, async () => {
      rig = channelRig({ openUrl: "https://home.test" });
      await rig.linked(kind);
      const { u } = await turn(rig, kind, "好，我记着。");
      // The reply is really out before the turn's save lands (that is the turn's end).
      await waitFor(() => posts(rig!, kind).some((p) => p.text.includes("我记着")));
      rig.log.append({ stream: "channel", origin: "partner", kind: "memory_noted", body: { title: "周报每周五下午发", memoryId: "m-1", replyTo: u.seq } });

      if (SILENT.includes(kind)) {
        const line = await waitFor(() => rig!.tg.sent("sendMessage").find((m) => String(m.text).includes(NOTE)));
        expect(line.disable_notification).toBe(true);
      } else if (EDITS.includes(kind)) {
        const edited = await waitFor(() => edits(rig!, kind).find((t) => t.includes(NOTE)));
        expect(edited).toContain("我记着");
      } else {
        // Too late: the line cannot be folded and no second message may ring.
        await rig.hub.idle();
        await new Promise((r) => setTimeout(r, 30));
        expect(posts(rig!, kind).some((p) => p.text.includes(NOTE))).toBe(false);
        expect(allWords(rig, kind).some((w) => w.includes(NOTE))).toBe(false);
      }
      expect(allWords(rig, kind).filter((w) => w.includes(NOTE)).length).toBe(FOLDS.includes(kind) ? 0 : 1);
    });

    test(`${kind}: one line per reply, whichever came first`, async () => {
      rig = channelRig({ openUrl: "https://home.test" });
      await rig.linked(kind);
      const { u } = await turn(rig, kind, "好，我记着。", (ai, user) => rig!.log.append({ stream: "channel", origin: "partner", kind: "memory_recalled", body: recalled(ai, user) }));
      await waitFor(() => allWords(rig!, kind).some((w) => w.includes(LINE)));
      // The turn's save lands on the same reply: not a second line.
      rig.log.append({ stream: "channel", origin: "partner", kind: "memory_noted", body: { title: "周报每周五下午发", memoryId: "m-1", replyTo: u.seq } });
      await rig.hub.idle();
      await new Promise((r) => setTimeout(r, 30));
      expect(allWords(rig, kind).filter((w) => w.includes(LINE) || w.includes(NOTE)).length).toBe(1);
    });

    test(`${kind}: a save waiting for Mem is not said as saved`, async () => {
      rig = channelRig({ openUrl: "https://home.test" });
      await rig.linked(kind);
      const { u } = await turn(rig, kind, "好，我记着。");
      await waitFor(() => posts(rig!, kind).some((p) => p.text.includes("我记着")));
      rig.log.append({ stream: "channel", origin: "partner", kind: "memory_noted", body: { title: "周报每周五下午发", waiting: "k-1", replyTo: u.seq } });
      await rig.hub.idle();
      await new Promise((r) => setTimeout(r, 30));
      expect(allWords(rig, kind).some((w) => w.includes("记下了") || w.includes("等 Nowledge Mem"))).toBe(false);
    });

    test(`${kind}: nothing saved or recalled, no line`, async () => {
      rig = channelRig({ openUrl: "https://home.test" });
      await rig.linked(kind);
      await turn(rig, kind, "好，周五下午发。");
      await rig.hub.idle();
      await new Promise((r) => setTimeout(r, 30));
      expect(allWords(rig, kind).some((w) => w.includes("记下了") || w.includes("想起了"))).toBe(false);
    });
  }
});

describe("the memory line's freshness on edit surfaces (D709)", () => {
  test("Slack: an edit past the window is skipped, never a second message", async () => {
    rig = channelRig({ openUrl: "https://home.test" });
    const { clock } = rig;
    await rig.linked("slack");
    const { u } = await turn(rig, "slack", "好，我记着。");
    await waitFor(() => rig!.sl.sent("chat.postMessage").some((m) => String(m.text).includes("我记着")));
    clock.advance(3 * 60_000); // past MEM_EDIT_WINDOW_MS
    rig.log.append({ stream: "channel", origin: "partner", kind: "memory_noted", body: { title: "周报每周五下午发", memoryId: "m-1", replyTo: u.seq } });
    await rig.hub.idle();
    await new Promise((r) => setTimeout(r, 50));
    expect(rig.sl.sent("chat.update").some((m) => String(m.text).includes("记下了"))).toBe(false);
    expect(rig.sl.sent("chat.postMessage").some((m) => String(m.text).includes("记下了"))).toBe(false);
  });

  test("WeChat: a reply that cannot take the line in one message drops the line, never a split", async () => {
    rig = channelRig({ openUrl: "https://home.test" });
    await rig.linked("wechat");
    // WeChat's maxText is 4000 and say() keeps 64 units of headroom: 3930 fits alone, but with
    // the line it would split into a second message (a second ring), so the fold is skipped.
    const long = "好".repeat(3930);
    await turn(rig, "wechat", long, (ai, u) => rig!.log.append({ stream: "channel", origin: "partner", kind: "memory_recalled", body: recalled(ai, u) }));
    const replies = await waitFor(() => {
      const all = rig!.wx.texts().filter((t) => t.startsWith("好好好"));
      return all.length ? all : undefined;
    });
    expect(replies.length).toBe(1);
    expect(replies[0]).not.toContain("想起了");
    await rig.hub.idle();
  });

  test("English: Telegram gets the same words in English, still silent", async () => {
    rig = channelRig({ openUrl: "https://home.test", zh: false });
    await rig.linked("telegram");
    await turn(rig, "telegram", "Done; it's every Friday afternoon.", (ai, u) => rig!.log.append({ stream: "channel", origin: "partner", kind: "memory_recalled", body: { ...recalled(ai, u), title: "Weekly report" } }));
    const line = await waitFor(() => rig!.tg.sent("sendMessage").find((m) => String(m.text).includes("Remembered from what you said on Nov 10")));
    expect(line.disable_notification).toBe(true);
    await rig.hub.idle();
  });
});
