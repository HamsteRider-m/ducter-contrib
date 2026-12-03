// #395: an HTML file in the file viewer (page-frame.tsx): the page's frame is sandboxed with
// PAGE_SANDBOX and nothing else, 看原文 / 看排版 switches it with its source, and a link the person
// clicks in it opens outside Ducter (the apps' own way, else a new tab with no opener), only from
// that frame, only a real web or mail address, at most one a second.
import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { onPageMessage, openOutside, resetOpenOutside } from "../src/page-frame.tsx";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const g = globalThis as Record<string, unknown>;
const saved = { open: g.open, window: g.window, ducterNative: g.ducterNative, ducterBridge: g.ducterBridge };
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) v === undefined ? delete g[k] : (g[k] = v);
  resetOpenOutside();
});

test("the frame is sandboxed with PAGE_SANDBOX only, at the page's own address, no referrer", () => {
  const s = src("page-frame.tsx");
  expect(s).toContain("sandbox={PAGE_SANDBOX}");
  expect(s).toContain('referrerpolicy="no-referrer"');
  expect(s).toContain("`${mediaUrl(m)}&page=1`");
  // No other sandbox, no srcdoc (it would take this page's own policy and origin rules).
  expect(s.match(/sandbox=/g)?.length).toBe(1);
  expect(s).not.toContain("srcdoc");
  expect(s).not.toContain("allow-same-origin");
});

test("看原文 / 看排版: the page by default, its source on the switch, found in its source", () => {
  const s = src("fileview.tsx");
  expect(s).toContain('const canToggle = (kind === "markdown" || kind === "table" || kind === "page") && text != null;');
  expect(s).toMatch(/kind === "page" && !source \? \(\s*<PageBody m=\{m\} name=\{name\} \/>\s*\) : source \|\| kind === "text" \?/);
  expect(s).toContain('(kind === "page" && source)');
});

test("only the frame's own message, only a real address, is a link to open", () => {
  const win = {};
  const frame = { contentWindow: win } as unknown as HTMLIFrameElement;
  const home = "http://127.0.0.1:7777/app";
  const msg = { ducterPage: "open", href: "https://github.com/wey-gu/ducter/issues/395" };
  expect(onPageMessage({ source: win as MessageEventSource, data: msg }, frame, home)).toBe(msg.href);
  expect(onPageMessage({ source: {} as MessageEventSource, data: msg }, frame, home)).toBeUndefined();
  expect(onPageMessage({ source: null, data: msg }, frame, home)).toBeUndefined();
  expect(onPageMessage({ source: win as MessageEventSource, data: { ducterPage: "open", href: "javascript:alert(1)" } }, frame, home)).toBeUndefined();
  expect(onPageMessage({ source: win as MessageEventSource, data: { ducterPage: "open", href: "http://127.0.0.1:7777/api/state" } }, frame, home)).toBeUndefined();
  expect(onPageMessage({ source: win as MessageEventSource, data: msg }, null, home)).toBeUndefined();
});

test("a link opens outside: a new tab with no opener in a browser, at most one a second", async () => {
  const opened: unknown[][] = [];
  g.window = { open: (...a: unknown[]) => void opened.push(a) };
  delete g.ducterNative;
  expect(await openOutside("https://example.org/a", 10_000)).toBe(true);
  expect(opened).toEqual([["https://example.org/a", "_blank", "noopener,noreferrer"]]);
  // A page posting again at once opens nothing more.
  expect(await openOutside("https://example.org/b", 10_400)).toBe(false);
  expect(await openOutside("https://example.org/c", 11_200)).toBe(true);
  expect(opened.length).toBe(2);
});

test("in the iPhone or Android app, the app opens it on the phone; an older app falls back to a tab", async () => {
  const asked: unknown[] = [];
  const opened: unknown[][] = [];
  g.window = { open: (...a: unknown[]) => void opened.push(a) };
  g.ducterNative = { platform: "ios", version: "0.1.162" };
  let answer: unknown = { ok: true };
  g.ducterBridge = { postMessage: async (m: unknown) => (asked.push(m), answer) };
  expect(await openOutside("https://example.org/a", 20_000)).toBe(true);
  expect(asked).toEqual([{ t: "open", url: "https://example.org/a" }]);
  expect(opened).toEqual([]);
  answer = undefined; // an app from before #395 doesn't know "open"
  expect(await openOutside("https://example.org/b", 30_000)).toBe(true);
  expect(opened).toEqual([["https://example.org/b", "_blank", "noopener,noreferrer"]]);
});
