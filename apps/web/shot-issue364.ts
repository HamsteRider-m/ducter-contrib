// #364 (HamsteRider-m): shots of a task's question inside a living message as a reply and quote
// target. Drives the real client (demo-issue364.ts) in headless Chrome over CDP, at 1000 with a
// mouse and at 390 with touch, zh and en, light and dark, 2x. Wide: the pointer on the question (the
// hover pebbles beside it), then words of it selected (the Quote pill). Phone: a swipe held half
// way (the reply mark easing in), then a long press (Reply / Copy / Select text). Each run also
// prints the question's data-reply and data-seq. Into .shots/issue364/ (DUCTER_SHOTS_DIR overrides).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-issue364.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue364");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, sid).then((r) => r?.result?.value);
const H = 844;
const ASK = ".living > .partner.askq";

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "issue364-data-"));
  const proc = spawn("bun", ["apps/web/demo-issue364.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("READY") && (clearTimeout(tm), res()));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => (proc.kill(), rmSync(dataDir, { recursive: true, force: true })), port };
}

async function openClient(conn: CdpConn, port: number, o: { w: number; dark: boolean; lang: string }): Promise<string> {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  const touch = o.w <= 500;
  await conn.send("Emulation.setDeviceMetricsOverride", { width: o.w, height: H, deviceScaleFactor: 2, mobile: touch, screenWidth: o.w, screenHeight: H }, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: o.dark ? "dark" : "light" }] }, sid);
  if (touch) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sid);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
  await sleep(1200);
  await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(o.lang)})`, sid);
  await conn.send("Page.reload", {}, sid);
  for (let i = 0; i < 100; i++) {
    if (await evalIn(conn, `!!document.querySelector(${JSON.stringify(ASK)})`, sid)) break;
    await sleep(120);
  }
  await sleep(800);
  return sid;
}

async function shoot(conn: CdpConn, sid: string, name: string) {
  await sleep(300);
  const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
  console.log("shot", name);
}
async function crop(conn: CdpConn, sid: string, sel: string, name: string, pad = 14, padRight = pad) {
  const r = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);
  if (!r) return console.log("no crop", name);
  const x = Math.max(0, r.x - pad);
  const y = Math.max(0, r.y - pad);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x, y, width: Math.max(1, r.w + pad + padRight), height: Math.max(1, r.h + 2 * pad), scale: 2 } }, sid);
  writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
}
const centerOf = (conn: CdpConn, sid: string, sel: string) =>
  evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:"center"});const b=e.getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+b.height/2,l:b.left,r:b.right};})()`, sid) as Promise<{ x: number; y: number; l: number; r: number }>;

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "issue364-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME!, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
  const conn = await connectCdp(chrome.wsUrl);
  const tag = (s: string) => `${s}-${w}-${lang}-${dark ? "dark" : "light"}`;
  const zh = lang === "zh";
  try {
    const sid = await openClient(conn, demo.port, { w, dark, lang });
    const attrs = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(ASK)});return e?{reply:e.dataset.reply,seq:e.dataset.seq,pebbles:e.querySelectorAll(".bubble > .hover-reply").length}:null})()`, sid);
    console.log(tag("attrs"), JSON.stringify(attrs));
    const bubble = `${ASK} > .bubble`;
    if (w > 500) {
      const c = await centerOf(conn, sid, bubble);
      await sleep(300);
      await conn.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: c.x, y: c.y }, sid);
      await sleep(500);
      await shoot(conn, sid, tag("1-hover"));
      await crop(conn, sid, bubble, tag("hover"), 16, 96);
      // Words of the question selected: the Quote pill.
      const from = zh ? "要我把它发成" : "Shall I publish";
      const to = zh ? "v0.1.144 吗" : "release v0.1.144";
      const ok = await evalIn(conn, `(()=>{const el=document.querySelector(${JSON.stringify(bubble)});const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let a=null,b=null;for(let n=tw.nextNode();n;n=tw.nextNode()){const i=n.data.indexOf(${JSON.stringify(from)});if(i>=0&&!a)a={n,i};const j=n.data.lastIndexOf(${JSON.stringify(to)});if(j>=0)b={n,j:j+${JSON.stringify(to)}.length};}if(!a||!b)return false;const r=document.createRange();r.setStart(a.n,a.i);r.setEnd(b.n,b.j);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new MouseEvent("mouseup",{bubbles:true}));return true;})()`, sid);
      await sleep(400);
      console.log(tag("selected"), ok, await evalIn(conn, '!!document.querySelector(".quote-pill")', sid));
      await shoot(conn, sid, tag("2-quote-pill"));
      await crop(conn, sid, ".quote-pill", tag("pill"), 40);
      // Quote it: the chip in the composer names the question.
      await evalIn(conn, 'document.querySelector(".quote-pill")?.click()', sid);
      await sleep(400);
      await evalIn(conn, 'document.activeElement?.blur()', sid);
      await shoot(conn, sid, tag("3-quoted"));
    } else {
      const c = await centerOf(conn, sid, bubble);
      await sleep(300);
      // A swipe held half way: the row follows the finger, the reply mark eases in on the side it leaves.
      await conn.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: c.x, y: c.y }] }, sid);
      for (let i = 1; i <= 6; i++) {
        await conn.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: c.x - i * 12, y: c.y }] }, sid);
        await sleep(30);
      }
      await shoot(conn, sid, tag("1-swipe"));
      await conn.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, sid);
      await sleep(500);
      const replying = await evalIn(conn, '!!document.querySelector(".replying")', sid);
      console.log(tag("swipe-replies"), replying);
      await shoot(conn, sid, tag("2-replying"));
      await evalIn(conn, 'document.querySelector(".replying .x")?.click()', sid);
      await sleep(300);
      // A long press: Reply, Copy, Select text.
      const c2 = await centerOf(conn, sid, bubble);
      await sleep(200);
      await conn.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: c2.x, y: c2.y }] }, sid);
      await sleep(700);
      await conn.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, sid);
      await sleep(400);
      console.log(tag("menu"), JSON.stringify(await evalIn(conn, '[...document.querySelectorAll(".reply-menu [role=menuitem], .reply-menu button")].map(b=>b.textContent)', sid)));
      await shoot(conn, sid, tag("3-menu"));
    }
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
    rmSync(prof, { recursive: true, force: true });
  }
}

const only = process.env.ONLY?.split(",");
let port = 18364;
for (const w of [1000, 390])
  for (const lang of ["zh", "en"])
    for (const dark of [false, true]) {
      if (only && !only.includes(`${w}-${lang}-${dark ? "dark" : "light"}`)) continue;
      await runOne(lang, dark, w, port++);
    }
process.exit(0);
