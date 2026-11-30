// #295 phase 3 (HamsteRider-m): shots of the hand-over's note with / and @ — the note at rest, the
// / list of the chosen Who's skills (references only), and the picked skill marked in the note.
// Drives the real client against demo-handover.ts in headless Chrome over CDP, light and dark, zh
// and en, at 1180 and 390; each PNG under 4096 px, into .shots/issue295/ (DUCTER_SHOTS_DIR
// overrides), with 2x crops of the note.
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-issue295.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue295");
mkdirSync(join(OUT, "crops"), { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "issue295-data-"));
  const proc = spawn("bun", ["apps/web/demo-handover.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 60000);
    proc.stdout?.on("data", (d: Buffer) => String(d).includes("handover up at") && (clearTimeout(tm), res()));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => proc.kill(), port };
}

async function until(conn: CdpConn, sid: string, expr: string, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await evalIn(conn, expr, sid).catch(() => false)) return;
    await sleep(120);
  }
  throw new Error(`timed out: ${expr}`);
}

async function runOne(lang: string, dark: boolean, w: number, port: number) {
  const demo = await startDemo(lang, port);
  const prof = mkdtempSync(join(tmpdir(), "issue295-cdp-"));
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
    await conn.send("Page.reload", {}, sid);
    await until(conn, sid, 'document.readyState==="complete"');
    // A phone shows Tasks as its own page.
    if (w <= 500) await evalIn(conn, 'location.hash="#onhand"', sid);
    // 挑几个交给我 / Pick a few for me: the hand-over sheet on the to-dos Ducter can take.
    const pick = lang === "zh" ? "挑几个交给我" : "Pick a few for me";
    const pickBtn = `[...document.querySelectorAll("button")].find((b)=>b.textContent.trim()===${JSON.stringify(pick)})`;
    await until(conn, sid, `!!${pickBtn}`, 30000).catch(async (e) => {
      const shot = await conn.send("Page.captureScreenshot", { format: "png" }, sid);
      writeFileSync(join(OUT, `debug-${lang}.png`), Buffer.from(shot.data, "base64"));
      throw e;
    });
    await evalIn(conn, `${pickBtn}.click()`, sid);
    await until(conn, sid, '!!document.querySelector(".ho-sheet")');
    if (w <= 500) {
      // A phone's sheet is two screens: what, then the note and how.
      await sleep(800);
      await evalIn(conn, 'document.querySelector(".ho-foot .btn.primary")?.click()', sid);
    }
    await until(conn, sid, '!!document.querySelector("#ho-note")', 30000);
    await until(conn, sid, '!document.querySelector(".ho-skel")', 30000);
    await sleep(600);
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
    await evalIn(conn, 'document.querySelector("#ho-note").focus()', sid);
    await sleep(200);
    await shoot(tag("note-rest"));
    await crop(".composer.ho-note", tag("note-rest"));
    const lead = lang === "zh" ? "每个都先用 " : "Run each through ";
    await conn.send("Input.insertText", { text: lead }, sid);
    await sleep(150);
    await conn.send("Input.insertText", { text: "/" }, sid);
    await until(conn, sid, '!!document.querySelector(".mention-pop [role=option]")', 15000);
    await sleep(500);
    await shoot(tag("note-slash"));
    await crop(".composer.ho-note", tag("note-slash"), 24);
    // Pick the first skill (Enter), then finish the sentence.
    await conn.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }, sid);
    await conn.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }, sid);
    await sleep(300);
    await conn.send("Input.insertText", { text: lang === "zh" ? "审一遍再开 PR；先别动数据库迁移。" : "before the PR opens; leave the database migrations alone." }, sid);
    await sleep(400);
    await shoot(tag("note-picked"));
    await crop(".composer.ho-note", tag("note-picked"));
  } finally {
    conn.close();
    chrome.proc.kill();
    demo.kill();
  }
}

let port = 7961;
const widths = (process.env.SHOT_WIDTHS ?? "1180,390").split(",").map(Number);
for (const lang of (process.env.SHOT_LANGS ?? "zh,en").split(","))
  for (const dark of (process.env.SHOT_DARK ?? "0,1").split(",").map((d) => d === "1"))
    for (const w of widths) {
      await runOne(lang, dark, w, port++).catch((e) => console.error("FAILED", lang, dark, w, (e as Error).message));
    }
process.exit(0);
