// The settings sweep: every pane of Settings on the web and phone client, full length, over the
// real-shape demo core (apps/web/demo-settings-real.ts with DEMO_NEEDS=1: fakes, never the network,
// never the person's home). 1180, 390 and 320, zh and en, light and dark, 2x. The page is grown to
// the pane's whole scroll height, so one shot holds the whole pane.
//   DUCTER_SHOTS_DIR=.shots/settings-sweep/after bun apps/web/shot-settings-sweep.ts
// Writes <dir>/web/<width>-<lang>-<paper>-<pane>.png. SHOT_LANG, SHOT_PAPER (light|dark), SHOT_W
// (a comma list) and SHOT_ONLY (a comma list of panes; "list" is Overview) narrow it.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";
import { SECTIONS } from "./src/set-sections.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots", "settings-sweep", "after"), "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
const ONLY = process.env.SHOT_ONLY?.split(",").filter(Boolean);
const WIDTHS = process.env.SHOT_W ? process.env.SHOT_W.split(",").map(Number) : [1180, 390, 320];
const PANES = ["list", ...SECTIONS.map((s) => s.page)];

async function startDemo(env: Record<string, string>, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-sweep-data-"));
  const proc = spawn("bun", ["apps/web/demo-settings-real.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, ...env }, stdio: ["ignore", "pipe", "pipe"] });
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

// How much taller the page must be for every scroller in it to show its whole content.
const EXTRA = `(()=>{let m=0;for(const e of document.querySelectorAll('*')){const s=getComputedStyle(e);if(!/(auto|scroll)/.test(s.overflowY))continue;const d=e.scrollHeight-e.clientHeight;if(d>m&&e.clientHeight>200)m=d;}return m})()`;

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-sweep-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const demos: { kill: () => void }[] = [];

async function walk(port: number, lang: "zh" | "en") {
  for (const dark of process.env.SHOT_PAPER ? [process.env.SHOT_PAPER === "dark"] : [false, true]) {
    for (const w of WIDTHS) {
      const paper = dark ? "dark" : "light";
      for (const pane of PANES) {
        if (ONLY && !ONLY.includes(pane)) continue;
        const created = await conn.send("Target.createTarget", { url: "about:blank" });
        const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
        await conn.send("Page.enable", {}, sid);
        await conn.send("Runtime.enable", {}, sid);
        const h = w > 500 ? 900 : 844;
        const metrics = (height: number) => conn.send("Emulation.setDeviceMetricsOverride", { width: w, height, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: height }, sid);
        await metrics(h);
        await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
        if (w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
        for (let i = 0; i < 100 && (await evalIn(conn, "document.readyState", sid)) !== "complete"; i++) await sleep(100);
        await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
        await conn.send("Page.navigate", { url: "about:blank" }, sid);
        await sleep(200);
        const hash = pane === "list" ? "settings" : `settings=${pane}`;
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#${hash}` }, sid);
        await sleep(300);
        for (let i = 0; i < 100 && (await evalIn(conn, "document.readyState", sid)) !== "complete"; i++) await sleep(100);
        const wait = pane === "list" ? `document.querySelector('.set-list, .set-rail, .settings-sheet, .set-home')` : `document.querySelector('.set-page.pushed .set-card, .set-page.pushed .g-card, .set-page.pushed section')`;
        let ok = false;
        for (let i = 0; i < 120 && !ok; i++) {
          ok = !!(await evalIn(conn, `!!(${wait})`, sid).catch(() => false));
          if (!ok) await sleep(150);
        }
        if (!ok) console.log(`not ready: ${pane} ${w} ${lang} ${paper}`);
        await sleep(1800);
        const extra = Number(await evalIn(conn, EXTRA, sid)) || 0;
        if (extra > 0) {
          await metrics(Math.min(h + extra + 8, 7000));
          await sleep(1600); // cards that grow with the page settle first
        }
        const name = `${w}-${lang}-${paper}-${pane}`;
        const full = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
        writeFileSync(join(OUT, `${name}.png`), Buffer.from(full.data, "base64"));
        console.log("shot", join(OUT, `${name}.png`));
        await conn.send("Target.closeTarget", { targetId: created.targetId });
      }
    }
  }
}

try {
  let n = 0;
  for (const lang of process.env.SHOT_LANG ? [process.env.SHOT_LANG as "zh" | "en"] : (["zh", "en"] as const)) {
    const port = 7961 + n++;
    demos.push(await startDemo({ DEMO_LANG: lang, DEMO_AUTOUPDATE: "0", DEMO_NEEDS: "1" }, port));
    await sleep(2500);
    await walk(port, lang);
  }
} finally {
  demos.forEach((d) => d.kill());
  await conn.send("Browser.close").catch(() => {});
}
