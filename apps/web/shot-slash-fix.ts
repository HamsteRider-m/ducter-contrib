// D-PENDING: shots of / in an opened Claude Code task whose catalog read is slow (demo-slash-fix.ts):
// the list at once with what is known and the quiet foot line, then filled in, the selection kept
// on its row. Headless Chrome over CDP, light and dark, zh and en, at 1000 and 390, into
// .shots/slash-fix/ (DUCTER_SHOTS_DIR overrides), with 2x crops of the list.
//   bun apps/web/shot-slash-fix.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "slash-fix");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "slashfix-data-"));
  const proc = spawn("bun", ["apps/web/demo-slash-fix.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_SLOW_MS: "7000" }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 60000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("demo-slash-fix on") && (clearTimeout(tm), res()));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => proc.kill() };
}

async function until(conn: CdpConn, sid: string, expr: string, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await evalIn(conn, expr, sid).catch(() => false)) return;
    await sleep(100);
  }
  throw new Error(`timed out: ${expr}`);
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "slashfix-cdp-"));
  const chrome = await launchChrome({ chrome: CHROME!, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] });
  const conn = await connectCdp(chrome.wsUrl);
  const H = w > 500 ? 900 : 844;
  const tag = (s: string) => `${s}-${w}-${lang}-${dark ? "dark" : "light"}`;
  try {
    const created = await conn.send("Target.createTarget", { url: "about:blank" });
    const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
    await conn.send("Page.enable", {}, sid);
    await conn.send("Runtime.enable", {}, sid);
    await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: H, deviceScaleFactor: 2, mobile: w <= 500, screenWidth: w, screenHeight: H }, sid);
    await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] }, sid);
    const origin = `http://127.0.0.1:${port}`;
    await conn.send("Page.navigate", { url: origin + "/app" }, sid);
    await until(conn, sid, 'document.readyState==="complete"');
    await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
    await evalIn(conn, 'location.hash="#task=t_cc"', sid);
    await conn.send("Page.reload", {}, sid);
    await until(conn, sid, 'document.readyState==="complete"');
    await until(conn, sid, '!!document.querySelector(".composer textarea")', 30000);
    await sleep(800);
    const shoot = async (name: string) => {
      const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      writeFileSync(join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
      console.log("shot", name);
    };
    const crop = async (sel: string, name: string, pad = 16) => {
      const r = await evalIn(conn, `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};})()`, sid);
      if (!r) return;
      const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: r.h + pad * 2, scale: 1 } }, sid);
      writeFileSync(join(OUT, "crops", `${name}.png`), Buffer.from(shot.data, "base64"));
    };
    const tas = '[...document.querySelectorAll(".composer textarea")].filter((t)=>t.offsetParent).pop()';
    await evalIn(conn, `${tas}.focus()`, sid);
    await conn.send("Input.insertText", { text: "/" }, sid);
    const t0 = Date.now();
    await until(conn, sid, '!!document.querySelector(".mention-pop [role=option]")', 5000);
    const ms = Date.now() - t0;
    // Walk to /effort before the list fills in: the selection stays on it after.
    for (let i = 0; i < 5; i++) {
      await conn.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 }, sid);
      await conn.send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 }, sid);
    }
    await sleep(250);
    const before = await evalIn(conn, 'document.querySelector(".mention-pop .mp-row.on .mp-name")?.textContent', sid);
    await shoot(tag("at-once"));
    await crop(".mention-pop", tag("at-once"));
    await until(conn, sid, '!document.querySelector(".mention-pop .mp-more")', 20000);
    await sleep(300);
    const after = await evalIn(conn, 'document.querySelector(".mention-pop .mp-row.on .mp-name")?.textContent', sid);
    await shoot(tag("filled"));
    await crop(".mention-pop", tag("filled"));
    console.log(JSON.stringify({ tag: tag(""), firstRowsMs: ms, selBefore: before, selAfter: after }));
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
  }
}

let port = 7981;
const widths = (process.env.SHOT_WIDTHS ?? "1000,390").split(",").map(Number);
for (const lang of (process.env.SHOT_LANGS ?? "zh,en").split(","))
  for (const dark of (process.env.SHOT_DARK ?? "0,1").split(",").map((d) => d === "1"))
    for (const w of widths) await runOne(lang, dark, w, port++).catch((e) => console.error("FAILED", lang, dark, w, (e as Error).message));
process.exit(0);
