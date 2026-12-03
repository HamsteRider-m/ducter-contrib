// The settings sweep, pass 2: Settings › Partner and Memory on the web and phone client, full
// length, over the real-shape demo core (apps/web/demo-settings-real.ts with DEMO_NEEDS=1: fakes,
// never the network, never the person's home), at 1180 and 390, zh and en, light and dark, 2x; and
// 2x crops of each spot the pass touched: the pane's title, 做事的's head card, 更多 closed and with
// 做事的规则 open, Memory's 详情 foot.
//   DUCTER_SHOTS_DIR=.shots/settings-sweep2/after bun apps/web/shot-settings-sweep2.ts
// Writes <dir>/web/<width>-<lang>-<paper>-<pane>[-<spot>].png. SHOT_LANG, SHOT_PAPER and SHOT_W narrow it.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots", "settings-sweep2", "after"), "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
const WIDTHS = process.env.SHOT_W ? process.env.SHOT_W.split(",").map(Number) : [1180, 390];

async function startDemo(env: Record<string, string>, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-sweep2-data-"));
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

const EXTRA = `(()=>{let m=0;for(const e of document.querySelectorAll('*')){const s=getComputedStyle(e);if(!/(auto|scroll)/.test(s.overflowY))continue;const d=e.scrollHeight-e.clientHeight;if(d>m&&e.clientHeight>200)m=d;}return m})()`;

// The rect of a spot, in CSS px, padded; null when it isn't on the page.
const SPOTS: Record<string, string> = {
  title: `document.querySelector('.set-page.pushed .set-title')`,
  "tasks-head": `[...document.querySelectorAll('.set-page.pushed section.set')].find(s=>s.querySelector('.g-open-row .g-tile') && s.nextElementSibling?.classList.contains('more-tier'))`,
  more: `document.querySelector('.set-page.pushed section.more-tier')`,
  "details-foot": `[...document.querySelectorAll('.set-page.pushed .chat-foot')].find(f=>[...f.querySelectorAll('button .lbl')].some(b=>b.textContent==='详情'||b.textContent==='Details'))`,
  "details-card": `[...document.querySelectorAll('.set-page.pushed .chat-foot')].find(f=>[...f.querySelectorAll('button .lbl')].some(b=>b.textContent==='详情'||b.textContent==='Details'))?.closest('section')`,
};
const rectOf = (expr: string) => `(()=>{const e=${expr};if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-12),y:Math.max(0,r.y-12+scrollY),width:r.width+24,height:r.height+24}})()`;

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-sweep2-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const demos: { kill: () => void }[] = [];

async function walk(port: number, lang: "zh" | "en") {
  for (const dark of process.env.SHOT_PAPER ? [process.env.SHOT_PAPER === "dark"] : [false, true]) {
    for (const w of WIDTHS) {
      const paper = dark ? "dark" : "light";
      for (const pane of (process.env.SHOT_ONLY ?? "partner,memory").split(",")) {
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
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#settings=${pane}` }, sid);
        await sleep(300);
        let ok = false;
        for (let i = 0; i < 120 && !ok; i++) {
          ok = !!(await evalIn(conn, `!!document.querySelector('.set-page.pushed .set-card, .set-page.pushed .g-card, .set-page.pushed section')`, sid).catch(() => false));
          if (!ok) await sleep(150);
        }
        if (!ok) console.log(`not ready: ${pane} ${w} ${lang} ${paper}`);
        await sleep(1800);
        let tall = h;
        const grow = async () => {
          const extra = Number(await evalIn(conn, EXTRA, sid)) || 0;
          if (extra > 0) {
            tall = Math.min(tall + extra + 8, 7000);
            await metrics(tall);
            await sleep(1600);
          }
        };
        await grow();
        const name = `${w}-${lang}-${paper}-${pane}`;
        const shot = async (file: string, clip?: { x: number; y: number; width: number; height: number }) => {
          if (clip && clip.y + clip.height > tall) {
            tall = Math.min(Math.ceil(clip.y + clip.height + 24), 7000);
            await metrics(tall);
            await sleep(1200);
          }
          const r = await conn.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }, sid);
          writeFileSync(join(OUT, `${file}.png`), Buffer.from(r.data, "base64"));
          console.log("shot", join(OUT, `${file}.png`));
        };
        await shot(name);
        const spots = pane === "partner" ? ["title", "tasks-head", "more"] : ["title", "details-foot"];
        for (const s of spots) {
          const r = await evalIn(conn, rectOf(SPOTS[s]!), sid);
          if (r) await shot(`${name}-${s}@2x`, r);
          else console.log(`no ${s} on ${name}`);
        }
        if (pane === "partner") {
          // 做事的规则 open: its closed-state line goes while the rules stand under it.
          await evalIn(conn, `document.querySelector('.set-page.pushed section.more-tier .g-open')?.click()`, sid);
          await sleep(900);
          await grow();
          const r = await evalIn(conn, rectOf(SPOTS.more!), sid);
          if (r) await shot(`${name}-more-rules-open@2x`, r);
        } else {
          // 详情 open: its chevron turns down while the facts stand in the card.
          await evalIn(conn, `${SPOTS["details-foot"]}?.querySelector('button[aria-expanded]')?.click()`, sid);
          await sleep(900);
          await grow();
          const r = await evalIn(conn, rectOf(SPOTS["details-card"]!), sid);
          if (r) await shot(`${name}-details-open@2x`, r);
        }
        await conn.send("Target.closeTarget", { targetId: created.targetId });
      }
    }
  }
}

try {
  let n = 0;
  for (const lang of process.env.SHOT_LANG ? [process.env.SHOT_LANG as "zh" | "en"] : (["zh", "en"] as const)) {
    const port = 7971 + n++;
    demos.push(await startDemo({ DEMO_LANG: lang, DEMO_AUTOUPDATE: "0", DEMO_NEEDS: "1" }, port));
    await sleep(2500);
    await walk(port, lang);
  }
} finally {
  demos.forEach((d) => d.kill());
  await conn.send("Browser.close").catch(() => {});
}
