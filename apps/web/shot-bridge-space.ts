// D755 (D705 (4), research/258 item 1): the web/phone shots of the Bridge place step.
// Drives a real demo core in headless Chrome (apps/web/demo-memory.ts): Settings › Agent messaging at
// 390 (phone) and 1180 (desktop), zh or en, light or dark; each PNG is 2x and under 4096 px.
//   SHOT_PORT=7791 SHOT_LANG=zh SHOT_STAGE=bridge_space SHOT_OPEN=0 SHOT_DARK=0 bun apps/web/shot-bridge-space.ts
// SHOT_STAGE: bridge_space (Mem's answer: one line + 换个地方) · bridge_pick (no answer: the list).
// SHOT_OPEN=1: tap 换个地方 and shoot the list too (bridge_space only).
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "bridge-space", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const PORT = process.env.SHOT_PORT ?? "7791";
const LANG = process.env.SHOT_LANG === "en" ? "en" : "zh";
const DARK = process.env.SHOT_DARK === "1";
const STAGE = process.env.SHOT_STAGE ?? "bridge_space";
const OPEN = process.env.SHOT_OPEN === "1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

const WANT: Record<string, Record<string, string>> = {
  bridge_space: { zh: "你的 agent 在「我的小天地」里找我", en: "Your agents reach me in “Personal”" },
  bridge_pick: { zh: "有几个只有你能看到的地方", en: "Several places only you can see" },
};
const ROW = { zh: "工作笔记", en: "Work notes" };
const want = WANT[STAGE]?.[LANG];
if (!want) throw new Error(`no state ${STAGE}/${LANG}`);
const CHANGE = LANG === "zh" ? "换个地方" : "Switch";
const STEPS = LANG === "zh" ? "每一步" : "Steps";

const clean = (s: string) => s.replace(/[\u2060\u200b]/g, "");
async function waitFor(conn: CdpConn, sid: string, expr: string, n = 160): Promise<boolean> {
  for (let i = 0; i < n; i++) {
    if (await evalIn(conn, expr, sid).catch(() => false)) return true;
    await sleep(120);
  }
  return false;
}

async function shot(conn: CdpConn, sid: string, w: number, h: number, name: string) {
  await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: h }, sid);
  await sleep(350);
  // Bring the place step into view (it sits under the switch and the intro on a phone).
  await evalIn(conn, `(()=>{const e=document.querySelector(".mem-setup")||document.body;for(let p=e.parentElement;p;p=p.parentElement){if(p.scrollHeight>p.clientHeight+20){const top=e.getBoundingClientRect().top-p.getBoundingClientRect().top;p.scrollTop+=top-48;}}return true})()`, sid);
  await sleep(400);
  const s = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
  const file = join(OUT, `${STAGE}-${OPEN && name !== "done" ? "open" : "closed"}-web-${w}-${LANG}-${DARK ? "dark" : "light"}-${name}.png`);
  writeFileSync(file, Buffer.from(s.data, "base64"));
  console.log("shot", file);
}

const prof = mkdtempSync(join(tmpdir(), "bridge-space-cdp-"));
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
  await conn.send("Page.navigate", { url: `${base}/app#settings=peers` }, sid);
  // The setup is folded behind 每一步 once every step is done (the person's own home connects by itself).
  const showed = async () => !!(await evalIn(conn, `document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(want)})`, sid).catch(() => false));
  if (!(await waitFor(conn, sid, `document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(STEPS)}) || document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(want)})`))) {
    throw new Error(`neither the steps nor the place showed; got ${clean(String(await evalIn(conn, "document.body?.innerText?.slice(0,2400)", sid)))}`);
  }
  for (let i = 0; i < 4 && !(await showed()); i++) {
    await evalIn(conn, `(()=>{const clean=(x)=>((x.textContent||"").replace(/[\\u2060\\u200b]/g,""));const b=[...document.querySelectorAll("button")].find(x=>clean(x).includes(${JSON.stringify(STEPS)}));b?.click();return !!b})()`, sid);
    await sleep(800);
  }
  if (!(await waitFor(conn, sid, `document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(want)})`))) {
    throw new Error(`state never showed: ${want}; got ${clean(String(await evalIn(conn, "document.body?.innerText?.slice(0,2400)", sid)))}`);
  }
  await sleep(600);
  await shot(conn, sid, 1180, 1400, "done");
  await shot(conn, sid, 390, 1600, "done");
  if (OPEN && STAGE === "bridge_space") {
    const opened = async () => !!(await evalIn(conn, `document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(ROW[LANG])})`, sid).catch(() => false));
    for (let i = 0; i < 4 && !(await opened()); i++) {
      await evalIn(conn, `(()=>{const clean=(x)=>((x.textContent||"").replace(/[\\u2060\\u200b]/g,""));const root=document.querySelector(".mem-setup")||document;const b=[...root.querySelectorAll("button")].find(x=>clean(x).includes(${JSON.stringify(CHANGE)}));if(!b)return false;b.click();return true})()`, sid);
      await sleep(700);
    }
    if (!(await opened())) {
      const setup = String((await evalIn(conn, `(()=>{const root=document.querySelector(".mem-setup");return root?root.innerText:"no setup"})()`, sid)) ?? "");
      throw new Error(`the 换个地方 list never opened; setup=${clean(setup).slice(0, 900)}`);
    }
    await sleep(500);
    await shot(conn, sid, 1180, 1600, "list");
    await shot(conn, sid, 390, 1700, "list");
  }
} finally {
  try {
    await conn.send("Browser.close");
  } catch {}
  try {
    chrome.proc?.kill();
  } catch {}
}
