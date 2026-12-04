// The first hour's leftovers (research/264 findings 5, 7, 9): the hello once the home can think,
// Your devices' home row with nothing to think, and the pairing words before an address.
import { expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";
import { listWord } from "../src/sheet.ts";

const blind = "One thing first: I have nothing to think with yet. Sign in to Claude Code or Codex, or paste an API key below, and I'm ready.";
const text = `Good afternoon, I'm Ducter. Tell me anything you'd like done. ${blind}`;

test("the hello drops its blind line once the first screen says the home can think, and only then", async () => {
  const { A } = await import("../src/app.ts");
  const { helloText } = await import("../src/first-words.tsx");
  const was = A.S.first;
  try {
    const fw = { starts: [], blindLine: blind };
    A.S.first = undefined;
    expect(helloText(text, fw)).toBe(text); // nothing known yet: as said
    A.S.first = { visit: "first", line: { zh: "", en: "" }, starters: [], noBrain: true } as never;
    expect(helloText(text, fw)).toBe(text); // still blind
    A.S.first = { visit: "first", line: { zh: "", en: "" }, starters: [] } as never;
    expect(helloText(text, fw)).toBe("Good afternoon, I'm Ducter. Tell me anything you'd like done.");
    expect(helloText(text, { starts: [] })).toBe(text); // an older hello without the field
  } finally {
    A.S.first = was;
  }
});

test("Your devices: the home row says nothing can think yet, in the needs ink, zh and en", () => {
  const dv = { id: "local", name: "Mac", kind: "laptop", home: true, state: "awake", abilities: [], harnesses: [] } as never;
  for (const lang of ["zh", "en"] as const) {
    const L = strings(lang);
    expect(listWord(L, dv, { persona: "Ducter", running: 0, blind: true })).toEqual({ text: L.t("list.state.home.blind"), tone: "needs" });
    expect(listWord(L, dv, { persona: "Ducter", running: 0 })).toEqual({ text: L.t("list.state.home"), tone: "" });
    expect(L.t("list.state.home.blind")).not.toBe("list.state.home.blind");
  }
});

test("pairing with no address: the step before the concept, both languages", () => {
  for (const lang of ["zh", "en"] as const) {
    const L = strings(lang);
    for (const k of ["add.pair.noaddress", "add.pair.noaddress.off"]) expect(L.t(k, "Mac")).not.toBe(k);
    expect(L.t("add.pair.noaddress", "Mac")).toContain("Cloudflare");
  }
  expect(strings("en").t("add.pair.noaddress", "Mac")).not.toContain("Turn on From outside first");
});
