// D730 (#284, nowledge-co/mem#11743): the web/phone shots of the self-hosted Local Bridge
// states. Drives a real demo core in headless Chrome: a settled Settings › Agent messaging page at
// 390 (phone) and 1000 (desktop), zh or en, light or dark; each PNG is 2x and under 4096 px.
//   SHOT_PORT=7791 SHOT_LANG=zh SHOT_STAGE=local-old SHOT_DARK=0 bun apps/web/shot-localbridge.ts
// The demo cores come from apps/web/demo-memory.ts (DEMO_MEM=local_old|local_unsupported|local_on).
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "localbridge", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const PORT = process.env.SHOT_PORT ?? "7791";
const LANG = process.env.SHOT_LANG === "en" ? "en" : "zh";
const STAGE = process.env.SHOT_STAGE ?? "local-old";
const DARK = process.env.SHOT_DARK === "1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (c: CdpConn, expr: string, sid: string) => c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

/** The text the state must show before a shot (the Local step / note), so a blank shell is never shot. */
const WANT: Record<string, Record<string, string>> = {
  "local-old": { zh: "还不会走 Local Bridge", en: "can't use Local Bridge yet" },
  "local-unsupported": { zh: "还没开放收发", en: "doesn't offer messaging yet" },
  "local-on": { zh: "断开只停这台电脑", en: "disconnecting stops only this computer" },
};
const want = WANT[STAGE]?.[LANG];
if (!want) throw new Error(`no state ${STAGE}/${LANG}`);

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
  // Bring the Local words into view (the step can sit below the switch on a phone).
  await evalIn(conn, `(()=>{const t=${JSON.stringify(want)};const txt=(x)=>((x.textContent||"").replace(/[\\u2060\\u200b]/g,""));const e=[...document.querySelectorAll("body *")].find(x=>x.children.length===0&&txt(x).includes(t));e?.scrollIntoView({block:"center"});return !!e})()`, sid);
  await sleep(350);
  const s = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
  const file = join(OUT, `${STAGE}-web-${LANG}-${DARK ? "dark" : "light"}-${name}.png`);
  writeFileSync(file, Buffer.from(s.data, "base64"));
  console.log("shot", file);
}

const prof = mkdtempSync(join(tmpdir(), "localbridge-cdp-"));
const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
try {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: DARK ? "dark" : "light" }] }, sid);
  // The client's language is its own stored choice: set it before any page script runs.
  await conn.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})}catch{}` }, sid);
  const base = `http://127.0.0.1:${PORT}`;
  await conn.send("Page.navigate", { url: base + "/" }, sid);
  await waitFor(conn, sid, "document.readyState === 'complete'");
  // The client's language is its own stored choice; set it before the app page opens.
  await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})`, sid);
  await conn.send("Page.navigate", { url: `${base}/app#settings=peers` }, sid);
  if (!(await waitFor(conn, sid, `document.body && document.body.innerText.replace(/[\\u2060\\u200b]/g,"").includes(${JSON.stringify(want)})`))) {
    throw new Error(`state never showed: ${want}; lang=${String(await evalIn(conn, "localStorage.getItem('ducter.lang')", sid))}; url=${String(await evalIn(conn, "location.href", sid))}; got ${String(await evalIn(conn, "document.body?.innerText?.slice(0,2400)", sid))}`);
  }
  await sleep(500);
  await shot(conn, sid, 1000, 1400, "desktop");
  await shot(conn, sid, 390, 1800, "phone");
} finally {
  try {
    await conn.send("Browser.close");
  } catch {}
  chrome.proc?.kill?.();
}
