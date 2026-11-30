// D713 (persoffer): the morning note in a second partner's own conversation, web and phone,
// from the real client (demo-persoffer.ts) in headless Chrome. Before: every offer is the default
// partner's, so 小新's conversation holds only yesterday's exchange. After: 小新's own short morning
// note is there, under its own name. 390 (phone), 1180 and 1400; zh and en; light and dark; with 2x
// crops of the note (or, before, the last thing said). Each PNG under 4096 px, into
// .shots/persoffer/web/ (DUCTER_SHOTS_DIR overrides).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-persoffer.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const BASE = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "persoffer", "web");
let OUT = join(BASE, "after");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) =>
  conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

interface Demo {
  port: number;
  kill: () => void;
}

async function startDemo(phase: "before" | "after", lang: "zh" | "en"): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), `persoffer-${phase}-${lang}-`));
  // A port of the demo's own (0 lets the core choose): a stale demo from an earlier run on a fixed
  // port would answer /health first and every "before" shot would silently be an "after" one.
  const proc = spawn("bun", ["apps/web/demo-persoffer.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: "0", DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, ...(phase === "before" ? { DEMO_PERSOFFER_BEFORE: "1" } : {}) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let port = 0;
  proc.stdout?.on("data", (d: Buffer) => {
    if (process.env.PERSOFFER_DEBUG) process.stdout.write(d);
    const m = /127\.0\.0\.1:(\d+)\/app/.exec(String(d));
    if (m) port = Number(m[1]);
  });
  proc.stderr?.on("data", (d: Buffer) => process.env.PERSOFFER_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 160; i++) {
    if (port) {
      try {
        if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => proc.kill("SIGKILL") };
      } catch {
        /* still starting */
      }
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${phase}/${lang} did not start`);
}

const rectOf = (conn: CdpConn, sid: string, expr: string) =>
  evalIn(conn, `(()=>{const e=${expr};if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);

async function screenshot(conn: CdpConn, sid: string, name: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", fromSurface: true }, sid);
  writeFileSync(join(OUT, name), Buffer.from(shot.data, "base64"));
  console.log("shot", name);
}

async function crop(conn: CdpConn, sid: string, expr: string, name: string) {
  const r = await rectOf(conn, sid, expr);
  if (!r) return false;
  const pad = 12;
  const shot = await conn.send(
    "Page.captureScreenshot",
    { format: "png", fromSurface: true, clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: Math.max(1, r.w + pad * 2), height: Math.max(1, r.h + pad * 2), scale: 1 } },
    sid,
  );
  writeFileSync(join(OUT, "crops", name), Buffer.from(shot.data, "base64"));
  console.log("crop", name);
  return true;
}

/** Show 小新's conversation: the partner list's row (on a phone, open the list first). */
async function showXin(conn: CdpConn, sid: string, name: string) {
  const row = `[...document.querySelectorAll(".pl-row")].find((x)=>(x.textContent||"").includes(${JSON.stringify(name)}))`;
  if (await evalIn(conn, `(()=>{const r=${row};if(!r)return false;r.click();return true;})()`, sid)) return true;
  // A phone hides the list above the conversation: its ‹ opens it.
  await evalIn(conn, `(()=>{const b=document.querySelector(".partners-back");if(!b)return false;b.click();return true;})()`, sid);
  await sleep(500);
  return !!(await evalIn(conn, `(()=>{const r=${row};if(!r)return false;r.click();return true;})()`, sid));
}

async function runOne(phase: "before" | "after", lang: "zh" | "en", w: number, dark: boolean, demo: Demo) {
  const prof = mkdtempSync(join(tmpdir(), "persoffer-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling", "--hide-scrollbars"] });
  const conn = await connectCdp(chrome.wsUrl);
  if (!conn) throw new Error("Chrome's debugger didn't open");
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  try {
    await conn.send("Page.enable", {}, sid);
    await conn.send("Runtime.enable", {}, sid);
    const height = w <= 500 ? 844 : 900;
    await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: height }, sid);
    await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
    if (w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
    await conn.send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` }, sid);
    await sleep(1400);
    await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
    await conn.send("Page.reload", { ignoreCache: true }, sid);
    await sleep(2600);
    const name = lang === "zh" ? "小新" : "Xin";
    if (!(await showXin(conn, sid, name))) throw new Error(`could not show ${name} at ${w} ${lang}`);
    // This is 小新's conversation: the words the person said to it are here (the default's are not).
    const marker = lang === "zh" ? "LLM 记忆研究" : "LLM memory research";
    let shown = false;
    for (let i = 0; i < 40; i++) {
      shown = !!(await evalIn(conn, `(document.body.innerText||"").includes(${JSON.stringify(marker)})`, sid));
      if (shown) break;
      await sleep(120);
    }
    if (!shown) {
      const info = await evalIn(conn, `JSON.stringify({text:(document.body.innerText||"").slice(0,600),rows:document.querySelectorAll(".pl-row").length,notes:document.querySelectorAll(".note").length})`, sid);
      throw new Error(`not in ${name}'s conversation at ${w}: ${info}`);
    }
    await sleep(700);
    // The newest note (after) or the newest bubble (before) in view, with the conversation's edge.
    await evalIn(conn, `(()=>{const ns=[...document.querySelectorAll(".note")];const n=ns[ns.length-1]??[...document.querySelectorAll(".bubble")].at(-1);n?.scrollIntoView({block:"center"});return true;})()`, sid);
    await sleep(500);
    const tag = `${phase}-${w}-${lang}-${dark ? "dark" : "light"}`;
    await screenshot(conn, sid, `web-${tag}.png`);
    // 2x crops: the note itself (or the last thing said, before) and the bar over this conversation.
    if (!(await crop(conn, sid, `[...document.querySelectorAll(".note")].at(-1) ?? [...document.querySelectorAll(".bubble")].at(-1)`, `note-${tag}.png`)))
      throw new Error(`nothing to crop at ${w} ${lang}`);
    await crop(conn, sid, `document.querySelector(".bar") ?? document.querySelector(".top")`, `bar-${tag}.png`);
  } finally {
    try {
      conn.close();
    } catch {
      /* closed */
    }
    chrome.proc.kill();
    rmSync(prof, { recursive: true, force: true });
  }
}

const phases: ("before" | "after")[] = (process.env.PERSOFFER_PHASE ? [process.env.PERSOFFER_PHASE as "before" | "after"] : ["before", "after"]);
const widths = (process.env.PERSOFFER_WIDTHS ?? "390,1180,1400").split(",").map(Number);
for (const phase of phases) {
  for (const lang of ["zh", "en"] as const) {
    OUT = join(BASE, phase);
    mkdirSync(join(OUT, "crops"), { recursive: true });
    const demo = await startDemo(phase, lang);
    try {
      for (const w of widths) for (const dark of [false, true]) await runOne(phase, lang, w, dark, demo);
    } finally {
      demo.kill();
    }
  }
}
console.log("--- persoffer web shots done ---");
process.on("exit", () => {});
