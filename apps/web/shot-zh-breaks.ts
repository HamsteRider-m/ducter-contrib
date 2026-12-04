// Chinese lines break between words (D-PENDING): the web and phone client in zh over fakes (never the
// network, never the person's home), at 390 and 1180, light and dark, 2x: Settings' Overview, Memory
// and Notifications (demo-settings-real.ts, DEMO_NEEDS=1), a conversation reply (demo-reply.ts) and On
// hand (demo-onhand.ts); 2x crops of the lines that broke inside a word before. Every page is also
// measured at 320, 390 and 1180: each word apps/web/test/fixtures/zh-words.json names, wherever it is
// on screen, is checked to sit on one line, and copying a reply is checked to give its words as written.
//   DUCTER_SHOTS_DIR=.shots/zh-breaks/after bun apps/web/shot-zh-breaks.ts
//   SHOT_ROOT=<a checkout of the commit before> DUCTER_SHOTS_DIR=.shots/zh-breaks/before bun apps/web/shot-zh-breaks.ts
// Writes <dir>/web/<width>-zh-<paper>-<page>[-<spot>].png and <dir>/web/measure.json. SHOT_ONLY narrows the pages.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const HERE = join(import.meta.dir, "..", "..");
const ROOT = process.env.SHOT_ROOT ?? HERE;
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(HERE, ".shots", "zh-breaks", "after"), "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const KEEP = [...new Set((JSON.parse(readFileSync(join(HERE, "apps/web/test/fixtures/zh-words.json"), "utf8")) as { lines: { keep: string[] }[] }).lines.flatMap((l) => l.keep))];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(file: string, env: Record<string, string>, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "zh-breaks-data-"));
  const proc = spawn("bun", [file], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: "zh", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error(`${file} didn't start`)), 60000);
    proc.stdout?.on("data", (d: Buffer) => void (String(d).includes("http://127.0.0.1") && (clearTimeout(tm), res())));
    proc.on("exit", (c) => rej(new Error(`${file} exited ${c}`)));
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break;
    } catch {}
    await sleep(150);
  }
  return { kill: () => proc.kill() };
}

// Every occurrence on screen of a word that must stay whole, and whether its characters share a line.
const MEASURE = `((keep)=>{const bad=[];let seen=0;const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){const t=n.data;if(!/[\\u4e00-\\u9fff]/.test(t))continue;const el=n.parentElement;if(!el||!el.getClientRects().length)continue;const clean=[];const at=[];for(let i=0;i<t.length;i++){if(!/[\\u200b\\u2060\\u2005]/.test(t[i])){clean.push(t[i]);at.push(i)}}const s=clean.join('');for(const k of keep){let i=s.indexOf(k);while(i>=0){const tops=[];for(let j=0;j<k.length;j++){const r=document.createRange();r.setStart(n,at[i+j]);r.setEnd(n,at[i+j]+1);const b=r.getClientRects()[0];if(b)tops.push(Math.round(b.top))}if(tops.length===k.length){seen++;if(Math.max(...tops)-Math.min(...tops)>4)bad.push(k+' in '+s.slice(Math.max(0,i-8),i+k.length+8))}i=s.indexOf(k,i+1)}}}return {seen,bad}})(${JSON.stringify(KEEP)})`;
// The innermost element holding a text, for crops.
const holding = (words: string[]) => `(()=>{const all=[...document.querySelectorAll('body *')].filter(e=>e.children.length<4&&${JSON.stringify(words)}.some(w=>e.textContent.replace(/[\\u200b\\u2060\\u2005]/g,'').includes(w))&&e.getClientRects().length);const e=all.at(-1);if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.max(0,r.x-12),y:Math.max(0,r.y-12+scrollY),width:Math.min(r.width+24,innerWidth),height:r.height+24}})()`;
// Copying a reply: the clipboard gets the words as written (no zero-width spaces, joiners or gaps).
const COPY = `(()=>{const p=[...document.querySelectorAll('.bubble p, .bubble, .msg p')].find(e=>/[\\u4e00-\\u9fff]{8}/.test(e.textContent));if(!p)return null;const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);const dt=new DataTransfer();document.dispatchEvent(new ClipboardEvent('copy',{clipboardData:dt,bubbles:true,cancelable:true}));const got=dt.getData('text/plain')||s.toString();return {hidden:/[\\u200b\\u2060\\u2005]/.test(got),sample:got.slice(0,40)}})()`;

type Page = { name: string; hash: string; ready: string; spots: Record<string, string[]> };
const PAGES: { file: string; env: Record<string, string>; pages: Page[] }[] = [
  {
    file: "apps/web/demo-settings-real.ts",
    env: { DEMO_AUTOUPDATE: "0", DEMO_NEEDS: "1" },
    pages: [
      { name: "overview", hash: "settings", ready: ".set-page section, .set-page .set-card", spots: {} },
      { name: "memory", hash: "settings=memory", ready: ".set-page section", spots: { memtalk: ["有别人说的话"] } },
      { name: "notify", hash: "settings=notify", ready: ".set-page section", spots: { lede: ["免打扰的时段里不吵你"], preview: ["先试改动小的那个"] } },
    ],
  },
  { file: "apps/web/demo-reply.ts", env: {}, pages: [{ name: "reply", hash: "", ready: ".bubble", spots: { reply: ["改成假时钟"] } }] },
  { file: "apps/web/demo-onhand.ts", env: {}, pages: [{ name: "onhand", hash: "onhand", ready: ".strip, .card, .row", spots: {} }] },
];
const WIDTHS = process.env.SHOT_W ? process.env.SHOT_W.split(",").map(Number) : [390, 1180];
const MEASURE_ONLY = [320];

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "zh-breaks-chrome-")), extra: ["--headless=new", "--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = (await connectCdp(chrome.wsUrl))!;
const measured: Record<string, unknown> = {};

async function visit(port: number, page: Page, w: number, paper: string, shoot: boolean) {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  let tall = w > 500 ? 900 : 844;
  const metrics = (height: number) => conn.send("Emulation.setDeviceMetricsOverride", { width: w, height, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: height }, sid);
  await metrics(tall);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
  for (let i = 0; i < 100 && (await evalIn(conn, "document.readyState", sid)) !== "complete"; i++) await sleep(100);
  await evalIn(conn, `localStorage.setItem("ducter.lang", "zh")`, sid);
  await conn.send("Page.navigate", { url: "about:blank" }, sid);
  await sleep(200);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app#${page.hash}` }, sid);
  let ok = false;
  for (let i = 0; i < 120 && !ok; i++) {
    ok = !!(await evalIn(conn, `!!document.querySelector(${JSON.stringify(page.ready)})`, sid).catch(() => false));
    if (!ok) await sleep(150);
  }
  if (!ok) console.log(`not ready: ${page.name} ${w} ${paper}`);
  await sleep(1800);
  const key = `${w}-${paper}-${page.name}`;
  measured[key] = await evalIn(conn, MEASURE, sid);
  console.log("measure", key, JSON.stringify(measured[key]));
  if (shoot) {
    const extra = Number(await evalIn(conn, `(()=>{let m=0;for(const e of document.querySelectorAll('*')){const s=getComputedStyle(e);if(!/(auto|scroll)/.test(s.overflowY))continue;const d=e.scrollHeight-e.clientHeight;if(d>m&&e.clientHeight>200)m=d;}return m})()`, sid)) || 0;
    if (extra > 0) {
      tall = Math.min(tall + extra + 8, 7000);
      await metrics(tall);
      await sleep(1400);
    }
    const shot = async (file: string, clip?: { x: number; y: number; width: number; height: number }) => {
      const r = await conn.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }, sid);
      writeFileSync(join(OUT, `${file}.png`), Buffer.from(r.data, "base64"));
      console.log("shot", join(OUT, `${file}.png`));
    };
    const name = `${w}-zh-${paper}-${page.name}`;
    await shot(name);
    for (const [spot, words] of Object.entries(page.spots)) {
      const r = await evalIn(conn, holding(words), sid);
      if (r) await shot(`${name}-${spot}@2x`, r);
      else console.log(`no ${spot} on ${name}`);
    }
  }
  // After the shots, so the selection it makes is never in one.
  if (page.name === "reply") (measured as Record<string, unknown>)[`${key}-copy`] = await evalIn(conn, COPY, sid);
  await conn.send("Target.closeTarget", { targetId: created.targetId });
}

const demos: { kill: () => void }[] = [];
try {
  let port = Number(process.env.SHOT_PORT ?? 7961);
  const only = process.env.SHOT_ONLY?.split(",");
  for (const d of PAGES.map((x) => ({ ...x, pages: x.pages.filter((p) => !only || only.includes(p.name)) })).filter((x) => x.pages.length)) {
    const p = port++;
    demos.push(await startDemo(d.file, d.env, p));
    await sleep(2500);
    for (const page of d.pages) {
      for (const paper of ["light", "dark"]) for (const w of WIDTHS) await visit(p, page, w, paper, true);
      for (const w of MEASURE_ONLY) await visit(p, page, w, "light", false);
    }
  }
} finally {
  demos.forEach((d) => d.kill());
  writeFileSync(join(OUT, process.env.SHOT_ONLY ? `measure-${process.env.SHOT_ONLY.replaceAll(",", "-")}.json` : "measure.json"), JSON.stringify(measured, null, 1));
  await conn.send("Browser.close").catch(() => {});
}
process.exit(0);
