// D304, D709: the quiet memory lines' words, shared by the chat apps and the CLI. They must read
// exactly as the apps' own lines (design/product-model.md) in zh and en, title only, no text.
import { describe, expect, test } from "bun:test";
import { memoryDay, memoryLineLink, notedLine, recallLineWords } from "../src/memory-line.ts";

describe("the quiet memory lines", () => {
  test("记下了 / Noted says the title, never the memory's text", () => {
    expect(notedLine("zh", "周报每周五下午发")).toBe("记下了「周报每周五下午发」");
    expect(notedLine("en", "Weekly report every Friday afternoon")).toBe("Noted “Weekly report every Friday afternoon”");
    // A language without its own table falls back to English (D292).
    expect(notedLine("ko", "Likes short replies")).toBe("Noted “Likes short replies”");
  });

  test("想起了 says who it is from and the day, never its title", () => {
    const now = Date.parse("2026-11-30T12:00:00Z");
    expect(recallLineWords({ by: "said", date: "2026-11-10" }, "zh", now)).toBe("想起了你 11 月 10 日 说的");
    expect(recallLineWords({ by: "said" }, "zh", now)).toBe("想起了你说过的");
    expect(recallLineWords({ by: "tool", from: "Claude Code", date: "2026-11-15" }, "zh", now)).toBe("想起了 11 月 15 日 Claude Code 记下的");
    expect(recallLineWords({ by: "tool", from: "Codex" }, "zh", now)).toBe("想起了 Codex 记下的");
    expect(recallLineWords({ by: "you", date: "2026-11-01" }, "zh", now)).toBe("想起了 11 月 1 日 你记下的");
    // A tool with no name is the person's own note, as the apps read it.
    expect(recallLineWords({ by: "tool" }, "zh", now)).toBe("想起了你记下的");
    expect(recallLineWords({ by: "tool", from: "Codex", thread: true, date: "2026-11-12" }, "zh", now)).toBe("想起了你 11 月 12 日 和 Codex 聊的");
    expect(recallLineWords({ by: "tool", from: "Codex", thread: true }, "zh", now)).toBe("想起了你和 Codex 聊过的");

    expect(recallLineWords({ by: "said", date: "2026-11-10" }, "en", now)).toBe("Remembered from what you said on Nov 10");
    expect(recallLineWords({ by: "said" }, "en", now)).toBe("Remembered from what you said");
    expect(recallLineWords({ by: "tool", from: "Claude Code", date: "2026-11-15" }, "en", now)).toBe("Remembered from what Claude Code saved on Nov 15");
    expect(recallLineWords({ by: "tool", from: "Codex" }, "en", now)).toBe("Remembered from what Codex saved");
    expect(recallLineWords({ by: "you", date: "2026-11-01" }, "en", now)).toBe("Remembered from what you saved on Nov 1");
    expect(recallLineWords({ by: "tool" }, "en", now)).toBe("Remembered from what you saved");
    expect(recallLineWords({ by: "tool", from: "Codex", thread: true, date: "2026-11-12" }, "en", now)).toBe("Remembered your talk with Codex on Nov 12");
    expect(recallLineWords({ by: "tool", from: "Codex", thread: true }, "en", now)).toBe("Remembered your talk with Codex");
  });

  test("a day is the apps' calendar day, the year only when it isn't this one", () => {
    const now = Date.parse("2026-11-30T12:00:00Z");
    expect(memoryDay("zh", "2026-11-10", now)).toBe("11 月 10 日");
    expect(memoryDay("en", "2026-11-10", now)).toBe("Nov 10");
    expect(memoryDay("zh", "2025-12-01", now)).toBe("2025 年 12 月 1 日");
    expect(memoryDay("en", "2025-12-01", now)).toBe("Dec 1 2025");
    expect(memoryDay("zh", undefined, now)).toBe("");
  });

  test("a link is the whole line, and a title can never break it", () => {
    expect(memoryLineLink("记下了「周报」", "https://home.test/#settings=memory")).toBe("[记下了「周报」](https://home.test/#settings=memory)");
    expect(memoryLineLink("Noted “a [b] c”", "https://home.test/#settings=memory")).toBe("[Noted “a \\[b\\] c”](https://home.test/#settings=memory)");
    expect(memoryLineLink("记下了「周报」", undefined)).toBe("记下了「周报」");
  });
});
