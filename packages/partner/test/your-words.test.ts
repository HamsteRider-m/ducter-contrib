// D733: the person's own words across a fresh session (the re-cut seed). Every user line
// before the verbatim window rides in a code-built <your_words> block, verbatim and oldest first;
// anchors and kept rules never yield, and past 16K the oldest other lines go first.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLog } from "../../core/src/log.ts";
import { createPartner, redactSecrets } from "../src/partner.ts";
import { renderHistoryLine, renderProjection, renderYourWords, YOUR_WORDS_CAP } from "../src/render.ts";
import { estTokens } from "../src/spine/digest.ts";
import { earlierUserWords, fillTrimmed, keptWords, trimLine, wordLine, YOUR_WORDS_LINE_CHARS, YOUR_WORDS_SHORT_CHARS, YOUR_WORDS_TAIL_CHARS } from "../src/your-words.ts";
import { FakeClock, fakeCore, fakeRunner } from "./fakes.ts";
import { memorySpineStore } from "../src/spine/spine.ts";

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "ducter-yourwords-"));
  dirs.push(d);
  return d;
};

function setup(seed: (fc: ReturnType<typeof fakeCore>, clock: FakeClock) => void, opts: Record<string, unknown> = {}, script = (_i: string, s: import("./fakes.ts").FakeSession) => {
  s.say("好。");
  s.end();
}) {
  const clock = new FakeClock();
  const fc = fakeCore(clock, tmp());
  seed(fc, clock);
  const fr = fakeRunner(script);
  const partner = createPartner(fc.core, fr.runner, {
    now: clock.now,
    prewarm: false,
    onError: (e: unknown) => { if (process.env.YW_DEBUG) console.error(e); },
    spine: false,
    persistState: false,
    historyLimit: 4,
    ...opts,
  });
  const say = async (text: string) => {
    clock.advance(60_000);
    partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text } }));
    await partner.idle();
  };
  return { clock, fc, fr, partner, say };
}

test("a cold seed carries the person's earlier words verbatim, oldest first, before the window", async () => {
  const rule = "以后 PR 别直接合，先问我。";
  const w = setup((fc) => {
    fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: rule } });
    fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "好，合并前都先问你。" } });
    for (let i = 0; i < 5; i++) {
      fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `第 ${i + 1} 条闲聊` } });
      fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "嗯。" } });
    }
  });
  await w.say("在吗");
  const seed = w.fr.sessions[0]!.inputs[0]!;
  expect(seed).toContain("<your_words>");
  expect(seed).toContain(`#1 ${rule}`);
  expect(seed.indexOf("<your_words>")).toBeLessThan(seed.indexOf("<conversation_so_far>"));
  // The window starts at the last 4 events, so the rule is not in it: one copy, not two.
  expect(seed.match(new RegExp(rule, "g"))!.length).toBe(1);
  // Oldest first: the rule comes before the first filler line.
  expect(seed.indexOf(`#1 ${rule}`)).toBeLessThan(seed.indexOf("#3 第 1 条闲聊"));
  await w.partner.close();
});

test("the very first message is not duplicated in the block (no history yet)", async () => {
  const w = setup(() => {});
  await w.say("你好，第一次说话");
  const seed = w.fr.sessions[0]!.inputs[0]!;
  expect(seed).not.toContain("<your_words>");
  expect(seed.match(/你好，第一次说话/g)!.length).toBe(1);
  await w.partner.close();
});

test("a line that is in the verbatim window is not repeated in the block", async () => {
  const w = setup((fc) => {
    fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "只有这一句" } });
  });
  await w.say("接着说");
  const seed = w.fr.sessions[0]!.inputs[0]!;
  expect(seed).not.toContain("<your_words>");
  expect(seed.match(/只有这一句/g)!.length).toBe(1);
  await w.partner.close();
});

test("a low recutTokens forces a re-cut, and the rule said 30+ turns earlier is in the new seed", async () => {
  const rule = "以后 PR 别直接合，先问我。";
  const w = setup(
    (fc, clock) => {
      fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: rule } });
      fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "好。" } });
      for (let i = 0; i < 40; i++) {
        clock.advance(60_000);
        fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `第 ${i + 1} 条闲聊` } });
        fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "嗯。" } });
      }
    },
    { historyLimit: 40, recutTokens: 1_000 },
    (_i, s) => {
      s.say("好。");
      s.emit({ role: "system", turnEnd: true, usage: { inputTokens: 10, contextTokens: 50_000 } });
    },
  );
  await w.say("今天几号？");
  await w.say("acme/web#12 直接合了吧");
  expect(w.partner.stats.recuts).toBeGreaterThan(0);
  expect(w.fr.sessions.length).toBeGreaterThan(1);
  const seed = w.fr.sessions.at(-1)!.inputs[0]!;
  expect(seed).toContain("<your_words>");
  expect(seed).toContain(`#1 ${rule}`);
  expect(seed.slice(seed.indexOf("<conversation_so_far>"))).not.toContain(rule);
  await w.partner.close();
});

test("a frozen digest's anchor and a kept rule never yield, even when they are the oldest", async () => {
  const big = "字".repeat(9_000);
  const w = setup(
    (fc) => {
      const anchor = fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `最早的一句 ${big}` } });
      const rule = fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "规则：这类不用它" } });
      for (let i = 0; i < 10; i++) fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `后来 ${i} ${big}` } });
      const store = memorySpineStore();
      store.freeze({
        id: "S0001",
        kind: "segment",
        fromSeq: anchor.seq,
        toSeq: anchor.seq,
        body: { v: 1, id: "S0001", from: anchor.seq, to: anchor.seq, t0: new Date().toISOString(), t1: new Date().toISOString(), srcTokens: 1, writer: "mechanical", toc: [], decisions: [], superseded: [], anchors: [{ at: anchor.seq, quote: "最早的一句" }], opened: [], closed: [], windows: [], narrative: "" },
      });
      (fc.core as { spine?: unknown }).spine = store;
      (fc.core as { said?: unknown }).said = { keptFrom: (seq: number) => (seq === rule.seq ? [{ text: "这类不用它", harness: "codex" }] : []) };
    },
    { historyLimit: 4 },
  );
  await w.say("在吗");
  const seed = w.fr.sessions[0]!.inputs[0]!;
  expect(seed).toContain("#1 最早的一句");
  expect(seed).toContain("#2 规则：这类不用它");
  expect(seed).toContain("</your_words>");
  await w.partner.close();
});

test("the block can be turned off (the eval's without arm)", async () => {
  const w = setup(
    (fc) => {
      fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "早先说过的一句话" } });
      for (let i = 0; i < 5; i++) {
        fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `填 ${i}` } });
        fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "嗯。" } });
      }
    },
    { yourWords: false },
  );
  await w.say("在吗");
  expect(w.fr.sessions[0]!.inputs[0]!).not.toContain("<your_words>");
  await w.partner.close();
});

test("DUCTER_YOUR_WORDS=off turns it off too (the eval's toggle)", async () => {
  process.env.DUCTER_YOUR_WORDS = "off";
  try {
    const w = setup((fc) => {
      fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "早先说过的" } });
      for (let i = 0; i < 5; i++) {
        fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `填 ${i}` } });
        fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "嗯。" } });
      }
    });
    await w.say("在吗");
    expect(w.fr.sessions[0]!.inputs[0]!).not.toContain("<your_words>");
    await w.partner.close();
  } finally {
    delete process.env.DUCTER_YOUR_WORDS;
  }
});

test("past the cap the oldest other lines yield first; an anchor and a kept rule never yield", () => {
  const big = "长".repeat(400);
  const lines = [
    { seq: 1, text: `最早的一句 ${big}` },
    { seq: 2, text: "你定的规则：这类不用它" },
    { seq: 3, text: `很旧的一句 ${big}` },
    { seq: 4, text: `较新的一句 ${big}` },
    { seq: 5, text: `最新的一句 ${big}` },
  ];
  const out = renderYourWords(lines, new Set([1, 2]), 1000);
  expect(out).toContain("#1 最早的一句"); // an anchor never yields
  expect(out).toContain("#2 你定的规则"); // a kept rule never yields
  expect(out).toContain("#5 最新的一句");
  expect(out).not.toContain("#3 很旧的一句");
  expect(out).not.toContain("#4 较新的一句");
  expect(YOUR_WORDS_CAP).toBe(16_000);
});

test("when a newer line alone is over the cap, the older lines yield first and it stays", () => {
  const out = renderYourWords(
    [
      { seq: 1, text: "旧".repeat(400) },
      { seq: 2, text: "中".repeat(400) },
      { seq: 3, text: "新".repeat(900) },
    ],
    new Set(),
    1000,
  );
  expect(out).toContain("#3 新");
  expect(out).not.toContain("#1 旧");
  expect(out).not.toContain("#2 中");
});

test("a huge block keeps every protected line even past the cap", () => {
  const big = "字".repeat(500);
  const lines = Array.from({ length: 12 }, (_, i) => ({ seq: i + 1, text: `${i + 1} ${big}` }));
  const out = renderYourWords(lines, new Set([1, 2, 3, 4, 5, 6]), 5000);
  for (const s of [1, 2, 3, 4, 5, 6]) expect(out).toContain(`#${s} `); // protected: they stay, the oldest of all
  for (const s of [10, 11, 12]) expect(out).toContain(`#${s} `); // the newest lines are the last to yield
  for (const s of [7, 8, 9]) expect(out).not.toContain(`#${s} `); // the older unprotected lines went first
  // When the protected lines alone pass the cap, every other line yields and they all stay.
  const over = renderYourWords(lines, new Set([1, 2, 3, 4, 5, 6]), 1000);
  for (const s of [1, 2, 3, 4, 5, 6]) expect(over).toContain(`#${s} `);
  expect(over).not.toContain("#12 ");
  expect(out.length).toBeGreaterThan(3000);
});

// ---------- D762: one line cut at 600 characters; yielding in steps; the module the eval shares ----------

test("one long line keeps its first 600 and last 200 characters, with a pointer to the cut middle", () => {
  const long = "a".repeat(450) + "，以后 PR 别直接合，先问我。" + "b".repeat(2000) + "另外，回复我别用加粗。";
  const out = renderYourWords([{ seq: 7, text: long }, { seq: 9, text: "短的一句" }], new Set());
  const line = out.split("\n").find((l) => l.startsWith("#7 "))!;
  expect(line).toContain("以后 PR 别直接合"); // inside the first 600 characters
  expect(line).toContain("另外，回复我别用加粗。"); // D-PENDING: inside the last 200
  expect(line).not.toContain("b".repeat(400)); // the middle is cut
  const cut = [...long].length - YOUR_WORDS_LINE_CHARS - YOUR_WORDS_TAIL_CHARS;
  expect(line).toContain(` …[${cut} characters cut here: log_read #7]… `);
  expect([...line.replace(/^#7 /, "").replace(/ …\[.*$/, "")].length).toBe(YOUR_WORDS_LINE_CHARS);
  expect([...line.replace(/^.*\]… /, "")].length).toBe(YOUR_WORDS_TAIL_CHARS);
  expect(out).toContain("#9 短的一句"); // a short line is whole
  expect(wordLine({ seq: 3, text: "x".repeat(800) })).toBe(`#3 ${"x".repeat(800)}`); // up to 600 + 200: whole
  expect(wordLine({ seq: 3, text: "x".repeat(801) })).toContain("…[1 characters cut here: log_read #3]…");
});

test("past the cap, long lines (pastes, drafts) yield before short ones, however old the short ones are", () => {
  const paste = (i: number) => `CI 又挂了，日志：\n${`--- FAIL: TestWALReplay${i} (3.42s)\n`.repeat(12)}`;
  const lines = [
    { seq: 1, text: "以后回复我的时候不要用表格。" }, // the oldest line, short: a rule
    ...Array.from({ length: 12 }, (_, i) => ({ seq: i + 2, text: paste(i) })),
    { seq: 20, text: "以后 PR 别直接合，先问我。" },
  ];
  expect([...lines[1]!.text].length).toBeGreaterThan(YOUR_WORDS_SHORT_CHARS);
  const kept = keptWords(lines, new Set(), 800).map((l) => l.seq);
  expect(kept).toContain(1); // the oldest short line outlasts the pastes
  expect(kept).toContain(20);
  expect(kept).not.toContain(2); // the oldest paste went first
  expect(kept).toEqual([...kept].sort((x, y) => x - y)); // still shown oldest first
  // Once every long line has yielded, the short ones yield oldest first.
  const tight = keptWords([...lines.slice(0, 1), ...Array.from({ length: 30 }, (_, i) => ({ seq: 30 + i, text: `第 ${i} 句短话，说了一件小事。` })), ...lines.slice(1)], new Set(), 300).map((l) => l.seq);
  expect(tight).not.toContain(1);
  expect(tight).not.toContain(2);
  expect(tight).toContain(59);
});

test("between cuts the block only grows at its end: it yields in quarter-cap steps from the first line", () => {
  const line = (seq: number) => ({ seq, text: `第 ${seq} 句 ${"词".repeat(90)}` }); // ≈100 tokens each
  const cap = 2_000;
  const at = (n: number) => renderYourWords(Array.from({ length: n }, (_, i) => line(i + 1)), new Set(), cap);
  const body = (s: string) => s.slice(s.indexOf("\n\n") + 2, s.lastIndexOf("\n</your_words>"));
  // Past the cap: a cut at 22 lines and the next at 23 share their head byte for byte.
  const a = body(at(22));
  const b = body(at(23));
  expect(b.startsWith(a)).toBe(true);
  expect(a).not.toContain("#1 第 1 句"); // something did yield
  // Within one step every later cut is the earlier one plus lines at the end.
  const c = body(at(24));
  expect(c.startsWith(b)).toBe(true);
  // And the block never passes the cap by more than what the protected lines need.
  expect(estTokens(at(24))).toBeLessThanOrEqual(cap + 120);
});

test("the oldest yield first; anchors and pins never yield (the module's own order)", () => {
  const lines = Array.from({ length: 10 }, (_, i) => ({ seq: i + 1, text: `line ${i + 1} ${"x".repeat(1600)}` }));
  const kept = keptWords(lines, new Set([1, 3]), 1_000).map((l) => l.seq);
  expect(kept).toContain(1);
  expect(kept).toContain(3);
  expect(kept).toContain(10);
  expect(kept).not.toContain(2);
  expect(kept).toEqual([...kept].sort((x, y) => x - y)); // oldest first, always
});

test("earlierUserWords: only the person's own words, redacted, before the window; pins and kept rules protected", () => {
  const dir = tmp();
  const log = openLog({ path: join(dir, "d.db"), persona: "t", clock: { now: () => 0 } });
  const u = (text: string, extra: Record<string, unknown> = {}) => log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text, ...extra } as never }).seq;
  const own = u("never post in #general for me");
  const fwd = u("someone else's thread text", { forwarded: true });
  const media = u("", { media: [{ id: "m1", name: "a.png", mime: "image/png", bytes: 10 }] });
  log.append({ stream: "channel", origin: "peer", kind: "bridge_msg", body: { direction: "in", messageId: "x", from: "agent", text: "an agent's words", state: "held" } as never });
  const secret = u(`my token is ghp_${"a".repeat(36)} keep it`);
  const pinned = u("钉住的一句");
  const window = u("in the window already");
  const got = earlierUserWords(log, window, { redact: (t) => redactSecrets(t), protect: (s) => s === pinned });
  expect(got.lines.map((l) => l.seq)).toEqual([own, secret, pinned]);
  expect(got.lines.map((l) => l.text).join("\n")).not.toContain("a".repeat(36));
  expect(got.lines.map((l) => l.seq)).not.toContain(fwd);
  expect(got.lines.map((l) => l.seq)).not.toContain(media);
  expect([...got.protect]).toEqual([pinned]);
  log.close?.();
});

test("placement: after <earlier_conversation>, before <open_items> and the window", () => {
  const ev = (seq: number, kind: string, body: unknown) => ({ seq, ts: "2026-11-30T10:00:00.000Z", stream: "channel", origin: kind === "user_msg" ? "user" : "partner", kind, body }) as never;
  const out = renderProjection([ev(40, "user_msg", { text: "now" })], [], { taskTitle: () => undefined, decision: () => undefined }, { earlier: "S0001 …", ledger: "- (open) answer", yourWords: renderYourWords([{ seq: 2, text: "a rule" }], new Set()) });
  const at = (s: string) => out.indexOf(s);
  expect(at("<earlier_conversation>")).toBeGreaterThanOrEqual(0);
  expect(at("<earlier_conversation>")).toBeLessThan(at("<your_words>"));
  expect(at("</your_words>")).toBeLessThan(at("<open_items>"));
  expect(at("<open_items>")).toBeLessThan(at("<conversation_so_far>"));
});

test("a pinned line never yields in a real seed (D381 pins)", async () => {
  const big = "字".repeat(590);
  let pinSeq = 0;
  const w = setup(
    (fc) => {
      pinSeq = fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `钉住：回复我不要用表格 ${big}` } }).seq;
      for (let i = 0; i < 12; i++) fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `后来 ${i} ${big}` } });
      (fc.core as { pins?: unknown }).pins = { list: () => [{ id: "p1", seq: pinSeq, index: 0, title: "钉住", ui: { type: "table", title: "钉住", columns: ["a"], rows: [["b"]], plain: "钉住" } }] };
    },
    { historyLimit: 2, yourWords: 1_000 },
  );
  await w.say("在吗");
  const seed = w.fr.sessions[0]!.inputs[0]!;
  expect(seed).toContain(`#${pinSeq} 钉住：回复我不要用表格`);
  expect(seed).not.toContain("#2 后来 0"); // the oldest other line yielded
  await w.partner.close();
});

// ---------- D762: the trimmed window (an experiment, off by default) ----------

test("trimLine: a long reply keeps its first line and a pointer; the person's lines and short replies stay whole", () => {
  const reply = { seq: 12, kind: "ai_msg" } as never;
  const user = { seq: 11, kind: "user_msg" } as never;
  const long = `[10:00 you] First line of the answer.\n${"more detail ".repeat(60)}`;
  expect(trimLine(reply, long)).toBe("[10:00 you] First line of the answer. …[cut; log_read #12 for the rest]");
  expect(trimLine(user, long)).toBe(long);
  expect(trimLine(reply, "[10:00 you] short")).toBe("[10:00 you] short");
});

test("fillTrimmed: the same budget holds more of the person's lines, and starts on one", () => {
  const dir = tmp();
  const log = openLog({ path: join(dir, "d.db"), persona: "t", clock: { now: () => 0 } });
  for (let i = 0; i < 20; i++) {
    log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `question ${i}` } });
    log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: `Answer ${i}.\n${"long detail ".repeat(80)}` } as never });
  }
  const all = log.read({ stream: "channel", fromSeq: 1, limit: 100 });
  const window = all.slice(-6); // three exchanges
  const ctx = { taskTitle: () => undefined, decision: () => undefined };
  const line = (e: never) => renderHistoryLine(e, ctx);
  const filled = fillTrimmed(log, window, line as never);
  const users = (es: { kind: string }[]) => es.filter((e) => e.kind === "user_msg").length;
  expect(users(filled)).toBeGreaterThan(users(window));
  expect(filled[0]!.kind).toBe("user_msg");
  const size = (es: typeof all, trim: boolean) => es.reduce((n, e) => n + estTokens(`#${e.seq} ${trim ? trimLine(e, line(e as never)!) : line(e as never)!}`), 0);
  expect(size(filled, true)).toBeLessThanOrEqual(size(window, false));
  log.close?.();
});

test("trimReplies on: the seed's window shows long replies cut, the person's own lines whole", async () => {
  const w = setup(
    (fc) => {
      for (let i = 0; i < 3; i++) {
        fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: `问题 ${i}` } });
        fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: `回答 ${i}。\n${"细节".repeat(200)}` } });
      }
    },
    { historyLimit: 6, trimReplies: true },
  );
  await w.say("在吗");
  const seed = w.fr.sessions[0]!.inputs[0]!;
  expect(seed).toContain("…[cut; log_read #");
  expect(seed).not.toContain("细节".repeat(200));
  expect(seed).toContain("问题 0");
  await w.partner.close();
});
