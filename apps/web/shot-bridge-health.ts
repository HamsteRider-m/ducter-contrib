// D757 (research/258 item 3): the web/phone shots of the mailbox health, read-only.
// Drives a real demo core in headless Chrome (apps/web/demo-bridge-health.ts): Settings › Agent
// messaging at 390 and 1180, zh or en, light or dark; each PNG is 2x and under 4096 px.
//   DUCTER_PORT=7471 DEMO_STAGE=healthy DEMO_LANG=zh bun apps/web/demo-bridge-health.ts &
//   SHOT_PORT=7471 SHOT_STAGE=healthy SHOT_LANG=zh SHOT_DARK=0 bun apps/web/shot-bridge-health.ts
// SHOT_STAGE: healthy (the quiet 上一条 … 到 under the Nowledge Mem card) · two (two homes reading
// the same mailbox: the existing 只留这台 row, and the same quiet line).
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "bridge-health", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const PORT = process.env.SHOT_PORT ?? "7471";
const LANG = process.env.SHOT_LANG === "en" ? "en" : "zh";
const DARK = process.env.SHOT_DARK === "1";
const STAGE = process.env.SHOT_STAGE ?? "healthy";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

const WANT: Record<string, Record<string, string[]>> = {
  healthy: { zh: ["上一条", "分钟前到"], en: ["Last message arrived", "min ago"] },
  two: { zh: ["只留这台", "上一条"], en: ["Keep only this one", "Last message arrived"] },
};
const wants = WANT[STAGE]?.[LANG];
if (!wants) throw new Error(`no state ${STAGE}/${LANG}`);
const clean = (s: string) => s.replace(/[\u2060\u200b]/g, "");
async function waitFor(conn: CdpConn, sid: string, expr: string, n = 200): Promise<boolean> {
  for (let i = 0; i < n; i++) {
    if (await evalIn(conn, expr, sid).catch(() => false)) return true;
    await sleep(120);
  }
  return false;
}
const has = (conn: CdpConn, sid: string, text: string) =>
  evalIn(conn, `!!(document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(text)}))`, sid).catch(() => false);

async function shot(conn: CdpConn, sid: string, w: number, h: number, name: string) {
  await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: h }, sid);
  await sleep(350);
  // Bring the row shot into view: the Nowledge Mem card for healthy, the problem group for two.
  const want = STAGE === "two" ? (LANG === "zh" ? "只留这台" : "Keep only this one") : "Nowledge Mem";
  await evalIn(conn, `(()=>{const clean=(x)=>((x.textContent||"").replace(/[\\u2060\\u200b]/g,""));const all=[...document.querySelectorAll("button, .g-head, .g-row, .mem-setup")];const e=all.find(x=>clean(x).includes(${JSON.stringify(want)}))||document.querySelector(".mem-setup")||document.body;for(let p=e.parentElement;p;p=p.parentElement){if(p.scrollHeight>p.clientHeight+20){const top=e.getBoundingClientRect().top-p.getBoundingClientRect().top;p.scrollTop+=top-48;}}return true})()`, sid);
  await sleep(450);
  const s = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
  const file = join(OUT, `web-${w}-${LANG}-${DARK ? "dark" : "light"}-${STAGE}-${name}.png`);
  writeFileSync(file, Buffer.from(s.data, "base64"));
  console.log("shot", file);
}

const prof = mkdtempSync(join(tmpdir(), "bridge-health-cdp-"));
const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
try {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: DARK ? "dark" : "light" }] }, sid);
  await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})}catch{}` }, sid);
  const base = `http://127.0.0.1:${PORT}`;
  await conn.send("Page.navigate", { url: base + "/" }, sid);
  await waitFor(conn, sid, "document.readyState === 'complete'");
  await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})`, sid);
  // Let the app take the first frame and its settings, then open the pane with a hash change (a
  // full reload in between can race the service worker and land on the conversation).
  await waitFor(conn, sid, "!!document.querySelector('.app-shell, .conv, .welcome') || document.body.innerText.length > 40");
  await sleep(1200);
  await evalIn(conn, `(()=>{const h="#settings=peers";if(location.hash!==h){location.hash=h;}else{dispatchEvent(new HashChangeEvent("hashchange"));}return location.href})()`, sid);
  if (!(await waitFor(conn, sid, `document.body && document.body.innerText.replace(/[\u2060\u200b]/g,"").includes(${JSON.stringify(LANG === "zh" ? "Agent 通信" : "Agent messaging")})`))) {
    // The rail or list is there: tap it (the hash may have been replaced before settings arrived).
    await evalIn(conn, `(()=>{const clean=(x)=>((x.textContent||"").replace(/[\u2060\u200b]/g,""));const b=[...document.querySelectorAll("button, a")].find(x=>clean(x).includes(${JSON.stringify(LANG === "zh" ? "Agent 通信" : "Agent messaging")}));b?.click();return !!b})()`, sid);
    await sleep(1200);
  }
  for (const w of wants) {
    if (!(await waitFor(conn, sid, `document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(w)})`))) {
      throw new Error(`state never showed: ${w}; got ${clean(String(await evalIn(conn, "document.body?.innerText?.slice(0,3000)", sid)))}`);
    }
  }
  await sleep(900);
  await shot(conn, sid, 1180, 1600, "full");
  await shot(conn, sid, 390, 1600, "full");
} finally {
  try {
    await conn.send("Browser.close");
  } catch {}
  try {
    chrome.proc?.kill();
  } catch {}
}
