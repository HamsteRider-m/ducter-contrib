// D722: the answer line's words. An answer names its question when it can't stand alone
// (the item after it is another question); otherwise it keeps the bare 你说：先不用. The trigger
// lives in the conversation's render (the next row is an ask, or a living message has another
// ask after this one); the words are tested here so both clients say the same sentence.
import { describe, expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";
import { A } from "../src/app.ts";
import { answeredWords } from "../src/views.tsx";

const hold = { decisionId: "d1", question: "你的待办里有 14 个新的，要我开始吗？", goLabel: "开始", defaultOption: "hold", reversible: false, resolved: { decisionId: "d1", option: "hold", by: "user" } } as never;
const go = { decisionId: "d2", question: "按这个方向做？", goLabel: "继续", defaultOption: "go", reversible: true, resolved: { decisionId: "d2", option: "go", by: "user" } } as never;

describe("an answer names its question (D722)", () => {
  test("zh: 你对「…」说：先不用 when the next item is another question", () => {
    A.L = strings("zh");
    expect(answeredWords(hold, "你的待办里有 14 个新的")).toBe("你对「你的待办里有 14 个新的」说：先不用");
    expect(answeredWords(hold)).toBe("你说：先不用");
    expect(answeredWords(go, "按这个方向做")).toBe("你对「按这个方向做」说：好，继续");
  });
  test("en: You said about “…”: Not now", () => {
    A.L = strings("en");
    expect(answeredWords(hold, "You have 14 new to-dos")).toBe("You said about “You have 14 new to-dos”: Not now");
    expect(answeredWords(hold)).toBe("You said: Not now");
  });
  test("a default or what happened never puts words in the person's mouth", () => {
    A.L = strings("zh");
    const dflt = { ...hold, resolved: { decisionId: "d1", option: "hold", by: "default" } } as never;
    expect(answeredWords(dflt, "某件事")).toBe("你没回，我照原计划做了");
  });
});

describe("the backstory is for a card that still needs the person (D722)", () => {
  test("AskBackstory stays quiet on an answered or pending card", async () => {
    const src = await Bun.file(new URL("../src/views.tsx", import.meta.url)).text();
    const body = src.slice(src.indexOf("function AskBackstory("), src.indexOf("function LeftDraft("));
    expect(body).toMatch(/if \(!b \|\| d\.resolved \|\| d\.pending \|\| !needsBackstory\(b, prevSeq\)\) return null;/);
  });
});

describe("every timeline entry names who (D722, every line stands alone)", () => {
  test("the person, the partner by name, or the task by its short title; a task's ask reads as the task asking", async () => {
    const src = await Bun.file(new URL("../src/views.tsx", import.meta.url)).text();
    const body = src.slice(src.indexOf("function AskBackstory("), src.indexOf("function LeftDraft("));
    expect(body).not.toContain("leadIt");
    expect(body).toContain("fill(w.leadTask, { task: who");
    expect(body).toContain('kind === "ask" ? fill(w.asked');
  });
});
