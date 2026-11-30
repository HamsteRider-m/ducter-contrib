// D733: the person's own words across a fresh session (the re-cut seed). Every user line
// before the verbatim window rides in a code-built <your_words> block, verbatim and oldest first;
// anchors and kept rules never yield, and past 16K the oldest other lines go first.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPartner } from "../src/partner.ts";
import { renderYourWords, YOUR_WORDS_CAP } from "../src/render.ts";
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
    onError: () => {},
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
  const big = "字".repeat(5000);
  const lines = [
    { seq: 1, text: big },
    { seq: 2, text: big },
    { seq: 3, text: "普通" },
  ];
  const out = renderYourWords(lines, new Set([1]), 6000);
  expect(out).toContain("#1 ");
  expect(out).toContain("#3 普通"); // the newest line is the last to yield
  expect(out).not.toContain("#2 "); // the older unprotected line went first
  expect(out.length).toBeGreaterThan(5000);
});
