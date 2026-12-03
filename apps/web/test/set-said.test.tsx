// D-PENDING: 说一声就改. The line under the partner's reply after a setting said in the chat: under the
// last reply to that message, only until the person speaks again; Undo sends setting_undo; a taken-back
// line says so alone; the look is this device's own tap; a sign-in opens its row in Settings.
import { describe, expect, test } from "bun:test";
import type { Bodies, LogEvent } from "@ducter/protocol";
import { strings } from "../src/i18n.ts";
import { setFindWords } from "../src/i18n-setfind.ts";

type V = { type: unknown; props: { children?: unknown; onClick?: () => void; class?: string } } | string | number | null | undefined | boolean | V[];
const flat = (v: V): string => (v == null || typeof v === "boolean" ? "" : typeof v === "string" || typeof v === "number" ? String(v) : Array.isArray(v) ? v.map(flat).join("|") : flat(v.props.children as V));
const buttons = (v: V, out: { text: string; onClick: () => void }[] = []) => {
  if (Array.isArray(v)) v.forEach((x) => buttons(x, out));
  else if (v && typeof v === "object") {
    if (v.type === "button") out.push({ text: flat(v), onClick: v.props.onClick! });
    buttons(v.props.children as V, out);
  }
  return out;
};

const ev = (seq: number, kind: string, body: unknown, origin = "partner"): LogEvent => ({ seq, ts: new Date(0).toISOString(), stream: "channel", origin, kind, body }) as LogEvent;

describe("the setting line", () => {
  test("zh and en name the same keys", () => {
    const zh = Object.keys(setFindWords.zh).filter((k) => k.startsWith("setsaid."));
    expect(zh.length).toBe(10);
    expect(Object.keys(setFindWords.en).filter((k) => k.startsWith("setsaid.")).sort()).toEqual(zh.sort());
  });

  test("under the reply while fresh, with Undo; taken back it says so alone; gone once the person speaks", async () => {
    const { A } = await import("../src/app.ts");
    const { SetLine, setLinesFor } = await import("../src/set-said.tsx");
    A.L = strings("zh");
    const sent: unknown[] = [];
    const send = A.send;
    (A as any).send = (f: unknown) => sent.push(f);
    try {
      A.settings = { notify: true, quiet: { start: "23:00", end: "08:00", tz: "Asia/Shanghai" } } as any;
      A.S.applyEvent(ev(10, "user_msg", { text: "晚上 11 点到早上 8 点别吵我" }, "user"));
      A.S.applyEvent(ev(11, "setting_said", { id: "quiet", did: "set", replyTo: 10, undo: { quiet: null } } satisfies Bodies["setting_said"]));
      A.S.applyEvent(ev(12, "ai_msg", { text: "好，23:00 到 08:00 我不吵你。", replyTo: 10 }));
      const reply = A.S.channel.find((e) => e.ai?.replyTo === 10)!;
      const ls = setLinesFor(reply);
      expect(ls.map((l) => l.seq)).toEqual([11]);
      const v = SetLine({ n: ls[0]! }) as V;
      expect(flat(v)).toContain("改好了「免打扰」");
      expect(flat(v)).toContain("23:00 到 08:00");
      const [undo] = buttons(v);
      expect(undo!.text).toBe("撤销");
      undo!.onClick();
      expect(sent).toEqual([{ t: "setting_undo", seq: 11 }]);
      A.S.applyEvent(ev(13, "setting_said", { id: "quiet", did: "undone", of: 11, replyTo: 10 }, "user"));
      const after = SetLine({ n: ls[0]! }) as V;
      expect(flat(after)).toBe("改回去了「免打扰」");
      expect(buttons(after)).toEqual([]);
      A.S.applyEvent(ev(14, "user_msg", { text: "谢谢" }, "user"));
      expect(setLinesFor(reply)).toEqual([]);
    } finally {
      (A as any).send = send;
    }
  });

  test("the look: this device's own tap; a chat app: opened in Settings", async () => {
    const { A } = await import("../src/app.ts");
    const { SetLine } = await import("../src/set-said.tsx");
    A.L = strings("en");
    const dark = SetLine({ n: { seq: 21, id: "theme", did: "device", to: "dark" } }) as V;
    expect(flat(dark)).toContain("“Light and dark” is per device");
    expect(buttons(dark).map((b) => b.text)).toEqual(["Make this one dark"]);
    const tg = SetLine({ n: { seq: 22, id: "telegram", did: "where" } }) as V;
    expect(flat(tg)).toContain("“Telegram” is yours to set up");
    expect(buttons(tg).map((b) => b.text)).toEqual(["Open in Settings"]);
  });
});

describe("the floor's card", () => {
  test("Go says the action whole: 打开 Agent 通信, never a bare 好", async () => {
    const { goLabel } = await import("../src/views.tsx");
    const d = { decisionId: "d_1", question: "让你的其他 agent 通过 Nowledge Bridge 找到我？", goLabel: "打开 Agent 通信", defaultOption: "hold", reversible: false, setting: { id: "peers", patch: { peers: { reach: "own" } } } } as any;
    expect(goLabel(d)).toBe("打开 Agent 通信");
  });
});
