// D-PENDING (#374, D800 (6)): a partner makes a partner, its one card in the conversation, in a
// demo core (fakes, never the network): the person's ask, the partner's line, the drawing task's
// done and the card with the figure in its six states. 390 and 1000, zh and en, light and dark;
// the cap (DEMO_PARTNER_DRAFT_FULL); and Add it, after which the new partner is shown.
//   DEMO_PARTNER_DRAFT=<a folder holding figure/> [DUCTER_CHROME=...] bun apps/web/shot-partner-draft.ts
// Writes .shots/partner-makes-partner/web-*.png (DUCTER_SHOTS_DIR overrides). Headless Chrome only.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "partner-makes-partner");
mkdirSync(OUT, { recursive: true });
const FIX = process.env.DEMO_PARTNER_DRAFT;
if (!FIX) throw new Error("set DEMO_PARTNER_DRAFT to a folder holding figure/");
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Cdp = NonNullable<Awaited<ReturnType<typeof connectCdp>>>;
const evalIn = (conn: Cdp, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(port: number, lang: string, full: boolean): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "partner-draft-"));
  const proc = spawn("bun", ["apps/web/demo.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_AUTOUPDATE: "0", DEMO_LANG: lang, DEMO_PARTNERS: "1", DEMO_PARTNER_DRAFT: FIX!, ...(full ? { DEMO_PARTNER_DRAFT_FULL: "1" } : {}) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  proc.stdout?.resume();
  for (let i = 0; i < 400; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/app`)).ok) break;
    } catch {}
    await sleep(150);
  }
  await sleep(1500);
  return { kill: () => proc.kill() };
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "partner-draft-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("no CDP");
const demos: { kill: () => void }[] = [];

async function page(p: number, lang: string, paper: string, w: number) {
  const h = w <= 500 ? 844 : 900;
  const { targetId } = await conn!.send("Target.createTarget", { url: "about:blank" });
  const s = (await conn!.send("Target.attachToTarget", { targetId, flatten: true })).sessionId as string;
  await conn!.send("Page.enable", {}, s);
  await conn!.send("Runtime.enable", {}, s);
  await conn!.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: h }, s);
  await conn!.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }, { name: "prefers-reduced-motion", value: "reduce" }] }, s);
  await conn!.send("Page.navigate", { url: `http://127.0.0.1:${p}/app` }, s);
  await sleep(1500);
  await evalIn(conn!, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, s);
  await conn!.send("Page.reload", {}, s);
  await sleep(2500);
  // On a phone the conversation is a level under the list of partners: open the default's.
  await evalIn(conn!, `(()=>{const r=[...document.querySelectorAll('.pl-rows button, .pl-row')].find(x=>/Ducter/.test(x.textContent||''));r?.click();return !!r})()`, s);
  await sleep(900);
  await evalIn(conn!, `document.querySelector('.askq.pdraft')?.scrollIntoView({block:'center'})`, s);
  await sleep(900);
  return { s, targetId };
}

const shoot = async (s: string, name: string, clip?: boolean) => {
  const box = clip ? await evalIn(conn!, `(()=>{const e=document.querySelector('.askq.pdraft .decision');if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x-12,y:r.y-12,width:r.width+24,height:r.height+24}})()`, s) : null;
  const shot = await conn!.send("Page.captureScreenshot", { format: "png", ...(box ? { clip: { ...box, scale: 1 } } : {}) }, s);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
};

try {
  let port = 7971;
  for (const lang of ["zh", "en"] as const) {
    const p = port++;
    demos.push(await startDemo(p, lang, false));
    for (const paper of ["light", "dark"] as const) {
      for (const w of [390, 1000]) {
        const { s, targetId } = await page(p, lang, paper, w);
        const n = await evalIn(conn, `[...document.querySelectorAll('.askq.pdraft .avatar')].length`, s);
        const overflow = await evalIn(conn, `document.documentElement.scrollWidth>innerWidth`, s);
        // The card's left and right edges against the partner's bubble above it (one left edge).
        const edges = await evalIn(conn, `(()=>{const c=document.querySelector('.askq.pdraft .decision')?.getBoundingClientRect();const b=[...document.querySelectorAll('.partner > .bubble')].map(x=>x.getBoundingClientRect()).find(r=>c&&r.bottom<=c.top);return c&&b?{card:[Math.round(c.left),Math.round(c.right)],bubble:[Math.round(b.left),Math.round(b.right)],vw:innerWidth}:null})()`, s);
        console.log(lang, paper, w, "faces", n, "sideways", overflow, JSON.stringify(edges));
        await shoot(s, `web-card-${w}-${lang}-${paper}`);
        await shoot(s, `web-card-${w}-${lang}-${paper}-card@2x`, true);
        await conn.send("Target.closeTarget", { targetId });
      }
    }
    // Add it: the new partner walks into its own conversation (1000, light).
    {
      const { s, targetId } = await page(p, lang, "light", 1000);
      await evalIn(conn, `[...document.querySelectorAll('.askq.pdraft button')].find(b=>/加进来|Add it/.test(b.textContent||''))?.click()`, s);
      await sleep(2500);
      console.log(lang, "after Add it, shown:", await evalIn(conn, `document.querySelector('.bar, header')?.textContent?.slice(0,60)`, s));
      await shoot(s, `web-added-1000-${lang}-light`);
      await conn.send("Target.closeTarget", { targetId });
    }
    const q = port++;
    demos.push(await startDemo(q, lang, true));
    for (const w of [390, 1000]) {
      const { s, targetId } = await page(q, lang, "light", w);
      await shoot(s, `web-card-full-${w}-${lang}-light-card@2x`, true);
      await conn.send("Target.closeTarget", { targetId });
    }
  }
} finally {
  for (const d of demos) d.kill();
  chrome.proc.kill();
}
