// D442: 放手说 / Talk hands-free on the page, with a fake recognizer and a fake voice and a fake
// clock (never the real microphone or speakers): scripted turns, the spoken reply, cutting in,
// a card answered by voice, the floor kept a tap, a quiet minute, End, the first-use card.
import { beforeEach, describe, expect, test } from "bun:test";
import { voiceWords } from "../src/i18n-voice.ts";
import { TalkCtl } from "../src/talk.tsx";
import type { DecisionState } from "../src/store.ts";
import { FakeRecognizer, FakeSpeaker, FakeTalkHold } from "../src/voice-engine.ts";
import { VoiceCtl } from "../src/voice.tsx";

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };

const settle = () => new Promise((r) => setTimeout(r, 0));

function setup(opts: { asked?: boolean; lang?: "zh" | "en"; hold?: FakeTalkHold } = {}) {
  mem.clear();
  if (opts.asked !== false) mem.set("ducter.talk.asked", "1");
  const lang = opts.lang ?? "zh";
  const rec = new FakeRecognizer();
  const spk = new FakeSpeaker();
  let now = 10_000;
  const h = { sent: [] as string[], decided: [] as [string, string][] };
  const cant = { now: false };
  const ctl = new TalkCtl(rec, spk, {
    changed: () => {},
    send: (text) => (h.sent.push(text), true),
    decide: (id, option) => void h.decided.push([id, option]),
    lang: () => lang,
    ui: () => lang,
    now: () => now,
    t: (k) => voiceWords[lang][k] ?? k,
    lastSeq: () => 5,
    openIds: () => ["old"],
    cant: () => cant.now,
    who: () => "Momo",
  }, opts.hold);
  /** Time passes, with the page's ticks five times a second. */
  const wait = (ms: number) => {
    for (let n = 0; n < ms; n += 200) (now += 200), ctl.tick();
  };
  /** The person says words (the recognizer's partials), then pauses. */
  const say = (words: string) => {
    rec.hear(words.slice(0, Math.ceil(words.length / 2)));
    wait(200);
    rec.hear(words);
  };
  /** Time passes with the page's own timer asleep: only `each` runs, five times a second. */
  const asleep = (ms: number, each: () => void) => {
    for (let n = 0; n < ms; n += 200) (now += 200), each();
  };
  return { ctl, rec, spk, h, wait, say, cant, asleep };
}

const card = (id: string, question: string, more: Partial<DecisionState> = {}) => ({ decisionId: id, question, goLabel: "好", defaultOption: "hold", reversible: true, seq: 9, ...more }) as DecisionState;

describe("talk hands-free", () => {
  beforeEach(() => mem.clear());

  test("the first tap shows its card and listens to nothing; Start begins", async () => {
    const s = setup({ asked: false });
    await s.ctl.start();
    expect(s.ctl.ui).toBe("ask");
    expect(s.rec.started).toEqual([]);
    await s.ctl.allow();
    expect(s.ctl.ui).toBe("on");
    expect(s.rec.started).toEqual(["zh-CN"]);
    expect(s.ctl.firstTime()).toBe(false);
  });

  test("a turn ends on a quiet gap and goes as a message; the reply is said short", async () => {
    const s = setup();
    await s.ctl.start();
    s.say("明天北京天气怎么样");
    s.wait(600);
    expect(s.h.sent).toEqual([]); // still within the gap
    s.wait(800);
    expect(s.h.sent).toEqual(["明天北京天气怎么样"]);
    expect(s.ctl.st.phase).toBe("think");
    expect(s.rec.started.length).toBe(2); // listening again for the next turn
    s.ctl.reply(6, "明天北京晴，最高 12 度。\n\n- 早上 2 度\n- 下午 12 度");
    expect(s.spk.said.at(-1)!.text).toBe("明天北京晴，最高 12 度。早上 2 度。下午 12 度");
    expect(s.ctl.st.phase).toBe("speak");
    s.spk.finish();
    expect(s.ctl.st.phase).toBe("listen");
  });

  test("an old message is never said; a card's own message is said as the card", async () => {
    const s = setup();
    await s.ctl.start();
    s.ctl.reply(5, "旧的");
    s.ctl.reply(7, "要合进去吗？", "d1");
    expect(s.spk.said).toEqual([]);
  });

  test("talking over the voice cuts it off; its own echo does not", async () => {
    const s = setup();
    await s.ctl.start();
    s.ctl.reply(6, "三个选择：周五晚上直飞，周六早上经停。要订哪个？");
    s.rec.hear("三个选择周五晚上");
    expect(s.ctl.st.phase).toBe("speak"); // only the echo
    s.rec.hear("三个选择周五晚上直飞等等改成周六");
    expect(s.ctl.st.phase).toBe("listen");
    expect(s.ctl.st.saying).toBeUndefined();
    s.wait(1400);
    expect(s.h.sent).toEqual(["等等改成周六"]);
  });

  test("a new card is asked aloud and 好 answers it; one open before the talk is not", async () => {
    const s = setup();
    await s.ctl.start();
    s.ctl.cards([card("old", "以前的"), card("d1", "要把这个分支合进 main 吗？")]);
    expect(s.spk.said.map((x) => x.text)).toEqual(["要把这个分支合进 main 吗？说「好」，或者「先等等」。"]);
    expect(s.ctl.card?.id).toBe("d1");
    s.spk.finish();
    s.say("好");
    s.wait(1400);
    expect(s.h.decided).toEqual([["d1", "go"]]);
    expect(s.spk.said.at(-1)!.text).toBe("好，这就去做。");
    expect(s.h.sent).toEqual([]);
  });

  test("the floor: a pay card is said with its line and 好 never pays", async () => {
    const s = setup();
    await s.ctl.start();
    s.ctl.cards([card("p1", "付 ¥1280 买周五的机票？", { pay: { merchant: "x" } as never })]);
    expect(s.spk.said.at(-1)!.text).toBe("付 ¥1280 买周五的机票？这个要你在屏幕上点一下。");
    expect(s.ctl.shown()).toBeUndefined(); // D446: the question is on the card, not above it too
    s.spk.finish();
    s.say("好");
    s.wait(1400);
    expect(s.h.decided).toEqual([]);
    expect(s.h.sent).toEqual([]);
    expect(s.spk.said.at(-1)!.text).toBe("这个要你在屏幕上点一下。");
    expect(s.ctl.st.phase).toBe("speak");
    expect(s.ctl.shown()).toBeUndefined(); // nor its floor line, said again
    s.spk.finish();
    s.ctl.answer("go"); // no Go button on a floor card either
    expect(s.h.decided).toEqual([]);
  });

  test("a card tapped on the talk's buttons stops its question", async () => {
    const s = setup();
    await s.ctl.start();
    s.ctl.cards([card("d1", "要把这个分支合进 main 吗？")]);
    s.ctl.answer("hold");
    expect(s.h.decided).toEqual([["d1", "hold"]]);
    expect(s.ctl.st.saying).toBeUndefined();
  });

  test("a quiet minute: it says so and stops", async () => {
    const s = setup();
    await s.ctl.start();
    s.wait(60_200);
    expect(s.spk.said.at(-1)!.text).toBe("我先不听了。");
    s.spk.finish();
    expect(s.ctl.ui).toBe("idle");
    expect(s.ctl.note).toBe("talk.ended.quiet");
    expect(s.rec.started.length).toBeGreaterThan(0);
  });

  test("就这样 ends it; End ends it while it speaks", async () => {
    const s = setup();
    await s.ctl.start();
    s.say("就这样");
    s.wait(1400);
    expect(s.ctl.ui).toBe("idle");
    expect(s.h.sent).toEqual([]);
    const t = setup({ lang: "en" });
    await t.ctl.start();
    t.ctl.reply(6, "Tomorrow is sunny.");
    t.ctl.end();
    expect(t.ctl.ui).toBe("idle");
    expect(t.spk.said.map((x) => x.text)).toEqual(["Tomorrow is sunny."]);
  });

  test("a recognizer that can't start says why and does not talk", async () => {
    const s = setup();
    s.rec.avail = { ok: false, where: "browser", why: "browser", mic: "ask", speech: "granted" };
    await s.ctl.start();
    expect(s.ctl.ui).toBe("off");
    expect(s.ctl.why).toBe("browser");
    s.rec.avail = { ok: true, where: "device", mic: "denied", speech: "granted" };
    await s.ctl.start();
    expect(s.ctl.ui).toBe("denied");
  });

  // D450: a tap with nothing on the home to think with (D440): no microphone, no voice, the panel
  // says why with the way to a key; the home losing its agent mid-talk ends it saying nothing more.
  test("nothing can think yet: the microphone isn't opened and nothing is said; the panel says why", async () => {
    const s = setup({ asked: false });
    s.cant.now = true;
    await s.ctl.start();
    expect(s.ctl.ui).toBe("cant");
    expect(s.rec.started).toEqual([]);
    expect(s.spk.said).toEqual([]);
    expect(s.ctl.firstTime()).toBe(true); // the first-use card is still to come, once it can talk
    s.ctl.dismiss();
    expect(s.ctl.ui).toBe("idle");
  });

  test("the home loses what it thinks with mid-talk: the voice stops and the talk ends, nothing more said", async () => {
    const s = setup();
    await s.ctl.start();
    s.say("CI 怎么样了");
    s.wait(1400);
    s.ctl.reply(6, "还在跑，十分钟内告诉你。");
    expect(s.spk.said.length).toBe(1);
    s.cant.now = true;
    s.wait(200);
    expect(s.ctl.ui).toBe("cant");
    expect(s.ctl.st.endedBy).toBe("cant");
    s.ctl.reply(7, "这句我先记下了。");
    expect(s.spk.said.length).toBe(1);
  });
});

describe("the mic: a tap talks, a hold still holds", () => {
  test("a tap on the mark starts the talk; a hold puts words in the box", async () => {
    mem.clear();
    mem.set("ducter.voice.asked", "1");
    const rec = new FakeRecognizer();
    let now = 0;
    let taps = 0;
    let talking = false;
    const h = { draft: "" };
    const v = new VoiceCtl(rec, new FakeSpeaker(), {
      changed: () => {},
      draft: () => h.draft,
      setDraft: (x) => void (h.draft = x),
      send: () => true,
      lang: () => "zh",
      focus: () => {},
      now: () => now,
      tap: () => void taps++,
      talking: () => talking,
    });
    await v.press(0, 0);
    now += 100;
    await v.release();
    expect(taps).toBe(1);
    expect(v.phase).toBe("idle");
    rec.words = "提醒我交房租";
    await v.press(0, 0);
    now += 1200;
    await v.release();
    expect(h.draft).toBe("提醒我交房租");
    expect(taps).toBe(1);
    talking = true;
    const starts = rec.started.length;
    await v.press(0, 0);
    now += 900;
    await v.release();
    expect(taps).toBe(2); // while talking, the mark ends the talk and never holds
    expect(rec.started.length).toBe(starts);
    await settle();
  });

  // D-PENDING: the iPhone app holds the sound for the whole talk, so it goes on with the screen
  // locked; when the page stops running there, the app ends it and the page says why later.
  describe("a talk through the lock (the app's hold)", () => {
    test("the hold begins before the first turn listens, pulses once a second, and ends with the talk", async () => {
      const hold = new FakeTalkHold();
      const s = setup({ hold });
      await s.ctl.start();
      expect(hold.calls).toEqual(["begin"]);
      expect(hold.begun).toEqual({ title: "放手说", who: "Momo", bye: "我先不听了。", lang: "zh-CN" });
      s.wait(2000); // ten ticks
      expect(hold.calls.filter((c) => c === "alive").length).toBe(2);
      s.ctl.end();
      expect(hold.calls.at(-1)).toBe("end");
      expect(s.ctl.ui).toBe("idle");
    });

    test("away, the app's knocks run the talk: a turn ends and goes, with the page's own timer asleep", async () => {
      const hold = new FakeTalkHold();
      const s = setup({ hold });
      await s.ctl.start();
      s.rec.hear("明天杭州下雨吗");
      s.asleep(1000, () => {});
      expect(s.h.sent).toEqual([]); // nothing runs without a knock
      s.asleep(1400, () => hold.knock());
      expect(s.h.sent).toEqual(["明天杭州下雨吗"]);
      const before = hold.calls.filter((c) => c === "alive").length;
      for (let i = 0; i < 10; i++) hold.knock();
      expect(hold.calls.filter((c) => c === "alive").length).toBe(before + 2); // still the pulse once a second
    });

    test("no hold (a browser, Android): the talk is as before", async () => {
      const s = setup();
      await s.ctl.start();
      s.say("明天呢");
      s.wait(1400);
      expect(s.h.sent).toEqual(["明天呢"]);
      s.ctl.end();
      expect(s.ctl.ui).toBe("idle");
    });

    test("ended by the app while locked: stopped at once, nothing more said or sent, the line says why", async () => {
      const hold = new FakeTalkHold();
      const s = setup({ hold });
      await s.ctl.start();
      s.rec.hear("我那几个任务");
      hold.ends("away");
      expect(s.ctl.on).toBe(false);
      expect(s.ctl.ui).toBe("idle");
      expect(s.ctl.note).toBe("talk.ended.away");
      expect(hold.calls.filter((c) => c === "end").length).toBe(0); // the app already let go
      s.wait(3000);
      expect(s.h.sent).toEqual([]);
      expect(s.spk.said).toEqual([]);
      s.ctl.reply(9, "两个在跑，一个等你。");
      expect(s.spk.said).toEqual([]); // nothing is said after it ended
    });

    test("a call, earphones out: a line each; the person's own pause on the Lock Screen: none", async () => {
      for (const [why, note] of [["interrupted", "talk.ended.interrupted"], ["route", "talk.ended.route"], ["remote", undefined]] as const) {
        const hold = new FakeTalkHold();
        const s = setup({ hold });
        await s.ctl.start();
        hold.ends(why);
        expect(s.ctl.on).toBe(false);
        expect(s.ctl.note).toBe(note);
      }
    });

    test("an end from the app after the talk already ended changes nothing", async () => {
      const hold = new FakeTalkHold();
      const s = setup({ hold });
      await s.ctl.start();
      s.ctl.end();
      hold.ends("away");
      expect(s.ctl.note).toBeUndefined();
      expect(s.ctl.ui).toBe("idle");
    });

    test("each reason has its words in both languages", () => {
      for (const lang of ["zh", "en"] as const) for (const why of ["away", "interrupted", "route"]) expect(voiceWords[lang][`talk.ended.${why}`]).toBeTruthy();
    });
  });
});
