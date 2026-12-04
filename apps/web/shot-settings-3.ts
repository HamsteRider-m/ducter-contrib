// The settings sweep, pass 3: Settings' panes on the web and phone client, full length, over the
// real-shape demo core (apps/web/demo-settings-real.ts with DEMO_NEEDS=1: fakes, never the network,
// never the person's home), at 1180 and 390, zh and en, light and dark, 2x; and 2x crops of each
// spot the pass touched (SPOTS below).
//   DUCTER_SHOTS_DIR=.shots/settings-3/after bun apps/web/shot-settings-3.ts
// Writes <dir>/web/<width>-<lang>-<paper>-<pane>[-<spot>].png. SHOT_LANG, SHOT_PAPER, SHOT_W and
// SHOT_ONLY (panes, comma-separated; "home" is Overview) narrow it. SHOT_FIND="zh words/en words|…"
// also shoots Find a setting with those words typed.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots", "settings-3", "after"), "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
const WIDTHS = process.env.SHOT_W ? process.env.SHOT_W.split(",").map(Number) : [1180, 390];
const PANES = (process.env.SHOT_ONLY ?? "home,memory,notify,autofill,phone,devices").split(",").filter(Boolean);

async function startDemo(env: Record<string, string>, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-3-data-"));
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
// The innermost section holding one of the words, for crops.
const sectionWith = (words: string[]) => `[...document.querySelectorAll('.set-page section')].reverse().find(s=>${JSON.stringify(words)}.some(w=>s.textContent.includes(w)))`;
const SPOTS: Record<string, Record<string, string>> = {
  memory: { "mem-talk": sectionWith(["让你别的 AI 也能找到", "Let your other AI tools find"]) },
  notify: { quiet: sectionWith(["免打扰", "Quiet hours"]) },
};
const rectOf = (expr: string) => `(()=>{const e=${expr};if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-12),y:Math.max(0,r.y-12+scrollY),width:r.width+24,height:r.height+24}})()`;

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-3-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const demos: { kill: () => void }[] = [];

async function open(port: number, lang: string, w: number, paper: string, hash: string) {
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
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#${hash}` }, sid);
  await sleep(300);
  let ok = false;
  for (let i = 0; i < 120 && !ok; i++) {
    ok = !!(await evalIn(conn, `!!document.querySelector('.set-page section, .set-page .set-card, .set-page .find-field')`, sid).catch(() => false));
    if (!ok) await sleep(150);
  }
  if (!ok) console.log(`not ready: ${hash} ${w} ${lang} ${paper}`);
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
  return { sid, grow, shot, close: () => conn.send("Target.closeTarget", { targetId: created.targetId }) };
}

async function walk(port: number, lang: "zh" | "en") {
  for (const dark of process.env.SHOT_PAPER ? [process.env.SHOT_PAPER === "dark"] : [false, true]) {
    const paper = dark ? "dark" : "light";
    for (const w of WIDTHS) {
      for (const pane of PANES) {
        const p = await open(port, lang, w, paper, pane === "home" ? "settings" : `settings=${pane}`);
        await p.grow();
        const name = `${w}-${lang}-${paper}-${pane}`;
        await p.shot(name);
        for (const [s, expr] of Object.entries(SPOTS[pane] ?? {})) {
          const r = await evalIn(conn, rectOf(expr), p.sid);
          if (r) await p.shot(`${name}-${s}@2x`, r);
          else console.log(`no ${s} on ${name}`);
        }
        await p.close();
      }
      for (const q of (process.env.SHOT_FIND ?? "").split("|").filter(Boolean)) {
        const words = lang === "zh" ? q.split("/")[0]! : (q.split("/")[1] ?? q);
        const p = await open(port, lang, w, paper, "settings");
        const typed = await evalIn(conn, `(()=>{const f=document.querySelector('.find-field input');if(!f)return false;f.focus();const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(f,${JSON.stringify(words)});f.dispatchEvent(new Event('input',{bubbles:true}));return true})()`, p.sid);
        if (!typed) console.log(`no find field at ${w}`);
        await sleep(900);
        await p.shot(`${w}-${lang}-${paper}-find-${words.replace(/[^a-z0-9一-鿿]+/gi, "_")}`);
        await p.close();
      }
    }
  }
}

try {
  let n = 0;
  for (const lang of process.env.SHOT_LANG ? [process.env.SHOT_LANG as "zh" | "en"] : (["zh", "en"] as const)) {
    const port = Number(process.env.SHOT_PORT ?? 7991) + n++;
    demos.push(await startDemo({ DEMO_LANG: lang, DEMO_AUTOUPDATE: "0", DEMO_NEEDS: "1" }, port));
    await sleep(2500);
    await walk(port, lang);
  }
} finally {
  demos.forEach((d) => d.kill());
  await conn.send("Browser.close").catch(() => {});
}
