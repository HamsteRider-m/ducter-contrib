// D426: several things in one message, under it: the words equal the Mac's, the store keeps the
// latest lines on their message (also when they come before it, from a history page), and the
// count reads in each language's order. The fixture is the one the Mac's store test reads too.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asksCount } from "@ducter/protocol";
import fixture from "../../../packages/protocol/fixtures/many-asks.json";
import { asksWords } from "../src/i18n-asks.ts";
import { format } from "../src/i18n.ts";
import { Store } from "../src/store.ts";

// The words equal the Mac's, key for key: words.test.ts checks every mirrored table (D488).

test("the count reads naturally, with no counter word to learn", () => {
  expect(format(asksWords.zh["asks.count"]!, [3, 1])).toBe("好了 3 个，还有 1 个");
  expect(format(asksWords.en["asks.count"]!, [3, 1])).toBe("3 done, 1 to go");
  for (const v of [...Object.values(asksWords.zh), ...Object.values(asksWords.en)]) expect(v).not.toMatch(/件|part/i);
});

test("the store keeps the latest lines on their message, in place", () => {
  const s = new Store();
  for (const e of fixture.events) s.applyEvent(e as never);
  for (const [seq, want] of Object.entries(fixture.want)) {
    const e = s.channel.find((x) => x.firstSeq === Number(seq))!;
    expect(e.user).toBeTruthy();
    expect(e.asks!.lines.map((l) => l.state)).toEqual(want.states);
    if ("count" in want) {
      const c = asksCount(e.asks!.lines)!;
      expect([c.done, c.left]).toEqual(want.count);
    }
  }
  // The lines are no row of their own.
  expect(s.channel.filter((x) => !x.user && !x.ai && !x.job).length).toBe(0);
});

// D430: 回复这一条 / Reply to this one: each line can be replied to on its own (the pebble in the
// gutter left of the card with a mouse, a long press or right click), naming the line's index.
test("each line under the message is something to reply to, by its index, beside the card", () => {
  const src = (f: string) => readFileSync(join(import.meta.dir, `../src/${f}`), "utf8");
  const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
  expect(src("asks.tsx")).toMatch(/data-reply=\{rk\}[\s\S]*?<HoverReply k=\{rk\} \/>/);
  expect(src("asks.tsx")).toContain("replyOfLine(a.msgSeq, i, l.words)");
  expect(src("app.ts")).toContain("r.ask !== undefined ? { ask: r.ask }");
  // A long press on the line (a button that opens its task) still opens the menu.
  expect(src("reply.tsx")).toContain('closest("button:not(.ask-row):not(.subject-row):not(.tile), textarea, input, .tray, .imprint")');
  const i = css.indexOf("\n.asked .asked-line > .hover-reply {");
  expect(i).toBeGreaterThan(0);
  expect(css.slice(i, css.indexOf("}", i))).toContain("right: calc(100% + 13px)");
  expect(asksWords.zh["asks.reply"]).toBe("回复这一条");
  expect(asksWords.en["asks.reply"]).toBe("Reply to this one");
});
