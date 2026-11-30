// #294 Phase 3 (HamsteRider-m): 点选 / Point in Ducter's browser — the workbench's Browser page,
// a watch of the task's own tab. The view is frames, so the home reads what is under the person's
// click itself: DOM.getNodeForLocation at the frame's fraction, then the overlay's own describe code
// in an isolated world. Never input (the task's turn stays the task's), never a page script's say.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { BROWSER_POINT_FN, pagePointFence, type ServerFrame } from "@ducter/protocol";
import { createLive } from "../src/browser/live.ts";
import { createBrowserNotes } from "../src/browser/notes.ts";
import type { BrowserHost, RunningBrowser } from "../src/browser/host.ts";
import type { CdpConn } from "../src/browser/cdp.ts";
import { tempDir } from "./helpers.ts";

function rig(o: { nothing?: boolean; value?: unknown } = {}) {
  const td = tempDir();
  const calls: { method: string; params: any; sessionId?: string }[] = [];
  const url = "https://shop.example.com/cart?token=ghp_abcdefghijklmnop1234";
  const cdp: CdpConn = {
    async send(method, params = {}, sessionId) {
      calls.push({ method, params, ...(sessionId ? { sessionId } : {}) });
      if (method === "Target.attachToTarget") return { sessionId: "S1" };
      if (method === "Target.getTargetInfo") return { targetInfo: { url, title: "Cart" } };
      if (method === "Storage.getCookies") return { cookies: [] };
      if (method === "DOM.getNodeForLocation") {
        if (o.nothing) throw new Error("No node found at given location");
        return { backendNodeId: 42, frameId: "F-main" };
      }
      if (method === "Page.createIsolatedWorld") return { executionContextId: 7 };
      if (method === "DOM.resolveNode") return { object: { objectId: "obj-42" } };
      if (method === "Runtime.evaluate") return { result: { value: { url, route: "/cart?token=ghp_abcdefghijklmnop1234", viewport: "1280×800" } } };
      if (method === "Runtime.callFunctionOn")
        return {
          result: {
            value: o.value ?? {
              point: { id: "p1", selector: "#total", role: "", name: "合计 ¥128", attrs: { "aria-label": "合计 ¥128", onclick: "steal()" }, text: "合计 ¥128", html: '<b id="total">合计 ¥128</b>', note: "" },
              box: { x: 0.5, y: 0.25, w: 0.1, h: 0.05 },
            },
          },
        };
      return {};
    },
    on: () => () => {},
    onClose: () => () => {},
    closed: () => false,
    close() {},
  };
  const b: RunningBrowser = { name: "default", dir: join(td.dir, "p"), cdp, sessions: new Map(), gen: 1 };
  const tabs = { taskId: "t1", profile: "default", evidenceDir: "", downloads: "", tabs: ["T-a"], current: "T-a" };
  const host = {
    dataDir: td.dir,
    setLive() {},
    blind: () => false,
    ensure: async () => b,
    running: () => b,
    task: (id: string) => (id === "t1" ? tabs : undefined),
    newTab: async () => ({ b, targetId: "T-new", sessionId: "S-host" }),
    touch() {},
    about: (profile: string) => ({ device: "hel", name: "Chrome for Testing", version: "157.0.8103.38", profile }),
  } as unknown as BrowserHost;
  const live = createLive({
    host,
    notes: createBrowserNotes(),
    decisions: { get: () => ({ signIn: { site: "shop.example.com" } }), isPending: () => true, decide: () => {} },
    tasks: { get: (id) => (id === "t1" ? { title: "Fix the cart total", harness: "codex", attention: "working", place: { kind: "browser" } } : undefined) },
    persona: "default",
    maxFps: 1000,
  });
  const frames: ServerFrame[] = [];
  const sink = { send: (f: ServerFrame) => frames.push(f) };
  return { td, calls, live, sink, frames };
}

describe("点选 / Point in Ducter's browser (#294 Phase 3)", () => {
  test("the element under the click, read in an isolated world in the task's turn — never input", async () => {
    const r = rig();
    const id = (await r.live.watch(r.sink, "t1", { width: 1280, height: 800 }))!;
    const before = r.calls.length;
    const got = await r.live.point(r.sink, id, 0.5, 0.25);
    const now = r.calls.slice(before);
    // Nothing goes into the page: no input, no navigation, no script in the page's own world.
    expect(now.some((c) => c.method.startsWith("Input."))).toBe(false);
    expect(now.some((c) => c.method === "Page.navigate")).toBe(false);
    const at = now.find((c) => c.method === "DOM.getNodeForLocation")!;
    expect(at.sessionId).toBe("S1");
    expect(at.params).toMatchObject({ x: 640, y: 200, includeUserAgentShadowDOM: false });
    expect(now.find((c) => c.method === "Page.createIsolatedWorld")!.params).toMatchObject({ frameId: "F-main" });
    expect(now.find((c) => c.method === "DOM.resolveNode")!.params).toEqual({ backendNodeId: 42, executionContextId: 7 });
    const call = now.find((c) => c.method === "Runtime.callFunctionOn")!;
    expect(call.params).toMatchObject({ objectId: "obj-42", functionDeclaration: BROWSER_POINT_FN, returnByValue: true });
    expect(now.some((c) => c.method === "Runtime.releaseObject")).toBe(true);
    // The pin: cleaned (only allowlisted attributes), its own id, its page the tab's (keys hidden).
    expect(got.point).toMatchObject({ id: "b1", selector: "#total", name: "合计 ¥128", attrs: { "aria-label": "合计 ¥128" }, page: { in: "browser", viewport: "1280×800" } });
    expect(got.point!.attrs.onclick).toBeUndefined();
    expect(got.point!.page!.url).not.toContain("abcdefghijklmnop");
    expect(got.point!.page!.route).not.toContain("abcdefghijklmnop");
    expect(got.box).toEqual({ x: 0.5, y: 0.25, w: 0.1, h: 0.05 });
    // The task's fence says where it was seen.
    expect(pagePointFence([got.point!])).toContain("in Ducter's browser");
    expect(pagePointFence([got.point!])).toContain("seen: in Ducter's browser");
    r.td.cleanup();
  });

  test("each pin gets its own id; nothing there says so; a page's odd answer is no pin", async () => {
    const r = rig();
    const id = (await r.live.watch(r.sink, "t1", { width: 1280, height: 800 }))!;
    expect((await r.live.point(r.sink, id, 0.1, 0.1)).point!.id).toBe("b1");
    expect((await r.live.point(r.sink, id, 0.2, 0.1)).point!.id).toBe("b2");
    const r2 = rig({ nothing: true });
    const id2 = (await r2.live.watch(r2.sink, "t1"))!;
    expect(await r2.live.point(r2.sink, id2, 0.5, 0.5)).toEqual({ message: "nothing there" });
    const r3 = rig({ value: "<script>" });
    const id3 = (await r3.live.watch(r3.sink, "t1"))!;
    expect((await r3.live.point(r3.sink, id3, 0.5, 0.5)).point).toBeUndefined();
    r.td.cleanup();
    r2.td.cleanup();
    r3.td.cleanup();
  });

  test("the browser's describe code is the overlay's own, one source of truth, and parses", async () => {
    const { APP_POINT_DESCRIBE_JS, APP_POINT_JS } = await import("@ducter/protocol");
    expect(APP_POINT_JS).toContain(APP_POINT_DESCRIBE_JS);
    expect(BROWSER_POINT_FN).toContain(APP_POINT_DESCRIBE_JS);
    expect(() => new Function(`return (${BROWSER_POINT_FN})`)).not.toThrow();
  });

  test("only the socket that opened the watch, and only a watch (never a sign-in's page)", async () => {
    const r = rig();
    const id = (await r.live.watch(r.sink, "t1"))!;
    const other = { send: () => {} };
    expect((await r.live.point(other, id, 0.5, 0.5)).point).toBeUndefined();
    const sign = (await r.live.open(r.sink, "d1"))!;
    const before = r.calls.length;
    expect((await r.live.point(r.sink, sign, 0.5, 0.5)).point).toBeUndefined();
    expect(r.calls.slice(before).some((c) => c.method === "DOM.getNodeForLocation")).toBe(false);
    r.td.cleanup();
  });
});
