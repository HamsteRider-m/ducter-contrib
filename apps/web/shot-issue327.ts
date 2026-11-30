// Issue #327 (HamsteRider-m): the phone's conversation feed never pans sideways. Drives the real
// client on demo-issue327.ts in headless Chrome over CDP at 320, 360, 390 and 445, light and dark,
// zh and en: measures the feed (scrollWidth against clientWidth, and every row's box against it),
// then tries to pan it (scrollLeft = 80) and measures again, and shoots each at 2x into
// .shots/issue327/ (DUCTER_SHOTS_DIR overrides). SHOT_TAG names the set (before / after).
//   SHOT_TAG=after bun apps/web/shot-issue327.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "issue327");
mkdirSync(OUT, { recursive: true });
const TAG = process.env.SHOT_TAG ?? "after";
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const WIDTHS = [320, 360, 390, 445];
const SHOOT = new Set([360, 445]);
const H = 844;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

const MEASURE = `(() => {
  const sc = document.querySelector("main.scroll");
  if (!sc) return null;
  const box = sc.getBoundingClientRect();
  const out = [];
  for (const el of sc.querySelectorAll("*")) {
    if (el.closest("pre, .md-table, .rich-table")) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1)) out.push(el.tagName.toLowerCase() + "." + String(el.className).split(" ").join(".") + " " + Math.round(r.left) + ".." + Math.round(r.right));
  }
  return { sw: sc.scrollWidth, cw: sc.clientWidth, ox: getComputedStyle(sc).overflowX, left: sc.scrollLeft, out: out.slice(0, 12) };
})()`;

async function startDemo(lang: string, port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "issue327-data-"));
  const proc = spawn("bun", ["apps/web/demo-issue327.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 30000);
    proc.stdout?.on("data", (d: Buffer) => /up at/.test(String(d)) && (clearTimeout(tm), res()));
    proc.on("exit", (c) => rej(new Error(`demo core exited ${c}`)));
  });
  return { kill: () => proc.kill(), port };
}

async function runLang(conn: CdpConn, lang: string) {
  const demo = await startDemo(lang, 7327 + (lang === "zh" ? 0 : 1));
  try {
    for (const dark of [false, true]) {
      const created = await conn.send("Target.createTarget", { url: "about:blank" });
      const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
      await conn.send("Page.enable", {}, sid);
      await conn.send("Runtime.enable", {}, sid);
      await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
      await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
      for (const w of WIDTHS) {
        await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: H, deviceScaleFactor: 2, mobile: true, screenWidth: w, screenHeight: H }, sid);
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` }, sid);
        for (let i = 0; i < 100; i++) {
          if (await evalIn(conn, `!!document.querySelector(".subject-card") && !!document.querySelector(".rich-chip")`, sid).catch(() => false)) break;
          await sleep(100);
        }
        await sleep(500);
        // The page's own language choice (headless Chrome speaks en).
        if ((await evalIn(conn, `localStorage.getItem("ducter.lang")`, sid)) !== lang) {
          await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
          await conn.send("Page.reload", {}, sid);
          await sleep(1500);
        }
        // The question card sits under the reply; show the middle of the feed, where every case is.
        await evalIn(conn, `(() => { const sc = document.querySelector("main.scroll"); const c = document.querySelector(".rich-chip"); if (sc && c) sc.scrollTop += c.getBoundingClientRect().top - 260; })()`, sid);
        await sleep(300);
        const at = await evalIn(conn, MEASURE, sid);
        // What the issue saw: a pan latched sideways. With the fix there is nowhere to go.
        await evalIn(conn, `document.querySelector("main.scroll").scrollLeft = 80`, sid);
        await sleep(150);
        const panned = await evalIn(conn, MEASURE, sid);
        console.log(JSON.stringify({ tag: TAG, lang, dark, w, at, panned }));
        if (SHOOT.has(w)) {
          const shoot = async (part: string) => {
            const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
            const file = join(OUT, `${TAG}-${part}-${lang}-${dark ? "dark" : "light"}-${w}.png`);
            writeFileSync(file, Buffer.from(shot.data, "base64"));
            console.log("shot", file);
          };
          await shoot("chips");
          // Then the agent's question with its long Go, at the end of the feed.
          await evalIn(conn, `(() => { const sc = document.querySelector("main.scroll"); const c = document.querySelector(".askq"); if (sc && c) sc.scrollTop += c.getBoundingClientRect().top - 200; })()`, sid);
          await sleep(300);
          await shoot("ask");
        }
      }
      await conn.send("Target.closeTarget", { targetId: created.targetId });
    }
  } finally {
    demo.kill();
  }
}

const prof = mkdtempSync(join(tmpdir(), "issue327-cdp-"));
const chrome = await launchChrome({ chrome: CHROME, profileDir: prof, extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu"] } as never);
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("cdp");
try {
  for (const lang of ["zh", "en"]) await runLang(conn, lang);
} finally {
  conn.close();
  chrome.proc.kill();
}
process.exit(0);
