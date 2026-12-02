// The D697 leftovers pass (settings-pass-150): To-do sources' one count, Accounts' fault said once,
// Your devices' update words, the phone list's one exit and Agent messaging's Local disconnect note.
// Drives real demo cores (apps/web/demo-settings-real.ts with DEMO_NEEDS=1, and
// apps/web/demo-memory.ts DEMO_MEM=local_on / local_on127) in headless Chrome: fakes, never the
// network, never the person's home. 390 and 1000, zh and en, light and dark, 2x, plus a 2x crop
// of each changed row.
//   DUCTER_SHOTS_DIR=.shots/settings-pass-150/after bun apps/web/shot-settings-pass-150.ts
// SHOT_LANG, SHOT_PAPER (light|dark), SHOT_W and SHOT_ONLY (a comma list of shot names) narrow it.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots", "settings-pass-150"), "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
const ONLY = process.env.SHOT_ONLY?.split(",").filter(Boolean);

async function startDemo(script: string, env: Record<string, string>, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-150-data-"));
  const proc = spawn("bun", [script], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, ...env }, stdio: ["ignore", "pipe", "pipe"] });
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

/** One shot: which page, what to wait for, and the element to crop at 2x. */
type Shot = { name: string; page: string; wait: string; crop?: string };
const real: Shot[] = [
  { name: "todos", page: "todos", wait: `document.querySelector('.todo-counts:not(.muted)')`, crop: `document.querySelector('.todo-counts:not(.muted)')?.closest('.set-card')` },
  { name: "accounts", page: "accounts", wait: `document.querySelector('.set-page.pushed .set-card')`, crop: `(()=>{const h=document.querySelector('.set-page.pushed .set-title');const c=document.querySelector('.set-page.pushed .set-card');return h&&c?{top:h,bottom:c}:null})()` },
  { name: "devices", page: "devices", wait: `document.querySelector('.set-page.pushed .set-card')`, crop: `(()=>{const h=document.querySelector('.set-page.pushed .set-title');const cs=[...document.querySelectorAll('.set-page.pushed .set-card')];return h&&cs.length?{top:h,bottom:cs[Math.min(1,cs.length-1)]}:null})()` },
  { name: "list", page: "", wait: `document.querySelector('.set-list')`, crop: `(()=>{const l=document.querySelector('.set-list');const f=document.querySelector('.sheet > .sheet-close');return l?{top:l,bottom:f&&getComputedStyle(f).display!=='none'?f:l}:null})()` },
];
const peers = (stage: string): Shot => ({ name: `peers-${stage}`, page: "peers", wait: `[...document.querySelectorAll('.set-page.pushed small,.set-page.pushed p')].some(e=>/「|“/.test(e.textContent||''))`, crop: `[...document.querySelectorAll('.set-page.pushed small,.set-page.pushed p')].find(e=>/「|“/.test(e.textContent||''))?.closest('.set-card')` });

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-150-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const demos: { kill: () => void }[] = [];

async function walk(port: number, lang: "zh" | "en", shots: Shot[], prefix = "") {
  for (const dark of process.env.SHOT_PAPER ? [process.env.SHOT_PAPER === "dark"] : [false, true]) {
    for (const w of process.env.SHOT_W ? [Number(process.env.SHOT_W)] : [390, 1000]) {
      const paper = dark ? "dark" : "light";
      for (const s of shots) {
        if (ONLY && !ONLY.includes(s.name)) continue;
        if (s.name === "list" && w > 500) continue; // the phone's list; a wide sheet is a rail
        const created = await conn.send("Target.createTarget", { url: "about:blank" });
        const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
        await conn.send("Page.enable", {}, sid);
        await conn.send("Runtime.enable", {}, sid);
        const h = 1900;
        await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: h }, sid);
        await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
        if (w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
        for (let i = 0; i < 100 && (await evalIn(conn, "document.readyState", sid)) !== "complete"; i++) await sleep(100);
        await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
        // A hash-only navigation keeps the page: leave it first, so the page loads again in the language.
        await conn.send("Page.navigate", { url: "about:blank" }, sid);
        await sleep(200);
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#settings${s.page ? `=${s.page}` : ""}` }, sid);
        await sleep(300);
        for (let i = 0; i < 100 && (await evalIn(conn, "document.readyState", sid)) !== "complete"; i++) await sleep(100);
        let ok = false;
        for (let i = 0; i < 120 && !ok; i++) {
          ok = !!(await evalIn(conn, `!!(${s.wait})`, sid).catch(() => false));
          if (!ok) await sleep(150);
        }
        if (!ok) console.log(`not ready: ${s.name} ${w} ${lang} ${paper}`);
        await sleep(1500);
        const base = `web-${w}-${lang}-${paper}-${prefix}${s.name}`;
        const full = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
        writeFileSync(join(OUT, `${base}.png`), Buffer.from(full.data, "base64"));
        console.log("shot", join(OUT, `${base}.png`));
        if (s.crop) {
          const r = await evalIn(
            conn,
            `(()=>{const x=${s.crop};if(!x)return null;const t=(x.top||x).getBoundingClientRect(),b=(x.bottom||x).getBoundingClientRect();const l=Math.min(t.left,b.left),rr=Math.max(t.right,b.right);return{x:Math.max(0,l-12),y:Math.max(0,t.top-12),w:Math.min(innerWidth,rr-l+24),h:Math.min(1800,b.bottom-t.top+24)}})()`,
            sid,
          );
          if (r && r.w > 0 && r.h > 0) {
            const c = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } }, sid);
            writeFileSync(join(OUT, `${base}-crop@2x.png`), Buffer.from(c.data, "base64"));
          } else console.log(`no crop: ${base}`);
        }
        await conn.send("Target.closeTarget", { targetId: created.targetId });
      }
    }
  }
}

try {
  let n = 0;
  for (const lang of process.env.SHOT_LANG ? [process.env.SHOT_LANG as "zh" | "en"] : (["zh", "en"] as const)) {
    if (!ONLY || ONLY.some((o) => !o.startsWith("peers"))) {
      const port = 7981 + n++;
      demos.push(await startDemo("apps/web/demo-settings-real.ts", { DEMO_LANG: lang, DEMO_AUTOUPDATE: "0", DEMO_NEEDS: "1" }, port));
      await sleep(2500);
      await walk(port, lang, real);
    }
    for (const stage of ["local_on", "local_on127"]) {
      if (ONLY && !ONLY.includes(`peers-${stage}`)) continue;
      const port = 7981 + n++;
      demos.push(await startDemo("apps/web/demo-memory.ts", { DEMO_LANG: lang, DEMO_MEM: stage }, port));
      await sleep(2500);
      await walk(port, lang, [peers(stage)]);
    }
  }
} finally {
  demos.forEach((d) => d.kill());
  await conn.send("Browser.close").catch(() => {});
}
