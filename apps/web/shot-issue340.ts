// Issue #340: shots of 回你用的语言 / Replies in with 我用的语言 / Languages I write in on the
// Partner page, web at 390 (and 1180), zh and en, light and dark, the person's languages
// Português (Brasil) and English, with 2x crops of the card closed and open. Drives the real
// client over a demo core (apps/web/demo-settings-real.ts: fakes, never the network).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-issue340.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue340");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "issue340-data-"));
  writeFileSync(join(dataDir, "settings.json"), JSON.stringify({ languages: ["pt-BR", "en"] }));
  const proc = spawn("bun", ["apps/web/demo-settings-real.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_AUTOUPDATE: "0" }, stdio: ["ignore", "pipe", "pipe"] });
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

async function shoot(conn: CdpConn, sid: string, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sid);
  writeFileSync(join(OUT, file), Buffer.from(shot.data, "base64"));
  console.log("shot", join(OUT, file));
}
async function crop(conn: CdpConn, sid: string, r: { x: number; y: number; w: number; h: number }, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 2 }, captureBeyondViewport: true }, sid);
  writeFileSync(join(OUT, file), Buffer.from(shot.data, "base64"));
  console.log("crop", join(OUT, file));
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "issue340-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const demos: { kill: () => void }[] = [];
try {
  let n = 0;
  for (const lang of ["zh", "en"] as const) {
    const corePort = 7961 + n++;
    demos.push(await startDemo(lang, corePort));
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
        await sleep(1200);
        // Settings, then Notifications (the list row carries its own data-page), then the row
        // under 自己发现的事.
        // A wide bar has the Settings mark; a phone's bar is the one places button, then its menu.
        if (w <= 500) {
          await evalIn(conn, `document.querySelector('.places-btn')?.click()`, sid);
          await sleep(500);
          const got = await evalIn(conn, `(()=>{const m=document.querySelector('.pmenu');if(!m)return 'no-menu';const b=[...m.querySelectorAll('button,[role="menuitem"]')].find(x=>(x.textContent||'').includes(${JSON.stringify(lang === "zh" ? "设置" : "Settings")}));if(!b)return 'no-item:'+m.textContent.slice(0,80);b.click();return 'ok';})()`, sid);
          if (got !== "ok") throw new Error(`phone settings: ${got}`);
        } else {
          await clickText(conn, sid, lang === "zh" ? "设置" : "Settings");
        }
        await sleep(900);
        for (let i = 0; i < 15 && !(await evalIn(conn, "!!document.querySelector('.langs-row')", sid)); i++) {
          await evalIn(conn, `document.querySelector('[data-page="partner"]')?.click()`, sid);
          await sleep(400);
        }
        await sleep(800);
        const card = `document.querySelector('.langs-row')?.closest('section')`;
        await evalIn(conn, `${card}?.scrollIntoView({block:"center"})`, sid);
        await sleep(700);
        const paper = dark ? "dark" : "light";
        await shoot(conn, sid, `web-${w}-${lang}-${paper}.png`);
        const r = await rectOf(conn, sid, card);
        if (r) await crop(conn, sid, { x: 0, y: Math.max(0, r.y - 12), w, h: r.h + 24 }, `web-${w}-${lang}-${paper}-card@2x.png`);
        // The list open: the chosen ones ticked, the list over the page.
        await evalIn(conn, `document.querySelector('.langs-row .dselect-btn')?.click()`, sid);
        await sleep(600);
        // The window as it is with the list open (the sheet scrolls inside itself; the list is fixed).
        const viewShot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
        writeFileSync(join(OUT, `web-${w}-${lang}-${paper}-open@2x.png`), Buffer.from(viewShot.data, "base64"));
        await conn.send("Target.closeTarget", { targetId: created.targetId });
      }
    }
  }
} finally {
  demos.forEach((d) => d.kill());
  await conn.send("Browser.close").catch(() => {});
}
