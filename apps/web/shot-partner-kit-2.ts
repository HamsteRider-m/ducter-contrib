// #374 phase 2 (D-PENDING): Settings › 伙伴's 它的样子 / How it looks for a partner wearing a figure
// of the person's own: the folder's chip first and chosen, the six after it, no colour row. A demo
// core (fakes, never the network) with DEMO_PARTNERS=1 and a figure folder installed for the home
// partner; its row opened; 390 and 1000, zh and en, light and dark.
//   DEMO_FIGURE_DIR=<a figure folder> [DUCTER_CHROME=...] bun apps/web/shot-partner-kit-2.ts
// Writes .shots/partner-kit-2/after/web-settings-<width>-<lang>-<paper>.png (DUCTER_SHOTS_DIR overrides).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "partner-kit-2", "after");
mkdirSync(OUT, { recursive: true });
const FIG = process.env.DEMO_FIGURE_DIR;
if (!FIG) throw new Error("set DEMO_FIGURE_DIR to a figure folder");
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Cdp = NonNullable<Awaited<ReturnType<typeof connectCdp>>>;
const evalIn = (conn: Cdp, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(port: number, lang: string): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "partner-kit-2-"));
  const proc = spawn("bun", ["apps/web/demo.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_AUTOUPDATE: "0", DEMO_LANG: lang, DEMO_PARTNERS: "1", DEMO_PARTNER_NEW: "1", DEMO_FIGURE_DIR: FIG! },
    stdio: ["ignore", "pipe", "inherit"],
  });
  proc.stdout?.resume();
  for (let i = 0; i < 400; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/app/art/custom-fig/mochi/idle.png`)).ok) break;
    } catch {}
    await sleep(150);
  }
  return { kill: () => proc.kill() };
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "partner-kit-2-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("no CDP");
const demos: { kill: () => void }[] = [];
try {
  let port = 7961;
  for (const lang of ["zh", "en"] as const) {
    const p = port++;
    demos.push(await startDemo(p, lang));
    const home = lang === "zh" ? "小家" : "Home";
    for (const paper of ["light", "dark"] as const) {
      for (const w of [390, 1000]) {
        const h = w <= 500 ? 844 : 900;
        const { targetId } = await conn.send("Target.createTarget", { url: "about:blank" });
        const s = (await conn.send("Target.attachToTarget", { targetId, flatten: true })).sessionId as string;
        await conn.send("Page.enable", {}, s);
        await conn.send("Runtime.enable", {}, s);
        await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: h }, s);
        await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }] }, s);
        await conn.send("Emulation.setTouchEmulationEnabled", { enabled: w <= 500, maxTouchPoints: 2 }, s);
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${p}/app` }, s);
        await sleep(1500);
        await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, s);
        await conn.send("Page.reload", {}, s);
        await sleep(2500);
        await evalIn(conn, `window.ducterCommand && ducterCommand("partner")`, s);
        await sleep(1400);
        // Open the home partner's row (the whole row is the act).
        const opened = await evalIn(conn, `(()=>{const rows=[...document.querySelectorAll('.partners-set .partner-row')];const r=rows.find(x=>(x.textContent||'').includes(${JSON.stringify(home)}));const b=r?.querySelector('button,[role="button"]');if(!b)return false;b.click();return true;})()`, s);
        await sleep(700);
        await evalIn(conn, `document.querySelector('.partners-set .partner-edit')?.scrollIntoView({block:'center'})`, s);
        await sleep(500);
        const chips = await evalIn(conn, `[...document.querySelectorAll('.partner-edit .fig-chip')].map(c=>c.dataset.figure+(c.classList.contains('on')?'*':''))`, s);
        const colourRow = await evalIn(conn, `!!document.querySelector('.partner-edit .look-pick')`, s);
        console.log(lang, paper, w, "opened", opened, "chips", JSON.stringify(chips), "colour row", colourRow);
        const shot = await conn.send("Page.captureScreenshot", { format: "png" }, s);
        writeFileSync(join(OUT, `web-settings-${w}-${lang}-${paper}.png`), Buffer.from(shot.data, "base64"));
        await conn.send("Target.closeTarget", { targetId });
      }
    }
  }
} finally {
  for (const d of demos) d.kill();
  chrome.proc.kill();
}
