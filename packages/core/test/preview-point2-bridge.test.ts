// D706 (#294, HamsteRider-m, Phase 2): the injected overlay under a strict page CSP, in real
// Chrome, through the real preview proxy. The page allows only same-origin scripts and styles
// (`script-src 'self'; style-src 'self'`), no inline anything; the proxy's opt-in tag is a
// same-origin external script, and the overlay's closed shadow root uses adopted stylesheets, so
// the overlay comes up and a pin posts — with no CSP directive added and no page source edited.
// Off, the same page carries no overlay. (Skipped where there is no Chrome, like the app bridge.)
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { createPreviews, loopbackOf } from "../src/preview.ts";
import { connectCdp } from "../src/browser/cdp.ts";
import { launchChrome } from "../src/browser/chrome.ts";

const CHROME = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));

let stop: (() => void) | undefined;
afterEach(() => stop?.());

test("a strict CSP page: the same-origin overlay comes up and a pin posts; off, none", async () => {
  if (!CHROME) return; // no Chrome here: the proxy's rules are unit-tested above
  const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/s.css"><title>CSP</title></head><body><h1 id="t">Total ¥96</h1><button id="go">Go</button></body></html>`;
  const page = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const u = new URL(req.url);
      if (u.pathname === "/s.css") return new Response("body{font:16px sans-serif;padding:20px}", { headers: { "content-type": "text/css" } });
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'" } });
    },
  });
  const pv = createPreviews({ hostname: "127.0.0.1", route: () => ({ here: true }), loopback: loopbackOf });
  stop = () => (page.stop(true), pv.close());
  const { previewPort, token } = pv.open("t9", page.port!);
  const prof = mkdtempSync(join(tmpdir(), "point2-csp-"));
  const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-gpu", "--disable-crash-reporter"] });
  stop = () => (chrome.proc.kill(), rmSync(prof, { recursive: true, force: true }), page.stop(true), pv.close());
  const conn = await connectCdp(chrome.wsUrl);
  if (!conn) throw new Error("no CDP");
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  const ev = (x: string) => conn.send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
  const waitFor = async (x: string, want = true) => {
    for (let i = 0; i < 100; i++) {
      const v = await ev(x).catch(() => undefined);
      if (v === want) return v;
      await new Promise((r) => setTimeout(r, 80));
    }
    return ev(x).catch(() => undefined);
  };

  // Point on before the page loads: its HTML answer carries the opt-in script.
  pv.point("t9", page.port!, true, { origin: `http://127.0.0.1:${previewPort}`, dark: false, lang: "en" });
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${previewPort}/__ducter/enter/${token}` }, sid);
  expect(await waitFor('!!document.getElementById("__ducter_point")')).toBe(true);
  // The page's own strict CSP did not stop it (same-origin script, adopted stylesheets).
  expect(await ev('getComputedStyle(document.getElementById("__ducter_point")).position')).toBe("fixed");
  await ev('window.__pts=[];addEventListener("message",(e)=>{if(e.data&&e.data.ducterPoint===true)window.__pts.push(e.data)})');
  // A pin posts the payload (this top-level page is its own parent, so it hears its own origin).
  await ev(`(()=>{const r=document.getElementById("t").getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;document.dispatchEvent(new PointerEvent("pointerdown",{clientX:x,clientY:y,bubbles:true,button:0}));document.dispatchEvent(new PointerEvent("pointerup",{clientX:x,clientY:y,bubbles:true,button:0}));})()`);
  const got = await waitFor("window.__pts.length > 0");
  expect(got).toBe(true);
  const pin = (await ev("window.__pts[0]")) as { t: string; point: { id: string; selector: string; text: string; page?: { route: string; viewport: string } } };
  expect(pin.t).toBe("point");
  expect(pin.point.selector).toContain("#t");
  expect(pin.point.text).toContain("Total");
  expect(pin.point.page?.route).toBe("/");
  expect(pin.point.page?.viewport).toMatch(/×/);

  // Off and reloaded: the page is served untouched and the overlay is gone.
  pv.point("t9", page.port!, false);
  await conn.send("Page.reload", {}, sid);
  expect(await waitFor('!!document.getElementById("__ducter_point")')).toBe(false);
  expect(await ev('!!document.getElementById("t")')).toBe(true);
  conn.close();
}, 30_000); // a real Chrome start and two page loads
