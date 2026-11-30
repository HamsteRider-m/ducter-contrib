// D-PENDING: Settings Batch A (design/reviews/2026-12-01-settings.md, ranks 1 and 4): the place.
// (1) Overview is the partner's line and what needs you, then the pane list — the facts card, the
// device and account maps and the usage tray all moved out (devices and accounts live in their own
// panes; the usage tray is on Partner now, its share said in words). The first pane row is within
// the first screen at 390.
// (2) From 1000 the web Settings is a page with the Mac's rail (same order as the Mac), not a phone
// sheet over a dimmed app: the frame is the whole window, the scrim is gone, the rail sits at the
// left and stays while the pane scrolls, and the pane's scrollbar is styled from tokens.
// Rendered under the real app.css in headless Chrome at 390 and 1180; the structural rules are in
// settings-r6.test.ts (the same Batch A).
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p): p is string => !!p && existsSync(p));

/** The list page at a phone's width: back, title, find, the brief (lead and one need), then the
 *  panes. Exactly the rows SettingsSheet draws; the first row must be within the first screen. */
const list390 = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;height:100%;background:var(--bg)}
:root{--safe-top:47px;--safe-bottom:0px}
</style></head><body>
<div class="scrim"></div>
<div class="sheet-frame settings-sheet">
  <div class="grab"></div>
  <div class="sheet">
    <div class="set-page" data-page="overview">
      <button class="set-back list-back"><span class="back-chev"><svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5l-3.5 3.5 3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>对话</button>
      <h2>设置</h2>
      <div class="find-field set-find"><svg class="lens" viewBox="0 0 16 16" aria-hidden="true"></svg><input id="set-find" placeholder="找设置" aria-label="找设置"></div>
      <div class="set-brief phone needs">
        <div class="sb-top"><span class="sb-face"><img src="app/art/ab_idle.webp" width="48" height="48" alt=""></span><p class="sb-lead">有一处要你看一眼。</p></div>
        <div class="set-card sb-needs">
          <span class="sb-need"><span class="sb-words">OOMOL 连不上了，它连着的账号我先看不到。</span><button class="btn secondary sm"><span class="lbl">去看看</span></button></span>
        </div>
      </div>
      <div class="set-card set-list">
        <button class="set-row" data-page="partner"><span class="g-tile"><img src="app/art/ab_idle.webp" width="40" height="40" alt=""></span><span class="grow"><b>伙伴</b><small>名字、想事情和做事的 AI agent、怎么说话</small></span><span class="chev"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5l3.5 3.5-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span></button>
        <button class="set-row" data-page="memory"><span class="grow"><b>记忆</b><small>我记得的关于你的事，和帮我记的 Nowledge Mem</small></span><span class="chev"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5l3.5 3.5-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span></button>
        <button class="set-row" data-page="notify"><span class="grow"><b>通知</b><small>什么时候找你、免打扰、你没回的时候</small></span><span class="chev"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5l3.5 3.5-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span></button>
      </div>
    </div>
    <button class="btn secondary sheet-close"><span class="lbl">关闭</span></button>
  </div>
</div>
<script>
window.__probe = () => {
  const first = document.querySelector('.set-list .set-row');
  const r = first.getBoundingClientRect();
  const railEl = document.querySelector('.settings-rail');
  const rail = railEl ? getComputedStyle(railEl).display : 'none';
  const scrim = getComputedStyle(document.querySelector('.scrim'));
  return { top: r.top, bottom: r.bottom, vh: innerHeight, rail: rail, scrim: scrim.display };
};
</script></body></html>`;

/** The wide Settings page: the Mac's rail (概览 first, then the panes) beside the pane, the frame
 *  the whole window and no scrim. The first rail tab must be within the first screen. */
const page1180 = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;height:100%;background:var(--bg)}
</style></head><body>
<div class="scrim"></div>
<div class="sheet-frame settings-sheet">
  <div class="grab"></div>
  <div class="sheet">
    <aside class="settings-rail" aria-label="设置">
      <button class="set-back list-back"><span class="back-chev"><svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5l-3.5 3.5 3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span>对话</button>
      <h2>设置</h2>
      <div class="find-field set-find"><svg class="lens" viewBox="0 0 16 16" aria-hidden="true"></svg><input id="set-find" placeholder="找设置" aria-label="找设置"></div>
      <div class="sr-tabs">
        <button class="sr-tab on" data-page=""><span class="g-tile"><img src="app/art/mini_awake.webp" width="40" height="40" alt=""></span><span class="grow"><b>概览</b></span><span class="knob"></span></button>
        <button class="sr-tab" data-page="partner"><span class="g-tile"><img src="app/art/ab_idle.webp" width="40" height="40" alt=""></span><span class="grow"><b>伙伴</b><small>名字、想事情和做事的 AI agent、怎么说话</small></span></button>
        <button class="sr-tab" data-page="memory"><span class="g-tile"><img src="app/art/ab_notebook.webp" width="40" height="40" alt=""></span><span class="grow"><b>记忆</b><small>我记得的关于你的事，和帮我记的 Nowledge Mem</small></span></button>
        <button class="sr-tab" data-page="notify"><span class="grow"><b>通知</b><small>什么时候找你、免打扰、你没回的时候</small></span></button>
      </div>
      <div class="sr-version">Ducter 0.1.120</div>
    </aside>
    <div class="set-page" data-page="overview">
      <div class="set-brief">
        <span class="sb-face"><img src="app/art/ab_idle.webp" width="88" height="88" alt=""></span>
        <div class="sb-says"><p class="sb-lead">都好好的，我在这儿。</p></div>
      </div>
      <p class="set-foot"><img src="app/art/ab_idle.webp" width="28" height="28" alt=""><span>想改什么，直接跟我说也行。</span></p>
    </div>
    <button class="btn secondary sheet-close"><span class="lbl">关闭</span></button>
  </div>
</div>
<script>
window.__probe = () => {
  const frame = document.querySelector('.sheet-frame').getBoundingClientRect();
  const first = document.querySelector('.sr-tab');
  const r = first.getBoundingClientRect();
  const scrim = getComputedStyle(document.querySelector('.scrim'));
  const rail = getComputedStyle(document.querySelector('.settings-rail'));
  const sheet = getComputedStyle(document.querySelector('.sheet'));
  return { top: r.top, bottom: r.bottom, vh: innerHeight, frame: { x: frame.x, w: frame.width, h: frame.height }, scrim: scrim.display, rail: rail.display, scrollbar: sheet.scrollbarColor };
};
</script></body></html>`;

/** Chrome's websocket for the page target (the same plumbing as settings-polish-geometry.test.ts). */
async function cdp(port: number) {
  for (let i = 0; i < 100; i++) {
    try {
      const v = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl: string };
      if (v.webSocketDebuggerUrl) return v.webSocketDebuggerUrl;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error("Chrome's debugging port never answered");
}

if (!CHROME) {
  test.skip("the first pane row is within the first screen (no Chrome or Chromium here)", () => {});
} else {
  describe("rendered: the first pane row is within the first screen, at 390 and 1180", () => {
    test("390: the sheet, and the list's first row inside the first screen; no rail", async () => {
      const dir = mkdtempSync(join(tmpdir(), "ducter-settings-place-"));
      const html = join(dir, "probe.html");
      const port = 9300 + Math.floor(Math.random() * 500);
      const proc = spawn(CHROME, [
        "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run",
        "--no-default-browser-check", "--hide-scrollbars", `--remote-debugging-port=${port}`,
        `--user-data-dir=${join(dir, "profile")}`, "about:blank",
      ], { stdio: "ignore" });
      try {
        const ws = new WebSocket(await cdp(port));
        await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("ws")))));
        let id = 0;
        const pend = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
        ws.onmessage = (m) => {
          const msg = JSON.parse(String(m.data));
          if (msg.id && pend.has(msg.id)) {
            const p = pend.get(msg.id)!;
            pend.delete(msg.id);
            msg.error ? p.bad(new Error(JSON.stringify(msg.error))) : p.ok(msg.result);
          }
        };
        const send = (method: string, params: Record<string, unknown> = {}) =>
          new Promise<any>((ok, bad) => {
            const n = ++id;
            pend.set(n, { ok, bad });
            ws.send(JSON.stringify({ id: n, method, params }));
          });
        const { targetId } = await send("Target.createTarget", { url: "about:blank" });
        const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
        const sc = (m: string, p: Record<string, unknown> = {}) =>
          new Promise<any>((ok, bad) => {
            const n = ++id;
            pend.set(n, { ok, bad });
            ws.send(JSON.stringify({ id: n, method: m, params: p, sessionId }));
          });
        await sc("Page.enable");
        await sc("Runtime.enable");
        // 390: the first pane row (伙伴, the list's first) is within the first screen.
        writeFileSync(html, list390);
        await sc("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
        await sc("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await sc("Page.navigate", { url: `file://${html}` });
        await Bun.sleep(250);
        let r = await sc("Runtime.evaluate", { expression: "window.__probe()", returnByValue: true });
        let v = r.result?.value as { top: number; bottom: number; vh: number; rail: string; scrim: string };
        expect(v.top, "390: the first row starts inside the screen").toBeGreaterThanOrEqual(0);
        expect(v.bottom, "390: the first pane row is within the first screen").toBeLessThanOrEqual(v.vh);
        expect(v.rail, "390: no rail below 1000").toBe("none");
        expect(v.scrim, "390: the sheet keeps its scrim").not.toBe("none");
        // 1180: the rail page — the frame is the whole window, the first rail tab in the first screen,
        // no scrim, and the pane's scrollbar is styled from tokens.
        writeFileSync(html, page1180);
        await sc("Emulation.setDeviceMetricsOverride", { width: 1180, height: 820, deviceScaleFactor: 1, mobile: false, screenWidth: 1180, screenHeight: 820 });
        await sc("Emulation.setTouchEmulationEnabled", { enabled: false });
        await sc("Page.navigate", { url: `file://${html}` });
        await Bun.sleep(250);
        r = await sc("Runtime.evaluate", { expression: "window.__probe()", returnByValue: true });
        v = r.result?.value as any;
        expect(v.top, "1180: the first rail tab starts inside the screen").toBeGreaterThanOrEqual(0);
        expect(v.bottom, "1180: the first rail tab is within the first screen").toBeLessThanOrEqual(v.vh);
        expect(v.frame.w, "1180: the frame is the whole window").toBe(1180);
        expect(v.frame.x, "1180: the frame starts at the window's left").toBe(0);
        expect(v.frame.h, "1180: the frame is full height").toBeGreaterThanOrEqual(819);
        expect(v.rail, "1180: the rail shows").not.toBe("none");
        expect(v.scrim, "1180: no dimmed conversation behind").toBe("none");
        expect(typeof v.scrollbar, "1180: the scrollbar is styled from tokens").toBe("string");
        expect(String(v.scrollbar || "").toLowerCase()).toContain("rgb");
        await send("Target.closeTarget", { targetId });
        ws.close();
      } finally {
        proc.kill("SIGKILL");
        rmSync(dir, { recursive: true, force: true });
      }
    }, 90000);
  });
}