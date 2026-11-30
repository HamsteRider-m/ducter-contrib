// #294 Phase 3 (HamsteRider-m): shots of 点选 / Point in the workbench's Browser page. Drives the
// real client against demo-browse.ts (a real core with Ducter's own headless browser on a local
// test shop; DEMO_STILL keeps the task on one item page) in headless Chrome over CDP: the Browser
// page at rest, Point on, two pins dropped (their rings on the frame) and the task's composer with
// the pins as chips — light and dark, zh and en, at 1180 and 390; each PNG under 4096 px, into
// .shots/issue294/ (DUCTER_SHOTS_DIR overrides).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-issue294.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue294");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "issue294-data-"));
  const proc = spawn("bun", ["apps/web/demo-browse.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_STILL: "1", DUCTER_CHROME: CHROME }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error(`demo didn't settle: ${out.slice(-400)}`)), 90000);
    proc.stdout?.on("data", (d: Buffer) => ((out += String(d)), out.includes("STILL") && (clearTimeout(tm), res())));
    proc.stderr?.on("data", (d: Buffer) => (out += String(d)));
    proc.on("exit", (c) => rej(new Error(`demo exited ${c}: ${out.slice(-400)}`)));
  });
  return { kill: () => proc.kill(), port };
}

async function until(conn: CdpConn, sid: string, expr: string, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await evalIn(conn, expr, sid).catch(() => false)) return;
    await sleep(150);
  }
  throw new Error(`timed out: ${expr}`);
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "issue294-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME!, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
  const conn = await connectCdp(chrome.wsUrl);
  const H = w > 500 ? 900 : 844;
  const tag = (s: string) => `${s}-${w}-${lang}-${dark ? "dark" : "light"}`;
  try {
    const created = await conn.send("Target.createTarget", { url: "about:blank" });
    const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
    await conn.send("Page.enable", {}, sid);
    await conn.send("Runtime.enable", {}, sid);
    await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: H, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: H }, sid);
    await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
    const origin = `http://127.0.0.1:${port}`;
    await conn.send("Page.navigate", { url: origin + "/app" }, sid);
    await until(conn, sid, 'document.readyState==="complete"');
    await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
    await conn.send("Page.reload", {}, sid);
    await until(conn, sid, 'document.readyState==="complete"');
    await evalIn(conn, 'location.hash="#task=t_buy/full"', sid);
    await until(conn, sid, '!!document.querySelector(".bench-toggle, .more-btn")');
    if (w > 500) await evalIn(conn, 'document.querySelector(".bench-toggle").click()', sid);
    else {
      await evalIn(conn, 'document.querySelector(".more-btn").click()', sid);
      await sleep(350);
      await evalIn(conn, `[...document.querySelectorAll(".ts-row")].find((b)=>b.textContent.includes(${JSON.stringify(lang === "zh" ? "工作台" : "workbench")}))?.click()`, sid);
    }
    const tab = lang === "zh" ? "浏览器" : "Browser";
    await until(conn, sid, `[...document.querySelectorAll(".bench-tab")].some((b)=>b.textContent.includes(${JSON.stringify(tab)}))`);
    await evalIn(conn, `[...document.querySelectorAll(".bench-tab")].find((b)=>b.textContent.includes(${JSON.stringify(tab)})).click()`, sid);
    // 查看浏览器 / Watch it browse: the Browser page opens the live view of the task's tab.
    const watchWord = lang === "zh" ? "查看浏览器" : "Watch it browse";
    const watchBtn = `[...document.querySelectorAll("button")].find((b)=>b.textContent.trim()===${JSON.stringify(watchWord)})`;
    await until(conn, sid, `!!${watchBtn} || !!document.querySelector(".live.in-bench")`);
    await evalIn(conn, `${watchBtn}?.click()`, sid);
    await until(conn, sid, '!!document.querySelector(".live.in-bench .live-page img")', 30000).catch(async (e) => {
      const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      writeFileSync(join(OUT, `debug-${lang}-${w}.png`), Buffer.from(shot.data, "base64"));
      throw e;
    });
    await sleep(1500);
    const shoot = async (name: string) => {
      const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
      console.log("shot", name);
    };
    const crop = async (sel: string, name: string, pad = 12) => {
      const r = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);
      if (!r) return;
      const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: r.h + pad * 2, scale: 1 } }, sid);
      writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
    };
    await shoot(tag("browser-rest"));
    await evalIn(conn, 'document.querySelector(".live-point").click()', sid);
    await sleep(400);
    await shoot(tag("browser-point-on"));
    await crop(".live.in-bench .live-bottom", tag("point-bar"));
    // Two pins: the item's title and its Add to cart button (fractions of the frame).
    const img = await evalIn(conn, '(()=>{const r=document.querySelector(".live.in-bench .live-page img").getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()', sid);
    const fr = (process.env.SHOT_PINS ?? "0.30,0.16;0.28,0.45").split(";").map((s) => s.split(",").map(Number) as [number, number]);
    for (const [fx, fy] of fr) {
      const x = img.x + fx * img.w;
      const y = img.y + fy * img.h;
      await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }, sid);
      await conn.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, sid);
      await conn.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, sid);
      await sleep(500);
    }
    await sleep(300);
    await shoot(tag("browser-pinned"));
    await crop(".live.in-bench .live-page", tag("pins"));
    await crop(".point-chips", tag("chips"));
    console.log("chips", await evalIn(conn, '[...document.querySelectorAll(".point-chips .ref-chip")].map((c)=>c.textContent).join(" | ")', sid));
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
  }
}

let port = 7981;
const widths = (process.env.SHOT_WIDTHS ?? "1180,390").split(",").map(Number);
for (const lang of (process.env.SHOT_LANGS ?? "zh,en").split(","))
  for (const dark of (process.env.SHOT_DARK ?? "0,1").split(",").map((d) => d === "1"))
    for (const w of widths) await runOne(lang, dark, w, port++).catch((e) => console.error("FAILED", lang, dark, w, (e as Error).message));
process.exit(0);
