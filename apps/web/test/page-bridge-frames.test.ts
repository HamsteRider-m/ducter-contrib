// #395: a page the file viewer shows is a frame inside Ducter's page in the iPhone and Android apps.
// The apps' bridges must never reach a frame: these read the shells' own sources and fail if a
// bridge script is put into every frame, if a message from a frame is believed, or if Android
// gains addJavascriptInterface (which WebView puts into every frame, whatever its origin).
//
// iOS (WebShell.swift): every WKUserScript is `forMainFrameOnly: true` (window.ducterNative is
// defined in the main frame only), and the `ducter` message handler, which WebKit offers to every
// frame of the page's content world, refuses a message unless `frameInfo.isMainFrame` and the
// frame's origin is this Ducter's.
// Android (MainActivity.kt): the bridge is a WebMessageListener and a document-start script, both
// limited to this Ducter's origin (an opaque-origin frame matches no rule: Chromium's OriginMatcher
// tests the origin's URL, empty for an opaque origin), the listener answers the main frame only
// (`isMain`), and the script gives a frame nothing.
import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../../..");
const swift = readFileSync(join(root, "apps/ios/Ducter/WebShell.swift"), "utf8");
const androidDir = join(root, "apps/android/app/src/main/java/co/nowledge/ducter/android");
const kotlin = readFileSync(join(androidDir, "MainActivity.kt"), "utf8");

test("iPhone: every script the app puts in the page is for the main frame only", () => {
  const scripts = [...swift.matchAll(/WKUserScript\(([^)]*)\)/g)].map((m) => m[1]!);
  expect(scripts.length).toBeGreaterThan(0);
  for (const s of scripts) expect(s).toContain("forMainFrameOnly: true");
  expect(swift).not.toContain("forMainFrameOnly: false");
});

test("iPhone: the bridge refuses any message that isn't from this Ducter's main frame", () => {
  expect(swift).toMatch(/guard message\.frameInfo\.isMainFrame, let base = AppState\.shared\.base, message\.frameInfo\.securityOrigin\.host == base\.host,/);
  expect(swift.match(/addScriptMessageHandler\(/g)?.length).toBe(1);
  // "open" (a page's clicked link, asked by Ducter's page) opens only web and mail addresses outside.
  expect(swift).toMatch(/case "open":[\s\S]{0,600}\["http", "https", "mailto"\]\.contains\(scheme\), !isOurs\(u\)[\s\S]{0,80}openOutside\(u\)/);
});

test("Android: no addJavascriptInterface anywhere; the bridge answers this Ducter's main frame only", () => {
  for (const f of readdirSync(androidDir).filter((n) => n.endsWith(".kt"))) {
    expect({ f, has: readFileSync(join(androidDir, f), "utf8").includes("addJavascriptInterface") }).toEqual({ f, has: false });
  }
  expect(kotlin).toContain('WebViewCompat.addWebMessageListener(web, "ducterAndroid", setOf(origin)) { _, msg, _, isMain, reply -> if (isMain) onMessage(msg, reply) }');
  expect(kotlin).toContain("WebViewCompat.addDocumentStartJavaScript(web, shim(), setOf(origin))");
  // Never every origin.
  expect(kotlin).not.toMatch(/setOf\("\*"\)/);
  // The script gives a frame nothing, before anything else.
  expect(kotlin).toContain('return """(()=>{if(window.top!==window){try{delete window.ducterAndroid}catch(e){}return;}');
  expect(kotlin).toMatch(/"open" -> \{[\s\S]{0,400}setOf\("http", "https", "mailto"\) && !isOurs\(u\)/);
});
