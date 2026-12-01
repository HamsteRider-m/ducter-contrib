// D758 (native feel, round 2): the page's paper reaches the app, so the iPhone's status bar
// (and Android's bar icons) follow the paper, not the phone's light/dark; and a message send gives
// the one light haptic a messaging app gives. The shells' own behaviour is checked with the Simulator
// probe (apps/ios/Ducter/NativeFeelProbe.swift) and the Android unit tests; this is the page's half.
import { afterAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { tellPaper } from "../src/native.ts";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const g = globalThis as any;
afterAll(() => {
  delete g.ducterNative;
  delete g.ducterBridge;
  delete g.webkit;
});

function android() {
  g.ducterNative = { platform: "android", version: "0.0.70", appId: "co.nowledge.ducter" };
  g.ducterBridge = { postMessage: async (m: Record<string, unknown>) => void sent.push(m) };
  const sent: Record<string, unknown>[] = [];
  return sent;
}

test("the app is told the paper the page is in: forced dark, forced light, or the phone's", () => {
  const sent = android();
  tellPaper("dark");
  tellPaper("light");
  tellPaper("system");
  expect(sent).toEqual([
    { t: "paper", paper: "dark" },
    { t: "paper", paper: "light" },
    { t: "paper", paper: "system" },
  ]);
  delete g.ducterBridge;
});

test("the iPhone app is told too", () => {
  const sent: Record<string, unknown>[] = [];
  g.ducterNative = { platform: "ios", version: "0.0.71" };
  g.webkit = { messageHandlers: { ducter: { postMessage: async (m: Record<string, unknown>) => void sent.push(m) } } };
  tellPaper("dark");
  expect(sent).toEqual([{ t: "paper", paper: "dark" }]);
  delete g.webkit;
});

test("a browser: nothing is sent, nothing throws", () => {
  delete g.ducterNative;
  delete g.ducterBridge;
  delete g.webkit;
  expect(() => tellPaper("light")).not.toThrow();
});

test("the page's first hello and a change in Settings both tell the app", () => {
  // The look arrives on a themes frame, which an older home may never send: the paper setting is
  // the device's own, so it goes on the hello too, and at once when it changes (D758).
  expect(src("main.tsx")).toContain("tellPaper(");
  const set = src("settings-more.tsx");
  const fn = set.slice(set.indexOf("export function setPaper("), set.indexOf("/** 浅色和深色") > 0 ? set.indexOf("export function PaperRow") : undefined);
  expect(fn).toContain("tellPaper(");
});

test("a toggle gives one light haptic, like a phone's own switch", () => {
  // D758: the shared switch (controls.tsx) is where every toggle in the app gets it, once.
  expect(src("controls.tsx")).toContain('haptic("light")');
});

test("a message send gives one light haptic, as a messaging app does", () => {
  const app = src("app.ts");
  // The composer's send to the partner, and the one into an opened task.
  expect(app).toMatch(/sendMessage\(text: string[\s\S]{0,1600}haptic\("light"\)/);
  expect(app).toMatch(/sendToTask\([\s\S]{0,1600}haptic\("light"\)/);
});

test("a key handler never eats a Chinese IME's composition (the audit's guard, already fine)", () => {
  // Pinyin composition fires Enter/arrow keys while `isComposing` is true; the composer and the
  // shelf's field must leave those to the IME, never send or move.
  expect(src("composer.tsx")).toContain("!e.isComposing");
  expect(src("apps-shelf.tsx")).toContain("!e.isComposing");
});

test("the send haptic is the one the shell already knows (light), not a new word", () => {
  const app = src("app.ts");
  expect(app).toContain('haptic("light")');
  expect(src("native.ts")).toContain('"light" | "success" | "warning"');
});
