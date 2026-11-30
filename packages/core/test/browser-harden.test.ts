// D-PENDING without a Chrome: the home answers a task tab's JS dialog itself (dismissed, never
// accepted for the person), keeps it for the person while they hold the browser, and keeps what
// happened (a dialog, a new tab, a download) for the task's next action to say.
import { afterEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { createBrowserHost, type BrowserHost } from "../src/browser/host.ts";
import { fakeChrome, type FakeChrome } from "./fake-chrome.ts";
import { tempDir } from "./helpers.ts";

let host: BrowserHost | undefined;
let td: ReturnType<typeof tempDir> | undefined;
afterEach(async () => {
  await host?.stop();
  host = undefined;
  td?.cleanup();
  td = undefined;
});

async function setup(): Promise<{ host: BrowserHost; chrome: FakeChrome; targetId: string; sessionId: string }> {
  td = tempDir();
  const chrome = fakeChrome();
  host = createBrowserHost({ dataDir: td.dir, find: () => ({ path: "/opt/chrome", version: "157", source: "ducter" }), launch: chrome.launch, connect: chrome.connect, device: () => "hel", idleMs: 60_000 });
  host.attach("t1", { profile: "default", evidenceDir: join(td.dir, "ev"), downloads: join(td.dir, "dl") });
  const { targetId, sessionId } = await host.tab("t1");
  return { host, chrome, targetId, sessionId };
}

const dialog = (sessionId: string, type: string, message: string) => ({ method: "Page.javascriptDialogOpening", sessionId, params: { url: "https://shop.example/", message, type, hasBrowserHandler: true, defaultPrompt: "" } });
const handled = (c: FakeChrome) => c.calls.filter((x) => x.method === "Page.handleJavaScriptDialog");

describe("JS dialogs on a task's tab (D-PENDING)", () => {
  for (const type of ["alert", "confirm", "prompt", "beforeunload"]) {
    test(`a ${type} is dismissed, never accepted, and kept for the task's next action`, async () => {
      const { host, chrome, sessionId } = await setup();
      chrome.emit(dialog(sessionId, type, "Delete everything?"));
      await Bun.sleep(10);
      expect(handled(chrome)).toEqual([{ method: "Page.handleJavaScriptDialog", params: { accept: false }, sessionId }]);
      const ev = host.events("t1");
      expect(ev).toEqual([expect.objectContaining({ kind: "dialog", type, message: "Delete everything?" })]);
      expect(host.events("t1")).toEqual([]); // told once
    });
  }

  test("while the person holds the browser, the dialog is theirs; it is dismissed when they hand it back", async () => {
    const { host, chrome, sessionId } = await setup();
    host.setLive("default", "v1");
    chrome.emit(dialog(sessionId, "confirm", "Leave this page?"));
    await Bun.sleep(10);
    expect(handled(chrome)).toEqual([]);
    host.setLive("default", undefined);
    await Bun.sleep(10);
    expect(handled(chrome)).toHaveLength(1);
    expect(host.events("t1")).toEqual([expect.objectContaining({ kind: "dialog", type: "confirm" })]);
  });

  test("a dialog on a tab that isn't a task's is left alone", async () => {
    const { chrome } = await setup();
    chrome.emit(dialog("S-someone-else", "alert", "hi"));
    await Bun.sleep(10);
    expect(handled(chrome)).toEqual([]);
  });
});

describe("what happened, kept for the next action (D-PENDING)", () => {
  test("a tab the task's page opened becomes current and is said", async () => {
    const { host, chrome, targetId } = await setup();
    chrome.emit({ method: "Target.targetCreated", params: { targetInfo: { type: "page", targetId: "T-pop", openerId: targetId, url: "https://shop.example/help" } } });
    expect(host.task("t1")!.current).toBe("T-pop");
    expect(host.events("t1")).toEqual([expect.objectContaining({ kind: "tab", targetId: "T-pop" })]);
  });

  test("a download is said once it has landed, with its name, size and where", async () => {
    const { host, chrome, targetId, sessionId } = await setup();
    chrome.emit({ method: "Page.downloadWillBegin", sessionId, params: { frameId: targetId, guid: "g1", url: "https://shop.example/r.pdf", suggestedFilename: "r.pdf" } });
    chrome.emit({ method: "Browser.downloadWillBegin", params: { frameId: targetId, guid: "g1", url: "https://shop.example/r.pdf", suggestedFilename: "r.pdf" } });
    expect(host.downloading("t1")).toBe(1);
    expect(host.events("t1")).toEqual([]);
    chrome.emit({ method: "Browser.downloadProgress", params: { guid: "g1", totalBytes: 2048, receivedBytes: 2048, state: "completed", filePath: "/data/dl/r.pdf" } });
    expect(host.downloading("t1")).toBe(0);
    expect(host.events("t1")).toEqual([{ kind: "download", name: "r.pdf", bytes: 2048, path: "/data/dl/r.pdf", state: "completed" }]);
  });
});
