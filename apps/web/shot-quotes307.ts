// #307 (D-PENDING, HamsteRider-m): shots of 引用 / Quote in the web and phone client. Drives the real
// client (demo-quotes307.ts) in headless Chrome over CDP, at 1180 with a mouse and at 390 with
// touch, zh and en, light and dark, 2x. Wide: words selected in the plan (the pill), quoted with a
// note typed and Enter, then a selection across the plan's last line and the TTL result (two chips
// at once), a note on it, the composer, and the sent message with the partner's answer. Phone: the
// long-press menu's 选择文字 / Select text, words picked in its sheet (引用 first in the bar), the
// chip with its note in the composer, and the sent message. Into .shots/remarks307/ (DUCTER_SHOTS_DIR
// overrides), each PNG under 4096 px, with 2x crops of the pill, the chips and the sent bubble.
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-quotes307.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "remarks307");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, sid).then((r) => r?.result?.value);
const H = 844;

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "quotes307-data-"));
  const proc = spawn("bun", ["apps/web/demo-quotes307.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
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
    if (await evalIn(conn, '!!document.querySelector("main.scroll [data-reply]")', sid)) break;
    await sleep(120);
  }
  await sleep(600);
  return sid;
}

async function shoot(conn: CdpConn, sid: string, name: string) {
  await sleep(250);
  const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
  console.log("shot", name);
}
async function crop(conn: CdpConn, sid: string, sel: string, name: string, pad = 14) {
  const r = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);
  if (!r) return console.log("no crop", name);
  const x = Math.max(0, r.x - pad);
  const y = Math.max(0, r.y - pad);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x, y, width: Math.max(1, r.w + 2 * pad), height: Math.max(1, r.h + 2 * pad), scale: 2 } }, sid);
  writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
}

/** Selects the words `from` (in the first [data-reply] that has them) up to `to` (in a later one, or the same). */
const selectJs = (from: string, to: string) => `(()=>{
  const els=[...document.querySelectorAll("main.scroll [data-reply]")];
  const find=(w,after)=>{for(const el of els){if(after&&!(after.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)&&after!==el)continue;const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);for(let n=tw.nextNode();n;n=tw.nextNode()){const i=n.data.indexOf(w);if(i>=0)return{n,i,el};}}return null;};
  const a=find(${JSON.stringify(from)});const b=find(${JSON.stringify(to)},a&&a.el);if(!a||!b)return false;
  const r=document.createRange();r.setStart(a.n,a.i);r.setEnd(b.n,b.i+${JSON.stringify(to)}.length);
  const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new MouseEvent("mouseup",{bubbles:true}));return true;})()`;

async function typeText(conn: CdpConn, sid: string, text: string) {
  await conn.send("Input.insertText", { text }, sid);
  await sleep(150);
}
async function key(conn: CdpConn, sid: string, k: "Enter") {
  await conn.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code: k, windowsVirtualKeyCode: 13, text: "\r" }, sid);
  await conn.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k, windowsVirtualKeyCode: 13 }, sid);
  await sleep(200);
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "quotes307-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
  const conn = await connectCdp(chrome.wsUrl);
  const tag = (s: string) => `${s}-${w}-${lang}-${dark ? "dark" : "light"}`;
  const zh = lang === "zh";
  const t = {
    p1a: zh ? "第一周：把计费" : "Week 1: migrate",
    p1b: zh ? "迁到新网关" : "to the new gateway",
    p2a: zh ? "删掉 55 分钟" : "drop the 55-minute",
    p3b: zh ? "const TTL_MS = 1000;" : "const TTL_MS = 1000;",
    n1: zh ? "拆成两期，第一周只迁读接口" : "Split it in two: week 1 moves only the read endpoints",
    n2: zh ? "先留着，等指标稳定了再删" : "Keep it until the metrics are steady",
    n3: zh ? "改成 30 秒，跟线上一致" : "Make it 30 s, like production",
    say: zh ? "按这几处改一下" : "Change these, please",
  };
  try {
    const sid = await openClient(conn, demo.port, { w, dark, lang });
    await shoot(conn, sid, tag("0-before"));
    if (w > 500) {
      // 1. Words in the plan selected: the pill.
      await evalIn(conn, selectJs(t.p1a, t.p1b), sid);
      await sleep(300);
      await shoot(conn, sid, tag("1-pill"));
      await crop(conn, sid, ".quote-pill", tag("pill"), 40);
      // 2. Quote: the chip, its note open; a note typed, Enter saves it.
      await evalIn(conn, 'document.querySelector(".quote-pill")?.click()', sid);
      await sleep(300);
      await typeText(conn, sid, t.n1);
      await shoot(conn, sid, tag("2-note"));
      await key(conn, sid, "Enter");
      // 3. Across two messages: the plan's second line into the TTL result's code: two chips at once.
      await evalIn(conn, selectJs(t.p2a, t.p3b), sid);
      await sleep(300);
      await shoot(conn, sid, tag("3-across"));
      await evalIn(conn, 'document.querySelector(".quote-pill")?.click()', sid);
      await sleep(300);
      await typeText(conn, sid, t.n3);
      await key(conn, sid, "Enter");
      // The second chip's note, opened from its chip.
      await evalIn(conn, 'document.querySelectorAll(".quote-chips .point-open")[1]?.click()', sid);
      await sleep(250);
      await typeText(conn, sid, t.n2);
      await key(conn, sid, "Enter");
    } else {
      // Phone: long press the plan, 选择文字, pick words in the sheet, 引用 in its bar.
      const r = await evalIn(conn, `(()=>{const el=[...document.querySelectorAll("main.scroll [data-reply]")].find(e=>e.textContent.includes(${JSON.stringify(t.p1a)}));el.scrollIntoView({block:"center"});const b=el.getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+b.height/2};})()`, sid);
      await sleep(300);
      await conn.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: r.x, y: r.y }] }, sid);
      await sleep(700);
      await conn.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, sid);
      await sleep(400);
      await shoot(conn, sid, tag("1-menu"));
      await evalIn(conn, `[...document.querySelectorAll(".reply-menu [role=menuitem], .reply-menu button")].find(b=>b.textContent.includes(${JSON.stringify(zh ? "选择文字" : "Select text")}))?.click()`, sid);
      await sleep(400);
      await evalIn(conn, `(()=>{const el=document.querySelector(".select-words");const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);for(let n=tw.nextNode();n;n=tw.nextNode()){const i=n.data.indexOf(${JSON.stringify(t.p1a)});if(i>=0){const j=n.data.indexOf(${JSON.stringify(t.p1b)});const r=document.createRange();r.setStart(n,i);r.setEnd(n,j+${JSON.stringify(t.p1b)}.length);getSelection().removeAllRanges();getSelection().addRange(r);return true;}}return false;})()`, sid);
      await sleep(300);
      await shoot(conn, sid, tag("2-sheet"));
      await crop(conn, sid, ".select-card .btns", tag("sheet-bar"), 10);
      await evalIn(conn, 'document.querySelector(".select-quote")?.click()', sid);
      await sleep(400);
      await typeText(conn, sid, t.n1);
      await shoot(conn, sid, tag("3-note"));
      await key(conn, sid, "Enter");
      // A second quote from the TTL result, the same way.
      await evalIn(conn, `(()=>{const el=[...document.querySelectorAll("main.scroll [data-reply]")].find(e=>e.textContent.includes("TTL_MS"));el.scrollIntoView({block:"center"});return true;})()`, sid);
      await sleep(300);
      const r2 = await evalIn(conn, `(()=>{const el=[...document.querySelectorAll("main.scroll [data-reply]")].find(e=>e.textContent.includes("TTL_MS"));const b=el.getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+20};})()`, sid);
      await conn.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: r2.x, y: r2.y }] }, sid);
      await sleep(700);
      await conn.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, sid);
      await sleep(400);
      await evalIn(conn, `[...document.querySelectorAll(".reply-menu [role=menuitem], .reply-menu button")].find(b=>b.textContent.includes(${JSON.stringify(zh ? "选择文字" : "Select text")}))?.click()`, sid);
      await sleep(400);
      await evalIn(conn, `(()=>{const el=document.querySelector(".select-words");const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);for(let n=tw.nextNode();n;n=tw.nextNode()){const i=n.data.indexOf("const TTL_MS");if(i>=0){const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+20);getSelection().removeAllRanges();getSelection().addRange(r);return true;}}return false;})()`, sid);
      await sleep(300);
      await evalIn(conn, 'document.querySelector(".select-quote")?.click()', sid);
      await sleep(400);
      await typeText(conn, sid, t.n3);
      await key(conn, sid, "Enter");
    }
    // The composer with the chips and the words.
    await evalIn(conn, 'document.getElementById("composer")?.focus()', sid);
    await typeText(conn, sid, t.say);
    await evalIn(conn, 'document.activeElement?.blur()', sid);
    await sleep(200);
    await shoot(conn, sid, tag("4-chips"));
    await crop(conn, sid, ".quote-chips", tag("chips"), 12);
    // Sent: the bubble's chips, then the answer.
    await evalIn(conn, 'document.querySelector(".composer-wrap .send")?.click()', sid);
    await sleep(1600);
    await evalIn(conn, 'document.querySelector("main.scroll").scrollTop=1e6', sid);
    await sleep(300);
    await shoot(conn, sid, tag("5-sent"));
    await crop(conn, sid, ".user.has-quotes:last-of-type, .user.has-quotes", tag("sent"), 12);
    const sent = await evalIn(conn, '[...document.querySelectorAll(".user.has-quotes .ref-chip")].map(c=>c.textContent)', sid);
    console.log("sent chips", JSON.stringify(sent));
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
    rmSync(prof, { recursive: true, force: true });
  }
}

const only = process.env.ONLY?.split(",");
let port = 7841;
for (const w of [1180, 390])
  for (const lang of ["zh", "en"])
    for (const dark of [false, true]) {
      const name = `${w}-${lang}-${dark ? "dark" : "light"}`;
      if (only && !only.includes(name)) continue;
      await runOne(lang, dark, w, port++);
    }
process.exit(0);
