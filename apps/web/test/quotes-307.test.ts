// #307 (D-PENDING, HamsteRider-m): 引用 / Quote in the web and phone client (design/remarks.md).
// Source-level checks (the real behaviour is walked in headless Chrome for the shots,
// shot-quotes307.ts): one quiet 引用 pill on a selection, in place of 回复这段; a selection across
// two messages is one chip per message; the phone's Select text sheet offers 引用 first while
// words are selected; the chips are Point's shared chip with × and Clear, at most 8; the note's
// keys (Enter saves, ⌘/Ctrl+Enter sends, Esc closes, never while an IME composes); the send
// carries them (and the outbox and a resend); the sent bubble shows them without ×, a tap finds
// the message; the words in both languages; tokens only.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const reply = src("reply.tsx");
const quotes = src("quotes.tsx");
const chips = src("point-chips.tsx");
const views = src("views.tsx");
const app = src("app.ts");
const store = src("store.ts");
const outbox = src("outbox.ts");
const words = src("i18n-quotes.ts");
const css = readFileSync(new URL("../static/app.css", import.meta.url), "utf8");
const ui = readFileSync(new URL("../../../design/ui.md", import.meta.url), "utf8");

test("one action on a selection: 引用 / Quote replaces 回复这段 / Reply to this part", () => {
  expect(reply).not.toContain("export function PartReply");
  expect(reply).not.toContain('t("reply.part")');
  expect(src("i18n.ts")).not.toContain('"reply.part"');
  expect(quotes).toContain("export function QuotePill");
  expect(quotes).toContain('t("quote.action")');
  expect(quotes).toContain('class="quote-pill"');
  expect(views).toContain("{wide && <QuotePill scroller={scroller} />}");
  // Tab reaches it from a keyboard selection.
  expect(quotes).toContain('ev.key === "Tab"');
});

test("a selection across messages becomes one quote per message, in order; a card's own words never", () => {
  expect(quotes).toContain('querySelectorAll<HTMLElement>("[data-reply]")');
  expect(quotes).toContain("range.intersectsNode(el)");
  expect(quotes).toContain("export function partsOf");
  // The copy and reply pebbles, an imprint, a picture or file card are never quoted as words.
  expect(quotes).toContain(".code-copy, .hover-reply, .imprint, .media, .quote-chips");
  // From a code block: marked code (the chip in mono), its lines kept.
  expect(quotes).toContain('closest("pre")');
});

test("the phone: Select text's bar shows 引用 first while words are selected", () => {
  const sheet = reply.slice(reply.indexOf("export function SelectText"), reply.indexOf("export function HoverReply"));
  expect(sheet).toContain('t("quote.action")');
  expect(sheet.indexOf('t("quote.action")')).toBeLessThan(sheet.indexOf('t("conv.select.done")'));
  expect(sheet).toContain("picked &&");
  expect(sheet).toContain("A.addQuotes(");
  expect(sheet).toContain('<Btn kind="primary"'); // the shared button
});

test("the chips are Point's shared chip: numbered, ×, Clear from two, at most 8", () => {
  expect(chips).toContain("export interface ChipItem");
  expect(chips).toContain("items?: ChipItem[]");
  expect(chips).toContain('class="ref-chip k-point"'); // unchanged for pins
  expect(quotes).toContain("<PointChips");
  expect(quotes).toContain("onClear={A.quotes.length > 1 ?");
  expect(app).toContain("QUOTES_MAX");
  expect(app).toContain('this.toast(this.L.t("quote.max"))');
  // PointChips is in ui.md's D161 table, web and Mac.
  expect(ui).toMatch(/\| [^|]*[Nn]umbered chips[^|]*\| `appWinPointChips`[^|]*\| `PointChips`/);
});

test("the note: Enter saves and goes back to reading, ⌘/Ctrl+Enter sends, Esc closes; never while an IME composes", () => {
  expect(quotes).toContain("ev.isComposing || ev.keyCode === 229");
  expect(quotes).toContain('ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)');
  expect(quotes).toContain('ev.key === "Escape"');
  expect(quotes).toContain('t("quote.note.place")');
  expect(quotes).toContain("<Field"); // the shared one-line field
  expect(quotes).toContain("QUOTE_NOTE_MAX");
});

test("the send carries the quotes (the outbox and a resend too); quotes alone may be sent", () => {
  expect(views).toContain("const quoted = !taskId && !!A.quotes.length;");
  expect(views).toContain("canSend={canSend || quoted}");
  expect(app).toContain("if (!text && !pics.length && !quotes.length) return false;");
  expect(app).toContain("...(quotes.length ? { quotes: quotes.map(quoteWant) } : {})");
  expect(outbox).toContain("quotes?: QuoteWant[]");
  expect(store).toContain("...(p.quotes?.length ? { quotes: p.quotes } : {})");
  // Kept per partner while switching (as the reply is).
  expect(app).toContain("quotes: this.quotes");
});

test("the sent bubble: the same chips without ×, a tap finds the message", () => {
  expect(views).toContain("<SentQuotes quotes={quotes} />");
  expect(quotes).toContain("export function SentQuotes");
  expect(quotes).toContain("A.jumpTo(q.seq)");
});

test("the words, in both languages", () => {
  for (const [k, zh, en] of [
    ["quote.action", "引用", "Quote"],
    ["quote.note.place", "说说这段（可以不写）", "About this part (optional)"],
    ["quote.chips", "引用的几段", "Quoted parts"],
    ["quote.remove", "去掉这段引用", "Remove this quote"],
    ["quote.clear", "清空", "Clear"],
    ["quote.clear.about", "清空全部引用", "Clear all quotes"],
    ["quote.max", "一次最多引用 8 段", "Up to 8 quotes at a time"],
  ]) {
    expect(words).toContain(`"${k}": "${zh}"`);
    expect(words).toContain(`"${k}": "${en}"`);
  }
});

test("the pill, the note and the sent chips are tokens only", () => {
  const mine = css.split("\n}").filter((r) => /\.quote-pill|\.quote-note|\.quote-chips|\.sent-quotes/.test(r.split("{")[0] ?? ""));
  expect(mine.length).toBeGreaterThan(3);
  for (const r of mine) expect(r).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/);
});
