// D704 (#294, HamsteRider-m): the shots of 点选 / Point in the web and
// phone client. Drives a real client (demo-apps-point294.ts) in headless Chrome
// over CDP: opens the app sheet, turns 点选 on, hovers the total, drops two pins
// with notes, Esc, and the composer with the pins as chips — light and dark, zh
// and en, at the phone widths (320, 390, 430); each PNG under 4096 px, into
// .shots/point294/ (DUCTER_SHOTS_DIR overrides).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-point294.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";
import { appDocument } from "@ducter/protocol";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "point294");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

/** One app sheet open in a fresh target: the page's flat session and the app frame's own flat
 *  session (the app page is an opaque-origin iframe, its own target under site isolation). */
async function openSheet(conn: CdpConn, url: string, o: { w: number; dark: boolean; lang: string }): Promise<{ sid: string; app: string }> {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  await conn.send("Emulation.setDeviceMetricsOverride", { width: o.w, height: 844, deviceScaleFactor: 2, mobile: false, screenWidth: o.w, screenHeight: 844 }, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: o.dark ? "dark" : "light" }] }, sid);
  // A phone is a touch screen: the overlay's bar offers 完成 / Done, not an Esc key.
  await conn.send("Emulation.setTouchEmulationEnabled", { enabled: o.w <= 500, maxTouchPoints: 2 }, sid);
  await conn.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sid);
  // The client's language is its own stored choice (headless Chrome speaks en): set it before the sheet.
  const origin = new URL(url).origin;
  await conn.send("Page.navigate", { url: origin + "/" }, sid);
  for (let i = 0; i < 60; i++) {
    const ready = await evalIn(conn, "document.readyState", sid).catch(() => undefined);
    if (ready === "complete") break;
    await sleep(100);
  }
  await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(o.lang)})`, sid);
  const child: string[] = [];
  const ctxs: Ctx[] = [];
  const hub = conn.on((e) => {
    if (e.method === "Target.attachedToTarget" && e.params.targetInfo.type === "iframe") child.push(e.params.sessionId);
    if (e.sessionId === sid && e.method === "Runtime.executionContextCreated") ctxs.push({ id: e.params.context.id });
  });
  await conn.send("Page.navigate", { url }, sid);
  for (let i = 0; i < 160; i++) {
    const sheet = await evalIn(conn, '!!document.querySelector(".app-sheet")', sid);
    if (sheet) break;
    await sleep(120);
  }
  let app = "";
  for (let i = 0; i < 120 && !app; i++) {
    for (const cs of child) {
      try {
        await conn.send("Runtime.enable", {}, cs);
        // A phone is a touch screen here too (the overlay's bar reads the app frame's own pointer).
        if (o.w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, cs);
        const r = await conn.send("Runtime.evaluate", { expression: 'typeof ducter!=="undefined"&&!!document.getElementById("total")', returnByValue: true }, cs);
        if (r?.result?.value === true) {
          app = cs;
          break;
        }
      } catch {}
    }
    if (!app) await sleep(120);
  }
  hub();
  if (!app) throw new Error("the app frame never answered");
  return { sid, app };
}
const appEval = (conn: CdpConn, sess: string, expr: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true }, sess).then((r) => r?.result?.value);
const rectOf = (conn: CdpConn, sess: string, sel: string) =>
  appEval(conn, sess, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`);

/** The point in page coordinates of the center of sel inside the app frame (the frame's own
 *  position plus the element's, both in CSS px): where a real mouse event must land. */
async function pagePoint(conn: CdpConn, pageSess: string, appSess: string, sel: string): Promise<{ x: number; y: number }> {
  const frame = await evalIn(conn, `(()=>{const r=document.querySelector(".app-frame").getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, pageSess);
  const r0 = await rectOf(conn, appSess, sel);
  if (r0 && (r0.y < 4 || r0.y + r0.h > 800)) {
    await appEval(conn, appSess, `document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:"center"})`);
    await sleep(200);
  }
  const r = await rectOf(conn, appSess, sel);
  if (!r) throw new Error(`nothing at ${sel}`);
  return { x: frame.x + r.x + r.w / 2, y: frame.y + r.y + r.h / 2 };
}

/** A point at a fraction of sel's own box (the marquee needs both x and y to span). */
async function pagePointAt(conn: CdpConn, pageSess: string, appSess: string, sel: string, fx: number, fy: number): Promise<{ x: number; y: number }> {
  const frame = await evalIn(conn, `(()=>{const r=document.querySelector(".app-frame").getBoundingClientRect();return{x:r.left,y:r.top};})()`, pageSess);
  const r = await rectOf(conn, appSess, sel);
  if (!r) throw new Error(`nothing at ${sel}`);
  return { x: frame.x + r.x + r.w * fx, y: frame.y + r.y + r.h * fy };
}

async function hover(conn: CdpConn, pageSess: string, appSess: string, sel: string) {
  const p = await pagePoint(conn, pageSess, appSess, sel);
  await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y }, pageSess);
  await sleep(120);
}

async function tap(conn: CdpConn, pageSess: string, appSess: string, sel: string) {
  const p = await pagePoint(conn, pageSess, appSess, sel);
  await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y }, pageSess);
  await conn.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", clickCount: 1 }, pageSess);
  await conn.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", clickCount: 1 }, pageSess);
  await sleep(150);
}

/** A mouse drag across two elements; `shootMid` captures the marquee while the button is held. */
async function dragMarquee(conn: CdpConn, pageSess: string, appSess: string, from: string, to: string, shootMid: () => Promise<void>) {
  const a = await pagePointAt(conn, pageSess, appSess, from, 0.04, 0.08);
  const b = await pagePointAt(conn, pageSess, appSess, to, 0.96, 0.92);
  await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x, y: a.y }, pageSess);
  await conn.send("Input.dispatchMouseEvent", { type: "mousePressed", x: a.x, y: a.y, button: "left", clickCount: 1 }, pageSess);
  for (let i = 1; i <= 6; i++) {
    await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x + ((b.x - a.x) * i) / 6, y: a.y + ((b.y - a.y) * i) / 6, button: "left" }, pageSess);
    await sleep(35);
  }
  await sleep(250);
  await shootMid();
  await conn.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: 1 }, pageSess);
  await sleep(350);
}

async function typeNote(conn: CdpConn, sid: string, text: string) {
  await conn.send("Input.insertText", { text }, sid);
  await sleep(80);
  await conn.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r" }, sid).catch(() => {});
  await conn.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }, sid).catch(() => {});
  await sleep(120);
}

async function esc(conn: CdpConn, sess: string) {
  await appEval(conn, sess, 'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
}

async function shoot(conn: CdpConn, o: { sid: string; w: number; dark: boolean }, name: string) {
  await conn.send("Emulation.setDeviceMetricsOverride", { width: o.w, height: 844, deviceScaleFactor: 2, mobile: false, screenWidth: o.w, screenHeight: 844 }, o.sid);
  await sleep(180);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, o.sid);
  const file = join(OUT, `${name}${o.w}-${o.dark ? "dark" : "light"}.png`);
  writeFileSync(file, Buffer.from(shot.data, "base64"));
  console.log("shot", file);
}

interface Demo {
  kill: () => void;
  id: string;
  port: number;
}
async function startDemo(lang: string, port: number): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), "point294-data-"));
  const proc = spawn("bun", ["apps/web/demo-apps-point294.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DUCTER_SHOT: OUT },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const id = await new Promise<string>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => {
      const m = /APP_ID=(\S+)/.exec(String(d));
      if (m) clearTimeout(tm), res(m[1]!);
    });
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break;
    } catch {}
    await sleep(100);
  }
  return { kill: () => proc.kill(), id, port };
}

async function runLang(lang: string) {
  const demo = await startDemo(lang, 7990 + (lang === "zh" ? 0 : 2));
  const prof = mkdtempSync(join(tmpdir(), "point294-cdp-"));
  console.log("step launch chrome");
    const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
  console.log("step cdp connect");
    const conn = await connectCdp(chrome.wsUrl);
  if (!conn) throw new Error("cdp");
  try {
    const base = `http://127.0.0.1:${demo.port}/#app=${demo.id}`;
    const meta = lang === "zh" ? { n1: "把合计放大", n2: "这一行小一点" } : { n1: "Make the total bigger", n2: "Make this line smaller" };
    const tag = (state: string, w: number, dark: boolean) => `${state}-web-${lang}-${dark ? "dark" : "light"}`;

    // ---- light: at rest (320 / 390 / 430), then the point flow at 390.
    const light = await openSheet(conn, base, { w: 390, dark: false, lang });
    await evalIn(conn, 'window.__pts=[];window.__errs=[];addEventListener("message",(e)=>{if(e.data&&e.data.t==="point")window.__pts.push(e.data.point);if(e.data&&e.data.t==="error")window.__errs.push(e.data.text)})', light.sid);
    await shoot(conn, { sid: light.sid, w: 390, dark: false }, tag("rest", 390, false));
    await shoot(conn, { sid: light.sid, w: 320, dark: false }, tag("rest", 320, false));
    await shoot(conn, { sid: light.sid, w: 430, dark: false }, tag("rest", 430, false));
    await shoot(conn, { sid: light.sid, w: 1180, dark: false }, tag("rest", 1180, false));

    await evalIn(conn, 'document.querySelector(".app-point").click()', light.sid);
    await sleep(250);
    await hover(conn, light.sid, light.app, "#total");
    await sleep(300);
    await shoot(conn, { sid: light.sid, w: 390, dark: false }, tag("hover", 390, false));

    await tap(conn, light.sid, light.app, "#total");
    await typeNote(conn, light.sid, meta.n1);
    await tap(conn, light.sid, light.app, "#next");
    await typeNote(conn, light.sid, meta.n2);
    await sleep(200);
    await shoot(conn, { sid: light.sid, w: 390, dark: false }, tag("pins", 390, false));
    // Hovering a pin's badge shows its note as the tooltip (never drawn on the page by default).
    const nr = await rectOf(conn, light.app, "#next");
    if (nr) {
      const fr = await evalIn(conn, `(()=>{const r=document.querySelector(".app-frame").getBoundingClientRect();return{x:r.left,y:r.top};})()`, light.sid);
      await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: fr.x + nr.x + nr.w - 20 + 11, y: fr.y + nr.y - 20 + 11 }, light.sid);
      await sleep(250);
      await shoot(conn, { sid: light.sid, w: 390, dark: false }, tag("tip", 390, false));
    }
    console.log("pins posted:", JSON.stringify(await evalIn(conn, "window.__pts", light.sid)));
    console.log("page errors:", JSON.stringify(await evalIn(conn, "window.__errs", light.sid)));

    // Esc with pins queued opens the composer by itself (PR #311): no second tap.
    await esc(conn, light.app);
    for (let i = 0; i < 80; i++) {
      if (await evalIn(conn, 'document.querySelector(".app-foot.open")', light.sid)) break;
      await sleep(120);
    }
    await sleep(300);
    await shoot(conn, { sid: light.sid, w: 390, dark: false }, tag("composer", 390, false));
    await shoot(conn, { sid: light.sid, w: 320, dark: false }, tag("composer", 320, false));
    await shoot(conn, { sid: light.sid, w: 1180, dark: false }, tag("composer", 1180, false));

    // The marquee (a fine pointer only): clear the chips, close the composer and drag a box over
    // the total and the next line; the shot is mid-drag, the pins after release.
    await evalIn(conn, 'document.querySelector(".app-foot .point-clear")?.click()', light.sid);
    await sleep(200);
    await evalIn(conn, 'document.querySelector(".app-change").click()', light.sid);
    await sleep(200);
    // A 1180 window is a fine pointer: the 390 sheet opened with touch emulation, so turn it off
    // in the app frame before Point samples the pointer for the marquee.
    await conn.send("Emulation.setTouchEmulationEnabled", { enabled: false }, light.app);
    await conn.send("Emulation.setTouchEmulationEnabled", { enabled: false }, light.sid);
    await sleep(150);
    await evalIn(conn, 'document.querySelector(".app-point").click()', light.sid);
    await sleep(250);
    await dragMarquee(conn, light.sid, light.app, "#total", "#next", async () => {
      await shoot(conn, { sid: light.sid, w: 1180, dark: false }, tag("marquee", 1180, false));
    });
    await shoot(conn, { sid: light.sid, w: 1180, dark: false }, tag("marquee-pins", 1180, false));

    // ---- dark: a fresh sheet under emulated dark, the pointed states.
    const dark = await openSheet(conn, base, { w: 390, dark: true, lang });
    await shoot(conn, { sid: dark.sid, w: 390, dark: true }, tag("rest", 390, true));
    await evalIn(conn, 'document.querySelector(".app-point").click()', dark.sid);
    await sleep(250);
    await tap(conn, dark.sid, dark.app, "#total");
    await typeNote(conn, dark.sid, meta.n1);
    await tap(conn, dark.sid, dark.app, "#next");
    await typeNote(conn, dark.sid, meta.n2);
    await sleep(200);
    await shoot(conn, { sid: dark.sid, w: 390, dark: true }, tag("pins", 390, true));
    await esc(conn, dark.app);
    for (let i = 0; i < 80; i++) {
      if (await evalIn(conn, 'document.querySelector(".app-foot.open")', dark.sid)) break;
      await sleep(120);
    }
    await sleep(300);
    await shoot(conn, { sid: dark.sid, w: 390, dark: true }, tag("composer", 390, true));
  } finally {
    conn.close();
    chrome.proc.kill();
    rmSync(prof, { recursive: true, force: true });
    demo.kill();
  }
  console.log(`--- ${lang} done ---`);
}

async function makePages() {
  const prof = mkdtempSync(join(tmpdir(), "point294-cdp-pages-"));
  const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
  const conn = await connectCdp(chrome.wsUrl);
  if (!conn) throw new Error("cdp");
  try {
    await makeMacPages(conn);
  } finally {
    conn.close();
    chrome.proc.kill();
    rmSync(prof, { recursive: true, force: true });
  }
}

runLang("zh")
  .then(() => runLang("en"))
  .then(makePages)
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
/** Mac app-window stills: the app page alone (no sheet chrome), with two pins and
 *  their notes, at the stage widths the Mac renderer draws (600 and 1150 windows).
 *  The Go shots test (point294_shots_test.go) lays the native head and foot around
 *  them, which is the only way a test renderer can show the web view's content. */
async function makeMacPages(conn: CdpConn) {
  const spend = readFileSync(join(import.meta.dir, "demo-apps-spend.html"), "utf8");
  const costs = [
    { amount: 48, cat: "eat", what: "午饭", at: "2026-11-19T12:10:00+08:00" },
    { amount: 320, cat: "go", what: "打车去机场", at: "2026-11-20T06:40:00+08:00" },
    { amount: 118, cat: "home", what: "超市", at: "2026-11-20T19:30:00+08:00" },
    { amount: 1212, cat: "home", what: "酒店", at: "2026-11-20T22:00:00+08:00" },
    { amount: 36, cat: "fun", what: "咖啡", at: "2026-11-21T09:20:00+08:00" },
  ];
  const names = { zh: "这个月的花销", en: "Spending this month" };
  const notes = { zh: ["把合计放大", "这一行小一点"], en: ["Make the total bigger", "Make this line smaller"] };
  for (const lang of ["zh", "en"] as const) {
    for (const dark of [false, true]) {
      for (const w of [568, 1118]) {
        const doc = appDocument({ id: "a1", name: names[lang], html: spend, data: { costs } }, { transport: "message", dark, lang: lang === "zh" ? "zh-CN" : "en" });
        const file = join(tmpdir(), `point294-page-${lang}-${dark ? "dark" : "light"}-${w}.html`);
        writeFileSync(file, doc);
        const created = await conn.send("Target.createTarget", { url: "about:blank" });
        const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
        await conn.send("Page.enable", {}, sid);
        await conn.send("Runtime.enable", {}, sid);
        await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: 860, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: 860 }, sid);
        await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
        await conn.send("Page.navigate", { url: `file://${file}` }, sid);
        for (let i = 0; i < 80; i++) {
          const ok = await evalIn(conn, '!!document.getElementById("total")', sid);
          if (ok) break;
          await sleep(100);
        }
        await evalIn(conn, 'window.postMessage({ducterApp:"a1",t:"pointing",on:true},"*")', sid);
        await sleep(250);
        for (const [sel, note] of [["#total", notes[lang][0]], ["#next", notes[lang][1]]] as const) {
          await evalIn(conn, `(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const d=document.dispatchEvent.bind(document);d(new PointerEvent("pointerdown",{clientX:x,clientY:y,bubbles:true,button:0}));d(new PointerEvent("pointerup",{clientX:x,clientY:y,bubbles:true,button:0}));})()`, sid);
          await sleep(150);
          await conn.send("Input.insertText", { text: note }, sid);
          await sleep(80);
          await conn.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }, sid);
          await conn.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }, sid);
          await sleep(150);
        }
        mkdirSync(join(OUT, "mac-pages"), { recursive: true });
        // The page as it stands while pointing: the two pins and their notes.
        const pinned = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
        writeFileSync(join(OUT, "mac-pages", `page-${w}-${lang}-${dark ? "dark" : "light"}.png`), Buffer.from(pinned.data, "base64"));
        // Esc leaves point mode (the page the composer sits under).
        await evalIn(conn, 'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))', sid);
        await sleep(250);
        const rest = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
        writeFileSync(join(OUT, "mac-pages", `page-${w}-${lang}-${dark ? "dark" : "light"}-rest.png`), Buffer.from(rest.data, "base64"));
        console.log("page", w, lang, dark ? "dark" : "light");
        await conn.send("Target.closeTarget", { targetId: created.targetId });
      }
    }
  }
}
