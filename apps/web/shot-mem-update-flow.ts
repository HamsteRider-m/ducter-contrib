// D-PENDING: a Nowledge Mem plugin's update from Settings' Overview, done in place (no jump to the
// foot of Memory), and a need's way to another pane landing on its row. Web at 390 and 1280, zh and
// en, light and dark: the Overview with the update pending, Memory with it pending (its row leads),
// the ask in place after 更新, 更新中…, the word after it took, and Accounts landed on from Overview.
// Drives the real client over demo-settings-real.ts DEMO_NEEDS=1 (fakes only: a faked direct update,
// never the agents' own commands, never the network).
//   bun apps/web/shot-mem-update-flow.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "mem-update-flow", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "mem-update-flow-data-"));
  const proc = spawn("bun", ["apps/web/demo-settings-real.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_PARTNERS: "1", DEMO_AUTOUPDATE: "0", DEMO_NEEDS: "1", DEMO_MEMP_MS: "2500" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 60000);
    proc.stdout?.on("data", (d: Buffer) => void (String(d).includes("http://127.0.0.1") && (clearTimeout(tm), res())));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => proc.kill() };
}

const waitFor = async (conn: CdpConn, sid: string, js: string, ms = 8000) => {
  for (let i = 0; i < ms / 150; i++) {
    if (await evalIn(conn, `!!(${js})`, sid)) return true;
    await sleep(150);
  }
  return false;
};
/** The button inside the need line that names Nowledge Mem, by its words. */
const mempBtn = (label: string) => `[...document.querySelectorAll('.sb-need')].find(x=>(x.textContent||'').includes('Nowledge Mem'))?.querySelectorAll('button').length && [...[...document.querySelectorAll('.sb-need')].find(x=>(x.textContent||'').includes('Nowledge Mem')).querySelectorAll('button')].find(b=>(b.textContent||'').trim()===${JSON.stringify(label)})`;

async function shoot(conn: CdpConn, sid: string, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(OUT, file), Buffer.from(shot.data, "base64"));
  console.log("shot", join(OUT, file));
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "mem-update-flow-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
let port = 7981;
try {
  for (const lang of ["zh", "en"] as const) {
    const zh = lang === "zh";
    for (const dark of [false, true]) {
      for (const w of [1280, 390]) {
        const demo = await startDemo(lang, port);
        const corePort = port++;
        const paper = dark ? "dark" : "light";
        const name = (step: string) => `web-${step}-${lang}-${w}-${paper}.png`;
        try {
          const created = await conn.send("Target.createTarget", { url: "about:blank" });
          const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
          await conn.send("Page.enable", {}, sid);
          await conn.send("Runtime.enable", {}, sid);
          const h = w <= 500 ? 844 : 860;
          await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: h }, sid);
          await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
          if (w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
          await conn.send("Page.navigate", { url: `http://127.0.0.1:${corePort}/app` }, sid);
          await waitFor(conn, sid, `document.readyState==='complete'`);
          await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
          await conn.send("Page.reload", {}, sid);
          await waitFor(conn, sid, `document.readyState==='complete'`);
          await sleep(1400);
          const settings = zh ? "设置" : "Settings";
          if (w <= 500) {
            await evalIn(conn, `document.querySelector('.places-btn')?.click()`, sid);
            await sleep(500);
            await evalIn(conn, `(()=>{const m=document.querySelector('.pmenu');const b=m&&[...m.querySelectorAll('button,[role="menuitem"]')].find(x=>(x.textContent||'').includes(${JSON.stringify(settings)}));b?.click();})()`, sid);
          } else {
            await evalIn(conn, `[...document.querySelectorAll('button')].find(x=>(x.textContent||'').trim()===${JSON.stringify(settings)}||x.getAttribute('aria-label')===${JSON.stringify(settings)})?.click()`, sid);
          }
          const update = zh ? "更新" : "Update";
          if (!(await waitFor(conn, sid, mempBtn(update), 20000))) throw new Error(`${lang} ${w}: no 更新 on Overview`);
          await sleep(600);
          // 1. Overview with the update pending: its 更新 right there.
          await shoot(conn, sid, name("1-overview-before"));
          // 5. Memory with it pending: the row leads the page.
          const memory = zh ? "记忆" : "Memory";
          if (w <= 500) await evalIn(conn, `document.querySelector('.set-row[data-page="memory"]')?.click()`, sid);
          else await evalIn(conn, `[...document.querySelectorAll('.sr-tabs button')].find(x=>(x.textContent||'').trim()===${JSON.stringify(memory)})?.click()`, sid);
          await waitFor(conn, sid, `document.querySelector('.set-page.pushed[data-page="memory"]')`);
          await sleep(1200);
          await shoot(conn, sid, name("5-memory-pending"));
          if (w <= 500) await evalIn(conn, `document.querySelector('.set-page.pushed .set-back')?.click()`, sid);
          else await evalIn(conn, `[...document.querySelectorAll('.sr-tabs button')].find(x=>(x.textContent||'').trim()===${JSON.stringify(zh ? "概览" : "Overview")})?.click()`, sid);
          await waitFor(conn, sid, mempBtn(update));
          await sleep(500);
          // 2. 更新 tapped: the Memory row's own ask, in place.
          await evalIn(conn, `(${mempBtn(update)})?.click()`, sid);
          await waitFor(conn, sid, `document.querySelector('.sb-ask')`);
          await sleep(400);
          await shoot(conn, sid, name("2-overview-ask"));
          // 3. The ask's 更新: under way, the busy button where 更新 was.
          await evalIn(conn, `[...document.querySelectorAll('.sb-ask button')].find(b=>(b.textContent||'').trim()===${JSON.stringify(update)})?.click()`, sid);
          await sleep(700);
          await shoot(conn, sid, name("3-overview-updating"));
          // 4. Done: the need goes, the partner says so where it was asked.
          if (!(await waitFor(conn, sid, `[...document.querySelectorAll('.said-line')].some(x=>(x.textContent||'').includes('0.7.37'))`, 20000))) throw new Error(`${lang} ${w}: no word after the update`);
          await sleep(300);
          await shoot(conn, sid, name("4-overview-done"));
          // 6. Another need's way over: OOMOL's 查看 lands on its card on Accounts.
          const look = zh ? "查看" : "View";
          await evalIn(conn, `(()=>{const n=[...document.querySelectorAll('.sb-need')].find(x=>(x.textContent||'').includes('OOMOL'));[...(n?.querySelectorAll('button')??[])].find(b=>(b.textContent||'').trim()===${JSON.stringify(look)})?.click();})()`, sid);
          if (await waitFor(conn, sid, `document.querySelector('.sf-found')`, 6000)) {
            await sleep(500);
            await shoot(conn, sid, name("6-landed-accounts"));
          } else console.log("no landing on accounts", lang, w, paper);
          await conn.send("Target.closeTarget", { targetId: created.targetId });
        } finally {
          demo.kill();
        }
      }
    }
  }
} finally {
  await conn.send("Browser.close").catch(() => {});
}
