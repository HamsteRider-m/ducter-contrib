// Settings Batch B (D759): 伙伴 / Partner in three tiers. Shots of the real client over
// demo cores (fakes, never the network): a fresh home with no agent (demo-first, nobrain — no AI
// agent signed in, so 更多 is hidden) and the author's heavy home (demo-settings-real with
// partners, several agents, usage), at 390 and 1180, zh and en, light and dark, with the cards
// closed and 更多 open (做事的规则 and 要不要先问 both in place; the trust lists in `-more-trust`).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-settings-partner.ts
// Writes .shots/settings-partner/web/<lang>/<paper>/<width>-<screen>[-more[-trust]].png
// (DUCTER_SHOTS_DIR overrides).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-partner", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: NonNullable<Awaited<ReturnType<typeof connectCdp>>>, expr: string, sid?: string) =>
  conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
type Cdp = NonNullable<Awaited<ReturnType<typeof connectCdp>>>;

/** A demo core: the heavy home (demo-settings-real, the author's shape) or the fresh one (nobrain). */
async function startDemo(script: string, port: number, extra: Record<string, string>): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), `settings-partner-${script.replace(/\W/g, "")}-`));
  const proc = spawn("bun", [`apps/web/${script}`], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_AUTOUPDATE: "0", ...extra },
    // stdout piped for the ready line, stderr to the terminal so a failure shows its words.
    stdio: ["ignore", "pipe", "inherit"],
  });
  proc.stdout?.resume();
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 90000);
    proc.stdout?.on("data", (d: Buffer) => void ((String(d).includes("http://127.0.0.1") || String(d).includes("ws://127.0.0.1")) && (clearTimeout(tm), res())));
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

async function shoot(conn: Cdp, sid: string, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
  mkdirSync(join(OUT, file.split("/").slice(0, -1).join("/")), { recursive: true });
  writeFileSync(join(OUT, file), Buffer.from(shot.data, "base64"));
  console.log("shot", join(OUT, file));
}

/** Open one of 更多's rows by its words, if it is there. */
const openRow = (conn: Cdp, sid: string, title: string) =>
  evalIn(
    conn,
    `(()=>{const xs=[...document.querySelectorAll('.g-open b,[role="button"]')];const e=xs.find(x=>(x.textContent||'').trim().includes(${JSON.stringify(title)}));if(!e)return false;e.click();return true;})()`,
    sid,
  );

const chrome = await launchChrome({
  chrome: CHROME,
  profileDir: mkdtempSync(join(tmpdir(), "settings-partner-chrome-")),
  extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"],
});
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("no CDP");
const demos: { kill: () => void }[] = [];
try {
  let n = 0;
  for (const lang of ["zh", "en"] as const) {
    const heavyPort = 7981 + n++;
    const freshPort = 7991 + n++;
    demos.push(await startDemo("demo-settings-real.ts", heavyPort, { DEMO_LANG: lang, DEMO_PARTNERS: "1", DEMO_NEEDS: "1", DEMO_USAGE: "1" }));
    demos.push(await startDemo("demo-first.ts", freshPort, { DEMO_LANG: lang, DEMO_STAGE: "nobrain" }));
    for (const dark of [false, true]) {
      const paper = dark ? "dark" : "light";
      for (const w of [390, 1180]) {
        for (const [home, port, screen] of [
          ["fresh", freshPort, "fresh"],
          ["heavy", heavyPort, "heavy"],
        ] as const) {
          const h = w <= 500 ? 844 : 820;
          const created = await conn.send("Target.createTarget", { url: "about:blank" });
          const targetId = created.targetId as string;
          const s = (await conn.send("Target.attachToTarget", { targetId, flatten: true })).sessionId as string;
          await conn.send("Page.enable", {}, s);
          await conn.send("Runtime.enable", {}, s);
          await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 500, screenWidth: w, screenHeight: h }, s);
          await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: paper }] }, s);
          if (w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, s);
          else await conn.send("Emulation.setTouchEmulationEnabled", { enabled: false }, s);
          await conn.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` }, s);
          for (let i = 0; i < 120; i++) {
            if ((await evalIn(conn, "document.readyState", s)) === "complete") break;
            await sleep(100);
          }
          await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, s);
          await conn.send("Page.reload", {}, s);
          for (let i = 0; i < 120; i++) {
            if ((await evalIn(conn, "document.readyState", s)) === "complete") break;
            await sleep(100);
          }
          await sleep(1500);
          // Straight to 伙伴: the page's own way in, whichever place the bar is at.
          await evalIn(conn, `window.ducterCommand && ducterCommand("partner")`, s);
          await sleep(1400);
          await evalIn(conn, `document.querySelector('.set-page .settings-rail')?.scrollTo(0,0);document.querySelector('.set-page .scroll')?.scrollTo(0,0);window.scrollTo(0,0)`, s);
          await sleep(400);
          await shoot(conn, s, `${lang}/${paper}/${w}-${screen}.png`);
          // The heavy home: 更多 open — the OpenRow pattern in place (rules, records, trust).
          const more = lang === "zh" ? "更多" : "More";
          const rules = lang === "zh" ? "做事的规则" : "Task rules";
          const records = lang === "zh" ? "你的 AI agent 留下的记录" : "What your AI agents keep";
          const trust = lang === "zh" ? "要不要先问" : "On my own, or ask you first";
          if (await openRow(conn, s, more)) await sleep(300);
          if (await openRow(conn, s, rules)) await sleep(300);
          else if (await openRow(conn, s, records)) await sleep(300);
          if (await openRow(conn, s, trust)) await sleep(500);
          await evalIn(conn, `document.querySelector('.more-tier')?.scrollIntoView({block:'start'})`, s);
          await sleep(400);
          await shoot(conn, s, `${lang}/${paper}/${w}-${screen}-more.png`);
          // Both opened rows in one matrix: the rules above, then 要不要先问's note and two lists,
          // scrolled to its first heading (Batch B's one left edge).
          await evalIn(conn, `(()=>{const e=[...document.querySelectorAll('.more-tier .trust b')][0];if(e)e.scrollIntoView({block:'start'});return !!e})()`, s);
          await sleep(400);
          await shoot(conn, s, `${lang}/${paper}/${w}-${screen}-more-trust.png`);
          await conn.send("Target.closeTarget", { targetId });
        }
      }
    }
  }
} finally {
  for (const d of demos) d.kill();
  chrome.proc.kill();
}
