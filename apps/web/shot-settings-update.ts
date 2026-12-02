// Batch C: Settings › 你的设备 / Your devices with an update waiting and with none, web at 390
// and 1180, zh and en, light and dark, plus a 2x crop of the hero card (the one installer block in
// dark). Drives the real client over the real-shape demo core (fakes, never the network).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-settings-update.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-update");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number, needs: boolean): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-update-data-"));
  const proc = spawn("bun", ["apps/web/demo-settings-real.ts"], {
    cwd: ROOT,
    env: {
      ...process.env,
      DUCTER_PORT: String(port),
      DUCTER_DATA_DIR: dataDir,
      DEMO_LANG: lang,
      DEMO_PARTNERS: "1",
      DEMO_USAGE: "1",
      DEMO_AUTOUPDATE: "0",
      ...(needs ? { DEMO_NEEDS: "1" } : {}),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 60000);
    proc.stdout?.on("data", (d: Buffer) => void (String(d).includes("http://127.0.0.1") && (clearTimeout(tm), res())));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break;
    } catch {}
    await sleep(150);
  }
  return { kill: () => proc.kill() };
}

/** One click by the words a person sees (a button's text or its spoken name). */
async function clickText(conn: CdpConn, sid: string, text: string): Promise<boolean> {
  return !!evalIn(
    conn,
    `(()=>{const xs=[...document.querySelectorAll('button,a,[role="button"],[role="tab"]')];const e=xs.find(x=>(x.textContent||'').trim()===${JSON.stringify(text)}||x.getAttribute('aria-label')===${JSON.stringify(text)});if(!e)return false;e.click();return true;})()`,
    sid,
  );
}
const rectOf = (conn: CdpConn, sid: string, js: string) => evalIn(conn, `(()=>{const e=${js};if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left+scrollX,y:r.top+scrollY,w:r.width,h:r.height};})()`, sid);

async function shoot(conn: CdpConn, sid: string, dir: string, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(dir, file), Buffer.from(shot.data, "base64"));
  console.log("shot", join(dir, file));
}
async function crop(conn: CdpConn, sid: string, dir: string, r: { x: number; y: number; w: number; h: number }, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 2 }, captureBeyondViewport: true }, sid);
  writeFileSync(join(dir, file), Buffer.from(shot.data, "base64"));
  console.log("crop", join(dir, file));
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-update-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const demos: { kill: () => void }[] = [];
try {
  let n = 0;
  for (const state of ["waiting", "none"] as const) {
    const dir = join(OUT, state);
    mkdirSync(dir, { recursive: true });
    for (const lang of ["zh", "en"] as const) {
      const corePort = 7971 + n++;
      demos.push(await startDemo(lang, corePort, state === "waiting"));
      for (const dark of [false, true]) {
        for (const w of [1180, 390]) {
          const created = await conn.send("Target.createTarget", { url: "about:blank" });
          const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
          await conn.send("Page.enable", {}, sid);
          await conn.send("Runtime.enable", {}, sid);
          await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: w <= 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: w <= 500 ? 844 : 900 }, sid);
          await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
          if (w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
          await conn.send("Page.navigate", { url: `http://127.0.0.1:${corePort}/app` }, sid);
          for (let i = 0; i < 100; i++) {
            if ((await evalIn(conn, "document.readyState", sid)) === "complete") break;
            await sleep(100);
          }
          await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
          await conn.send("Page.reload", {}, sid);
          for (let i = 0; i < 100; i++) {
            if ((await evalIn(conn, "document.readyState", sid)) === "complete") break;
            await sleep(100);
          }
          await sleep(1400);
          // Settings, then 你的设备 / Your devices (its list row carries data-page).
          if (w <= 500) {
            await evalIn(conn, `document.querySelector('.places-btn')?.click()`, sid);
            await sleep(500);
            const got = await evalIn(conn, `(()=>{const m=document.querySelector('.pmenu');if(!m)return 'no-menu';const b=[...m.querySelectorAll('button,[role="menuitem"]')].find(x=>(x.textContent||'').includes(${JSON.stringify(lang === "zh" ? "设置" : "Settings")}));if(!b)return 'no-item';b.click();return 'ok';})()`, sid);
            if (got !== "ok") throw new Error(`phone settings: ${got}`);
          } else {
            await clickText(conn, sid, lang === "zh" ? "设置" : "Settings");
          }
          await sleep(900);
          for (let i = 0; i < 15 && !(await evalIn(conn, `!!document.querySelector('[data-page="devices"]')`, sid)); i++) {
            await sleep(300);
          }
          await evalIn(conn, `document.querySelector('[data-page="devices"]')?.click()`, sid);
          for (let i = 0; i < 20 && !(await evalIn(conn, `!!document.querySelector('.set.devices')`, sid)); i++) await sleep(250);
          await sleep(800);
          const paper = dark ? "dark" : "light";
          // The pane from its title and head: the hero card is the top of the content, not the window.
          await evalIn(conn, `window.scrollTo(0,0); for (const s of ['.sheet', '.sheet-frame', '.set-page']) document.querySelector(s)?.scrollTo?.(0,0);`, sid);
          await sleep(400);
          await shoot(conn, sid, dir, `web-${w}-${lang}-${paper}.png`);
          // The one hero card, 2x: its line, button and (waiting) the one installer block.
          const card = await rectOf(conn, sid, `document.querySelector('.set.devices .ua')`);
          if (card) await crop(conn, sid, dir, { x: Math.max(0, card.x - 6), y: Math.max(0, card.y - 6), w: Math.min(w, card.w + 12), h: card.h + 12 }, `web-${w}-${lang}-${paper}-hero@2x.png`);
          await conn.send("Target.closeTarget", { targetId: created.targetId });
        }
      }
    }
  }
} finally {
  demos.forEach((d) => d.kill());
  await conn.send("Browser.close").catch(() => {});
}
