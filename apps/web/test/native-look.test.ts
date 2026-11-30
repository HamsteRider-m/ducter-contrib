import { afterAll, expect, test } from "bun:test";
import { tellLook } from "../src/native.ts";

// #302: the home's active look's paper goes to the app, Android or iPhone (which keeps it for its
// next open's first frame); a browser gets nothing.
const g = globalThis as any;
afterAll(() => {
  delete g.ducterNative;
  delete g.ducterBridge;
  delete g.webkit;
});

test("the Android app gets both papers, and none for Pebble", () => {
  const sent: Record<string, unknown>[] = [];
  g.ducterNative = { platform: "android", version: "0.0.70", appId: "co.nowledge.ducter" };
  g.ducterBridge = { postMessage: async (m: Record<string, unknown>) => void sent.push(m) };
  tellLook({ light: "#F4F1EA", dark: "#0E1420" });
  tellLook(null);
  expect(sent).toEqual([
    { t: "look", light: "#F4F1EA", dark: "#0E1420" },
    { t: "look", light: "", dark: "" },
  ]);
  delete g.ducterBridge;
});

test("the iPhone app gets them too", () => {
  const sent: Record<string, unknown>[] = [];
  g.ducterNative = { platform: "ios", version: "0.0.71" };
  g.webkit = { messageHandlers: { ducter: { postMessage: async (m: Record<string, unknown>) => void sent.push(m) } } };
  tellLook({ light: "#EEF2F7", dark: "#0E131B" });
  expect(sent).toEqual([{ t: "look", light: "#EEF2F7", dark: "#0E131B" }]);
  delete g.webkit;
});

test("a browser: nothing is sent, nothing throws", () => {
  delete g.ducterNative;
  delete g.ducterBridge;
  delete g.webkit;
  expect(() => tellLook({ light: "#F4F1EA", dark: "#0E1420" })).not.toThrow();
});
