import { afterAll, expect, test } from "bun:test";
import { tellLook } from "../src/native.ts";

// #302: the home's active look's paper goes to the Android app (which keeps it for its next open's
// first frame); a browser and the iPhone app get nothing.
const g = globalThis as any;
afterAll(() => {
  delete g.ducterNative;
  delete g.ducterBridge;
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
});

test("a browser and the iPhone app: nothing is sent", () => {
  const sent: unknown[] = [];
  delete g.ducterNative;
  delete g.ducterBridge;
  tellLook({ light: "#F4F1EA", dark: "#0E1420" });
  g.ducterNative = { platform: "ios", version: "0.0.71" };
  g.ducterBridge = { postMessage: async (m: unknown) => void sent.push(m) };
  tellLook({ light: "#F4F1EA", dark: "#0E1420" });
  expect(sent).toEqual([]);
});
