// #329 (HamsteRider-m): shots of the left swipe to reply, on a partner's bubble and on one task card
// under the person's message. Drives the real client (demo-issue329.ts) in headless Chrome over CDP
// with touch at 390, zh and en, light and dark, 2x: each swipe as frames (just started, armed, the
// imprint in the composer after letting go), plus a right swipe on the card (D236's direction,
// kept). While each swipe is held it checks that the feed never scrolls sideways, the sibling card
// stays put and, after letting go, that no task page opened. Into .shots/issue329/ (DUCTER_SHOTS_DIR
// overrides), each PNG under 4096 px.
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-issue329.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue329");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }, sid).then((r) => r?.result?.value);
const W = 390;
const H = 844;
const problems: string[] = [];

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "issue329-data-"));
  const proc = spawn("bun", ["apps/web/demo-issue329.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("READY") && (clearTimeout(tm), res()));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => (proc.kill(), rmSync(dataDir, { recursive: true, force: true })), port };
}

async function openClient(conn: CdpConn, port: number, o: { dark: boolean; lang: string }): Promise<string> {
  const created = await conn.send("Target.createTarget", { url: "about:blank" });
  const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
  await conn.send("Page.enable", {}, sid);
  await conn.send("Runtime.enable", {}, sid);
  await conn.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true, screenWidth: W, screenHeight: H }, sid);
  await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: o.dark ? "dark" : "light" }] }, sid);
  await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sid);
  await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, sid);
  await sleep(1200);
  await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(o.lang)})`, sid);
  await conn.send("Page.reload", {}, sid);
  for (let i = 0; i < 100; i++) {
    if (await evalIn(conn, '!!document.querySelector("main.scroll .subject-card[data-reply]")', sid)) break;
    await sleep(120);
  }
  await sleep(600);
  await evalIn(conn, 'document.querySelector("main.scroll").scrollTop=1e6', sid);
  await sleep(300);
  return sid;
}

async function shoot(conn: CdpConn, sid: string, name: string) {
  await sleep(120);
  const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
  console.log("shot", name);
}
async function crop(conn: CdpConn, sid: string, sel: string, name: string, pad = 14) {
  const r = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);
  if (!r) return console.log("no crop", name);
  const x = Math.max(0, r.x - pad);
  const y = Math.max(0, r.y - pad);
  const width = Math.min(W - x, r.w + 2 * pad);
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x, y, width: Math.max(1, width), height: Math.max(1, r.h + 2 * pad), scale: 2 } }, sid);
  writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
}

const touch = (conn: CdpConn, sid: string, type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
  conn.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }, sid);

/** What a held swipe leaves on the page: the feed's sideways scroll and each card's transform. */
const heldState = `(()=>{const s=document.querySelector("main.scroll");return{left:s.scrollLeft,wide:s.scrollWidth-s.clientWidth,cards:[...document.querySelectorAll(".subject-card")].map(c=>c.style.transform||""),mark:document.querySelector(".swipe-mark")?.className??""};})()`;

/** A swipe on what `sel` finds (the n-th), held at each of `stops` (dx), shot at each, then let go. */
async function swipe(conn: CdpConn, sid: string, sel: string, n: number, stops: { dx: number; name: string }[], tagged: (s: string) => string) {
  const r = await evalIn(conn, `(()=>{const all=document.querySelectorAll(${JSON.stringify(sel)});const el=all[${n}<0?all.length+${n}:${n}];if(!el)return null;const b=el.getBoundingClientRect();return{x:Math.min(${W - 60},Math.max(60,b.left+b.width/2)),y:b.top+Math.min(b.height/2,24)};})()`, sid);
  if (!r) throw new Error(`nothing at ${sel}[${n}]`);
  await touch(conn, sid, "touchStart", r.x, r.y);
  let at = 0;
  for (const stop of stops) {
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      await touch(conn, sid, "touchMove", r.x + at + ((stop.dx - at) * i) / steps, r.y);
      await sleep(16);
    }
    at = stop.dx;
    await sleep(160);
    const st = await evalIn(conn, heldState, sid);
    console.log(tagged(stop.name), JSON.stringify(st));
    if (st.left !== 0) problems.push(`${tagged(stop.name)}: the feed scrolled sideways (${st.left})`);
    await shoot(conn, sid, tagged(stop.name));
    if (stop.name.includes("armed")) await crop(conn, sid, ".swipe-mark", tagged(stop.name) + "-mark", 70);
    if (sel.includes("subject-card")) {
      const moved = (st.cards as string[]).filter((c) => c && c !== "none").length;
      if (moved !== 1) problems.push(`${tagged(stop.name)}: ${moved} cards moved, want 1 (${JSON.stringify(st.cards)})`);
    }
  }
  await touch(conn, sid, "touchEnd");
  await sleep(600);
}

async function runOne(lang: string, dark: boolean, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "issue329-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME!, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
  const conn = await connectCdp(chrome.wsUrl);
  const tag = (s: string) => `${s}-390-${lang}-${dark ? "dark" : "light"}`;
  try {
    const sid = await openClient(conn, demo.port, { dark, lang });
    await shoot(conn, sid, tag("0-feed"));
    const route = () => evalIn(conn, "location.hash", sid);
    const before = await route();
    // 1. The partner's last bubble, swiped left: just started, armed, let go (the imprint in the composer).
    await swipe(conn, sid, "main.scroll > .partner[data-reply]", -1, [
      { dx: -36, name: "1-bubble-start" },
      { dx: -96, name: "2-bubble-armed" },
    ], tag);
    await shoot(conn, sid, tag("3-bubble-imprint"));
    await crop(conn, sid, ".replying", tag("3-bubble-imprint-composer"), 10);
    const r1 = await evalIn(conn, '!!document.querySelector(".replying")', sid);
    if (!r1) problems.push(`${tag("bubble")}: letting go armed didn't reply`);
    await evalIn(conn, 'document.querySelector(".replying .x")?.click()', sid);
    await sleep(300);
    // 2. The second task card, swiped left: it moves alone; letting go replies to it, never opens it.
    await swipe(conn, sid, ".subject-card", 1, [
      { dx: -36, name: "4-card-start" },
      { dx: -96, name: "5-card-armed" },
    ], tag);
    await shoot(conn, sid, tag("6-card-imprint"));
    await crop(conn, sid, ".replying", tag("6-card-imprint-composer"), 10);
    const r2 = await evalIn(conn, '(document.querySelector(".replying .imprint")?.textContent ?? "")', sid);
    console.log("card imprint", JSON.stringify(r2));
    if (!r2) problems.push(`${tag("card")}: letting go armed didn't reply to the card`);
    if ((await route()) !== before) problems.push(`${tag("card")}: the swipe opened the task (${await route()})`);
    await evalIn(conn, 'document.querySelector(".replying .x")?.click()', sid);
    await sleep(300);
    // 3. D236's right swipe, kept: on the first card, armed.
    await swipe(conn, sid, ".subject-card", 0, [{ dx: 96, name: "7-card-right-armed" }], tag);
    await evalIn(conn, 'document.querySelector(".replying .x")?.click()', sid);
    await sleep(300);
    // 4. A plain tap on a card still opens its task.
    const c = await evalIn(conn, `(()=>{const b=document.querySelectorAll(".subject-card")[1].getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+20};})()`, sid);
    await touch(conn, sid, "touchStart", c.x, c.y);
    await sleep(60);
    await touch(conn, sid, "touchEnd");
    await sleep(700);
    const after = await route();
    console.log("tap route", JSON.stringify(after));
    if (after === before) problems.push(`${tag("tap")}: a tap on the card didn't open its task`);
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
    rmSync(prof, { recursive: true, force: true });
  }
}

const only = process.env.ONLY?.split(",");
let port = Number(process.env.PORT_BASE ?? 7861);
for (const lang of ["zh", "en"])
  for (const dark of [false, true]) {
    const name = `${lang}-${dark ? "dark" : "light"}`;
    if (only && !only.includes(name)) continue;
    await runOne(lang, dark, port++);
  }
console.log(problems.length ? `PROBLEMS:\n${problems.join("\n")}` : "OK: no problems");
process.exit(problems.length ? 1 : 0);
