// D-PENDING (research/258 item 4): the web/phone shots of the Nowledge Mem sign-in step (去 Nowledge Mem
// 拿登录链接 / Get a sign-in link from Nowledge Mem, then the field). Drives a real demo core in headless
// Chrome (apps/web/demo-memory.ts, DEMO_MEM=sign_in: a scripted nmem, never the real one): Settings ›
// Memory at 390 (phone) and 1180 (desktop), zh or en, light or dark; each PNG is 2x, plus a 2x crop of
// the step's actions. Start the demo first:
//   DUCTER_PORT=7792 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_MEM=sign_in bun apps/web/demo-memory.ts
//   SHOT_PORT=7792 SHOT_LANG=zh SHOT_DARK=0 SHOT_TAG=after bun apps/web/shot-mem-signin.ts
// Writes .shots/mem-signin/<SHOT_TAG>/web/ (DUCTER_SHOTS_DIR overrides the .shots root).
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const TAG = process.env.SHOT_TAG ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "mem-signin", TAG, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const PORT = process.env.SHOT_PORT ?? "7792";
const LANG = process.env.SHOT_LANG === "en" ? "en" : "zh";
const DARK = process.env.SHOT_DARK === "1";
const WANT = LANG === "zh" ? "登录你的 Nowledge Mem" : "Sign in to your Nowledge Mem";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function waitFor(conn: CdpConn, sid: string, expr: string, n = 160): Promise<boolean> {
  for (let i = 0; i < n; i++) {
    if (await evalIn(conn, expr, sid).catch(() => false)) return true;
    await sleep(120);
  }
  return false;
}

async function shot(conn: CdpConn, sid: string, w: number, h: number) {
  await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: h }, sid);
  await sleep(350);
  await evalIn(conn, `(()=>{const e=document.querySelector(".setup-step.look-now")||document.querySelector(".mem-setup")||document.body;for(let p=e.parentElement;p;p=p.parentElement){if(p.scrollHeight>p.clientHeight+20){const top=e.getBoundingClientRect().top-p.getBoundingClientRect().top;p.scrollTop+=top-120;}}return true})()`, sid);
  await sleep(400);
  const name = `web-${w}-${LANG}-${DARK ? "dark" : "light"}`;
  const s = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(s.data, "base64"));
  const box = await evalIn(conn, `(()=>{const e=document.querySelector(".setup-step.look-now");if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-8),y:Math.max(0,r.y-8),width:Math.min(innerWidth,r.width+16),height:r.height+16}})()`, sid);
  if (box) {
    const c = await conn.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } }, sid);
    writeFileSync(join(OUT, `${name}-step@2x.png`), Buffer.from(c.data, "base64"));
  }
  const sideways = await evalIn(conn, `document.documentElement.scrollWidth>innerWidth`, sid);
  console.log("shot", name, "sideways", sideways, "link", await evalIn(conn, `(()=>{const a=[...document.querySelectorAll(".setup-step a.btn")].find(x=>/Nowledge Mem/.test(x.textContent||""));return a?a.href:null})()`, sid));
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "mem-signin-cdp-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
try {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: DARK ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
  await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})}catch{}` }, sid);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app#settings=memory` }, sid);
  if (!(await waitFor(conn, sid, `document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(WANT)})`))) {
    throw new Error(`the sign-in step never showed; got ${String(await evalIn(conn, "document.body?.innerText?.slice(0,1600)", sid))}`);
  }
  await sleep(600);
  await shot(conn, sid, 1180, 1100);
  await shot(conn, sid, 390, 1200);
} finally {
  try {
    await conn.send("Browser.close");
  } catch {}
  try {
    chrome.proc?.kill();
  } catch {}
}
