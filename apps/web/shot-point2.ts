// D706 (#294, HamsteRider-m, Phase 2): shots of 点选 / Point in the opened task's
// workbench › Preview, web and phone. Drives the real client (demo-point2.ts)
// in headless Chrome over CDP: opens the coding task, opens the workbench's
// Preview of the task's own dev server (a small fixture site through the real
// preview proxy), and shoots the toolbar at rest and on, the two pins with their
// notes on the page, and the task's composer with the pins as chips — light and
// dark, zh and en, at 390 and 1180; each PNG under 4096 px, into .shots/point2/
// (DUCTER_SHOTS_DIR overrides), with 2x crops of the toolbar.
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-point2.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "point2");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

interface Demo {
  kill: () => void;
  port: number;
  fixturePort: number;
}
async function startDemo(lang: string, port: number): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), "point2-data-"));
  const proc = spawn("bun", ["apps/web/demo-point2.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DUCTER_SHOT: OUT },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let fixturePort = 0;
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => {
      const f = /FIXTURE_PORT=(\d+)/.exec(String(d));
      if (f) fixturePort = Number(f[1]);
      if (String(d).includes("READY")) clearTimeout(tm), res();
    });
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break;
    } catch {}
    await sleep(100);
  }
  return { kill: () => proc.kill(), port, fixturePort };
}

/** The top page's flat session for one target: the client, at one size and theme. Its preview
 *  iframe sessions are collected from the start (a child target may attach before a page looks). */
async function openClient(conn: CdpConn, url: string, o: { w: number; dark: boolean; lang: string }): Promise<{ sid: string; frames: string[] }> {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  await conn.send("Emulation.setDeviceMetricsOverride", { width: o.w, height: 844, deviceScaleFactor: 2, mobile: false, screenWidth: o.w, screenHeight: 844 }, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: o.dark ? "dark" : "light" }] }, sid);
  if (o.w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
  await conn.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sid);
  // The preview frame is the same site (127.0.0.1, another port), so Chrome keeps it in this
  // target: its document is a second execution context, which is where the page's DOM lives.
  const contexts: { id: number; origin: string }[] = [];
  conn.on((e) => {
    if (e.method === "Runtime.executionContextCreated" && e.sessionId === sid) contexts.push({ id: e.params.context.id, origin: String(e.params.context.origin ?? "") });
  });
  const origin = new URL(url).origin;
  await conn.send("Page.navigate", { url: origin + "/app" }, sid);
  for (let i = 0; i < 80; i++) {
    const ready = await evalIn(conn, "document.readyState", sid).catch(() => undefined);
    if (ready === "complete") break;
    await sleep(100);
  }
  // The language is this device's own stored choice, read at boot: set it, then load again.
  await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(o.lang)})`, sid);
  await conn.send("Page.reload", {}, sid);
  for (let i = 0; i < 80; i++) {
    const ready = await evalIn(conn, "document.readyState", sid).catch(() => undefined);
    if (ready === "complete") break;
    await sleep(100);
  }
  return { sid, contexts };
}

/** The preview page's execution context (its origin; a reload makes a newer one). */
function ctxOf(contexts: { id: number; origin: string }[], origin: string): number | undefined {
  return [...contexts].reverse().find((c) => c.origin === origin)?.id;
}
async function frameContext(conn: CdpConn, sid: string, contexts: { id: number; origin: string }[], origin: string, minCount = 1): Promise<number> {
  for (let i = 0; i < 150; i++) {
    const mine = contexts.filter((c) => c.origin === origin);
    if (mine.length >= minCount) return mine[mine.length - 1]!.id;
    await sleep(120);
  }
  throw new Error("no preview context");
}
/** Runtime.evaluate inside the preview page's own context (same target, its own origin). */
const frameEval = (conn: CdpConn, sid: string, ctx: number, expr: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, contextId: ctx }, sid).then((r) => r?.result?.value);

const rectOf = (conn: CdpConn, sess: string, sel: string) =>
  evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sess);
const frameRectOf = (conn: CdpConn, sid: string, ctx: number, sel: string) =>
  frameEval(conn, sid, ctx, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`);

/** The point in top-page coordinates at the center of sel inside the preview frame. */
async function pagePoint(conn: CdpConn, top: string, ctx: number, sel: string): Promise<{ x: number; y: number }> {
  const fr = await rectOf(conn, top, ".wb-frame");
  if (!fr) throw new Error("no .wb-frame");
  const r = await frameRectOf(conn, top, ctx, sel);
  if (!r) throw new Error(`nothing at ${sel}`);
  return { x: fr.x + r.x + r.w / 2, y: fr.y + r.y + r.h / 2 };
}

async function tap(conn: CdpConn, top: string, frame: number, sel: string) {
  const p = await pagePoint(conn, top, frame, sel);
  await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y }, top);
  await conn.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", clickCount: 1 }, top);
  await conn.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", clickCount: 1 }, top);
  await sleep(200);
}

async function hover(conn: CdpConn, top: string, frame: number, sel: string) {
  const p = await pagePoint(conn, top, frame, sel);
  await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y }, top);
  await sleep(260);
}

async function typeNote(conn: CdpConn, sid: string, ctx: number, top: string, sel: string, text: string) {
  // The note field hangs under the pin's badge (inside the overlay's closed shadow root): a real
  // click on it gives the preview frame the keyboard, then the text goes in as typed keys.
  const r = await frameRectOf(conn, top, ctx, sel);
  if (r) {
    const fr = await rectOf(conn, top, ".wb-frame");
    if (fr) {
      const x = fr.x + r.x + r.w - 110;
      const y = fr.y + r.y + 20;
      await conn.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, top);
      await conn.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, top);
      await sleep(120);
    }
  }
  await conn.send("Input.insertText", { text }, sid).catch(() => {});
  await sleep(90);
  for (let i = 0; i < 3; i++) {
    await conn.send("Input.dispatchKeyEvent", { type: "char", text: "", key: "", windowsVirtualKeyCode: 0 }, sid).catch(() => {});
    await sleep(10);
  }
  await conn.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r" }, sid).catch(() => {});
  await conn.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }, sid).catch(() => {});
  await sleep(160);
}

async function shoot(conn: CdpConn, o: { sid: string; w: number }, name: string) {
  await conn.send("Emulation.setDeviceMetricsOverride", { width: o.w, height: 844, deviceScaleFactor: 2, mobile: false, screenWidth: o.w, screenHeight: 844 }, o.sid);
  await sleep(200);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, o.sid);
  const file = join(OUT, `${name}.png`);
  writeFileSync(file, Buffer.from(shot.data, "base64"));
  console.log("shot", file);
}

async function shotCrop(conn: CdpConn, sid: string, sel: string, name: string) {
  const r = await rectOf(conn, sid, sel);
  if (!r) return;
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: r.x - 14, y: r.y - 14, width: Math.max(1, r.w + 28), height: Math.max(1, r.h + 28), scale: 1 } }, sid);
  writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
  console.log("crop", name);
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "point2-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
  const conn = await connectCdp(chrome.wsUrl);
  const tag = (state: string) => `${state}-${w}-${lang}-${dark ? "dark" : "light"}`;
  const notes = [lang === "zh" ? "把合计放大一点" : "Make the total bigger", lang === "zh" ? "加购按钮换个颜色" : "Give this add button a color"];
  try {
    const { sid, contexts } = await openClient(conn, `http://127.0.0.1:${demo.port}`, { w, dark, lang });
    // The pins the page posts, as the workbench sees them (its own origin check is its listener).
    await evalIn(conn, `window.__pts=[];addEventListener("message",(e)=>{if(e.data&&e.data.ducterPoint===true&&e.data.t==="point")window.__pts.push(e.data.point);})`, sid);
    // Open the task, then its workbench's Preview.
    await evalIn(conn, `location.hash="#task=t_shop/full"`, sid);
    for (let i = 0; i < 120; i++) {
      if (await evalIn(conn, '!!document.querySelector(".bench-toggle")', sid)) break;
      await sleep(120);
    }
    if (w > 500) {
      await evalIn(conn, 'document.querySelector(".bench-toggle").click()', sid);
    } else {
      // D484: a phone's one-column bar keeps ⋯; the workbench opens from 这个任务 / This task.
      await evalIn(conn, 'document.querySelector(".more-btn").click()', sid);
      await sleep(350);
      await evalIn(conn, `[...document.querySelectorAll(".ts-row")].find((b)=>b.textContent.includes(${JSON.stringify(lang === "zh" ? "工作台" : "workbench")}))?.click()`, sid);
    }
    await sleep(300);
    for (let i = 0; i < 80; i++) {
      const ok = await evalIn(conn, `[...document.querySelectorAll(".bench-tab")].some((b)=>b.textContent.includes(${JSON.stringify(lang === "zh" ? "预览" : "Preview")}))`, sid);
      if (ok) break;
      await sleep(120);
    }
    await evalIn(conn, `[...document.querySelectorAll(".bench-tab")].find((b)=>b.textContent.includes(${JSON.stringify(lang === "zh" ? "预览" : "Preview")})).click()`, sid);
    // The preview is opened by the home and framed by the client: wait for its frame, then its
    // execution context (the page is same-site, another port, so it shares this target).
    for (let i = 0; i < 80; i++) {
      if (await evalIn(conn, '!!document.querySelector(".wb-frame")', sid)) break;
      await sleep(120);
    }
    const previewOrigin = (await evalIn(conn, 'new URL(document.querySelector(".wb-frame").src).origin', sid)) as string;
    let frame = await frameContext(conn, sid, contexts, previewOrigin);
    await frameEval(conn, sid, frame, "document.getElementById('total')?.getBoundingClientRect().width");
    for (let i = 0; i < 80; i++) {
      if (await evalIn(conn, '!!document.querySelector(".wb-frame")', sid)) break;
      await sleep(120);
    }
    await sleep(400);
    await shoot(conn, { sid, w }, tag("rest"));
    if (w > 500) await shotCrop(conn, sid, ".wb-bar", `crop-toolbar-rest-${w}-${lang}-${dark ? "dark" : "light"}`);

    // 点选 / Point on: the proxy injects the overlay; the frame runs again with it. Its context may
    // be a new one (or replace the old), so poll the newest context for the overlay itself.
    await evalIn(conn, 'document.querySelector(".wb-point").click()', sid);
    await sleep(250);
    let overlaid = false;
    for (let i = 0; i < 120; i++) {
      const id = ctxOf(contexts, previewOrigin);
      if (id != null) {
        try {
          if (await frameEval(conn, sid, id, "!!document.querySelector('#__ducter_point')")) {
            frame = id;
            overlaid = true;
            break;
          }
        } catch {}
      }
      await sleep(150);
    }
    if (!overlaid) {
      console.log("DIAG pressed", await evalIn(conn, 'document.querySelector(".wb-point")?.getAttribute("aria-pressed")', sid), "ctxs", JSON.stringify(contexts), "iframes", await evalIn(conn, 'document.querySelectorAll("iframe").length', sid));
      throw new Error("the overlay never came up");
    }
    await sleep(350);

    if (w > 500) {
      // The pressed toolbar and the hover outline on the total.
      await shotCrop(conn, sid, ".wb-bar", `crop-toolbar-on-${w}-${lang}-${dark ? "dark" : "light"}`);
      await hover(conn, sid, frame, "#total");
      await shoot(conn, { sid, w }, tag("hover"));
    }

    // Two pins with notes, on the page itself.
    await tap(conn, sid, frame, "#total");
    await sleep(150);
    await typeNote(conn, sid, frame, sid, "#total", notes[0]);
    await tap(conn, sid, frame, "#add-2");
    await sleep(150);
    await typeNote(conn, sid, frame, sid, "#add-2", notes[1]);
    await sleep(250);
    await shoot(conn, { sid, w }, tag("pins"));

    // Leave point mode the way D704 does: Esc with a keyboard, or the toolbar's Point off on a
    // touch screen (the overlay's own 完成 / Done lives in its closed shadow root; the off path is
    // the same one: the proxy stops injecting and the overlay leaves at once).
    if (w > 500) await frameEval(conn, sid, frame, 'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
    else await evalIn(conn, 'document.querySelector(".wb-point")?.click()', sid);
    await sleep(250);
    const pts = (await evalIn(conn, "window.__pts", sid)) as unknown[];
    console.log("pts", JSON.stringify((pts as { id?: string; note?: string; page?: unknown }[]).map((x) => ({ id: x.id, note: x.note, page: x.page }))).slice(0, 700));

    // Back to the task: the composer holds the pins as chips.
    await evalIn(conn, 'document.querySelector(".bench-x").click()', sid);
    for (let i = 0; i < 80; i++) {
      if (await evalIn(conn, "!!document.querySelector('.composer .point-chips')", sid)) break;
      await sleep(120);
    }
    await sleep(300);
    await shoot(conn, { sid, w }, tag("composer"));
    if (w > 500) {
      await shotCrop(conn, sid, ".composer .point-chips", `crop-composer-${w}-${lang}-${dark ? "dark" : "light"}`);
    }

    if (pts && pts.length >= 2) {
      const p = pts[0] as { page?: { url?: string; route?: string; viewport?: string } };
      if (p?.page?.route !== "/" && p?.page?.route) console.log("page ok", p.page);
    }
    return pts;
  } finally {
    conn.close();
    chrome.proc.kill();
    rmSync(prof, { recursive: true, force: true });
    demo.kill();
  }
}

// The required set: toolbar at rest and on, two pins on the fixture site, the composer with chips;
// dark, at 390 and 1180; both languages for the new words.
const jobs: { lang: "zh" | "en"; dark: boolean; w: number; port: number }[] = [
  { lang: "zh", dark: false, w: 1180, port: 7990 },
  { lang: "zh", dark: true, w: 1180, port: 7991 },
  { lang: "zh", dark: false, w: 390, port: 7992 },
  { lang: "zh", dark: true, w: 390, port: 7993 },
  { lang: "en", dark: false, w: 1180, port: 7994 },
  { lang: "en", dark: false, w: 390, port: 7995 },
  { lang: "en", dark: true, w: 1180, port: 7996 },
];

(async () => {
  const all: unknown[] = [];
  const only = process.env.POINT2_JOB;
  for (const j of jobs.filter((x) => !only || only === `${x.w}-${x.dark ? "dark" : "light"}-${x.lang}`)) {
    console.log(`--- ${j.lang} ${j.dark ? "dark" : "light"} ${j.w} ---`);
    all.push(await runOne(j.lang, j.dark, j.w, j.port));
  }
  console.log("PINS:", JSON.stringify(all.map((a) => (Array.isArray(a) ? a.length : a))));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});