// D-PENDING (the hello in the viewer's language): the web and phone client (the iPhone and Android
// shells load it too) show the home's own words in this interface's language, and follow a switch.
import { expect, test } from "bun:test";
import type { Bodies } from "@ducter/protocol";
import { strings } from "../src/i18n.ts";

const hello: Bodies["ai_msg"] = {
  text: "Good evening, I'm Ducter. Tell me anything you'd like done. One thing first: I have nothing to think with yet.",
  first: { starts: [{ id: "everyday:0", from: "everyday", words: "Check the weather", draft: "Check the weather" }], blindLine: "One thing first: I have nothing to think with yet." },
  inLang: {
    en: { text: "Good evening, I'm Ducter. Tell me anything you'd like done. One thing first: I have nothing to think with yet.", starts: [{ id: "everyday:0", from: "everyday", words: "Check the weather", draft: "Check the weather" }], blindLine: "One thing first: I have nothing to think with yet." },
    zh: { text: "晚上好，我是 Ducter。有什么想做的，跟我说一句就行。不过我现在还没有能用来思考的 AI。", starts: [{ id: "everyday:0", from: "everyday", words: "查天气", draft: "查天气" }], blindLine: "不过我现在还没有能用来思考的 AI。" },
  },
};

test("the hello shows in this client's language, follows a switch, and drops the right blind line", async () => {
  const { A } = await import("../src/app.ts");
  const { shownAi } = await import("../src/shown.ts");
  const { helloText } = await import("../src/first-words.tsx");
  const was = { L: A.L, first: A.S.first };
  try {
    A.L = strings("zh");
    expect(shownAi(hello).text).toMatch(/^晚上好/);
    expect(shownAi(hello).first!.starts[0]!.words).toBe("查天气");
    A.L = strings("en");
    expect(shownAi(hello).text).toMatch(/^Good evening/);
    A.L = strings("zh"); // the person switched: the hello follows
    // D824's moment, the same rule: once the home can think, the zh hello loses the zh blind line.
    A.S.first = { visit: "first", line: { zh: "", en: "" }, starters: [] } as never;
    const zh = shownAi(hello);
    expect(helloText(zh.text, zh.first)).toBe("晚上好，我是 Ducter。有什么想做的，跟我说一句就行。");
    // The model's own words, with no renderings, come back as they are.
    const said: Bodies["ai_msg"] = { text: "好的" };
    expect(shownAi(said)).toBe(said);
  } finally {
    A.L = was.L;
    A.S.first = was.first;
  }
});
