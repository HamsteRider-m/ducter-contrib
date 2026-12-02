// #371 (HamsteRider-m): the 换谁来做 / Switch sheet of a code task and a folder task on a Worker PC
// that lost its agents (demo-issue371.ts). The code task is offered the Mac (its branch is pushed
// first); the folder task greys the Mac with the folder's reason. Drives the real client in headless
// Chrome over CDP at 1000 and 390, zh and en, light and dark, 2x. Into .shots/issue371/
// (DUCTER_SHOTS_DIR overrides; LABEL names the run, default "after").
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-issue371.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const LABEL = process.env.LABEL ?? "after";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue371", LABEL);
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, sid).then((r) => r?.result?.value);
const H = 1000;

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "issue371-data-"));
  const proc = spawn("bun", ["apps/web/demo-issue371.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("READY") && (clearTimeout(tm), res()));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => (proc.kill(), rmSync(dataDir, { recursive: true, force: true })), port };
}

async function shoot(conn: CdpConn, sid: string, name: string) {
  await sleep(300);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
  console.log("shot", name);
}
async function crop(conn: CdpConn, sid: string, sel: string, name: string, pad = 14) {
  const r = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return{x:r.left+scrollX,y:r.top+scrollY,w:r.width,h:r.height};})()`, sid);
  if (!r) return console.log("no crop", name);
  await sleep(200);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + 2 * pad, height: r.h + 2 * pad, scale: 2 } }, sid);
  writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "issue371-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME!, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
  const conn = await connectCdp(chrome.wsUrl);
  const tag = (s: string) => `${s}-${w}-${lang}-${dark ? "dark" : "light"}`;
  try {
    for (const id of ["t_csv", "t_notes"]) {
      const created = await conn.send("Target.createTarget", { url: "about:blank" });
      const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
      await conn.send("Page.enable", {}, sid);
      await conn.send("Runtime.enable", {}, sid);
      const touch = w <= 500;
      await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: H, deviceScaleFactor: 2, mobile: touch, screenWidth: w, screenHeight: H }, sid);
      await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
      await conn.send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` }, sid);
      await sleep(1200);
      await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
      await conn.send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app#task=${id}` }, sid);
      await sleep(300);
      await conn.send("Page.reload", {}, sid);
      await sleep(1500);
      const label = lang === "zh" ? "换谁来做" : "Switch who does it";
      let opened = false;
      for (let i = 0; i < 80 && !opened; i++) {
        opened = !!(await evalIn(conn, `(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent?.trim().startsWith(${JSON.stringify(label)}));if(!b)return false;b.click();return true;})()`, sid));
        if (!opened) await sleep(150);
      }
      for (let i = 0; i < 60; i++) {
        if (await evalIn(conn, `!!document.querySelector(".switch-list .cand")`, sid)) break;
        await sleep(150);
      }
      await sleep(600);
      await evalIn(conn, `document.querySelector(".switch-list")?.scrollIntoView({block:"start"})`, sid);
      await shoot(conn, sid, tag(`${id}-sheet`));
      await crop(conn, sid, ".switch-list", tag(`${id}-list`));
      // The code task: pick the Mac's Claude Code, so the move's own lines and Go show.
      if (id === "t_csv") {
        const picked = await evalIn(conn, `(()=>{const b=[...document.querySelectorAll(".switch-list .cand:not(.off)")].find(b=>/Claude Code/.test(b.textContent??""));if(!b)return false;b.click();return true;})()`, sid);
        await sleep(400);
        if (picked) {
          await shoot(conn, sid, tag(`${id}-picked`));
          await crop(conn, sid, ".switch-list", tag(`${id}-picked-list`));
        }
      }
      console.log(tag(id), JSON.stringify(await evalIn(conn, `[...document.querySelectorAll(".switch-list .cand")].map(b=>(b.classList.contains("off")?"off: ":"on: ")+b.textContent?.replace(/\\s+/g," ").trim())`, sid)));
      await conn.send("Target.closeTarget", { targetId: created.targetId });
    }
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
    rmSync(prof, { recursive: true, force: true });
  }
}

let port = 7471;
for (const lang of ["zh", "en"]) for (const dark of [false, true]) for (const w of [1000, 390]) await runOne(lang, dark, w, port++);
process.exit(0);
