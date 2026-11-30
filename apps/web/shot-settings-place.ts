// Settings Batch A (D-PENDING): the place. Shots of the real client over demo cores (fakes, never
// the network): the Overview (what needs you, then the panes) at 390, 1180 and 1400, and Partner
// with the week's usage under 想事情用, zh and en, light and dark. Below 1000 the sheet; from 1000
// the whole-window page with the Mac's rail (no dimmed app behind).
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-settings-place.ts
// Writes .shots/settings-place/web/<lang>/<paper>/<width>-<screen>.png (DUCTER_SHOTS_DIR overrides).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-place", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: NonNullable<Awaited<ReturnType<typeof connectCdp>>>, expr: string, sid?: string) =>
  conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);
type Cdp = NonNullable<Awaited<ReturnType<typeof connectCdp>>>;

async function startDemo(lang: string, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-place-data-"));
  const proc = spawn("bun", ["apps/web/demo-settings-real.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_PARTNERS: "1", DEMO_NEEDS: "1", DEMO_USAGE: "1", DEMO_AUTOUPDATE: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((res, rej) => {
    const tm = setTimeout(() => rej(new Error("demo core didn't start")), 90000);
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

/** One click by the words a person sees (a button's text or its spoken name). */
async function clickText(conn: Cdp, sid: string, text: string): Promise<boolean> {
  return !!evalIn(
    conn,
    `(()=>{const xs=[...document.querySelectorAll('button,a,[role="button"],[role="tab"]')];const e=xs.find(x=>(x.textContent||'').trim()===${JSON.stringify(text)}||x.getAttribute('aria-label')===${JSON.stringify(text)});if(!e)return false;e.click();return true;})()`,
    sid,
  );
}

async function shoot(conn: Cdp, sid: string, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sid);
  mkdirSync(join(OUT, file.split("/").slice(0, -1).join("/")), { recursive: true });
  writeFileSync(join(OUT, file), Buffer.from(shot.data, "base64"));
  console.log("shot", join(OUT, file));
}

const chrome = await launchChrome({
  chrome: CHROME,
  profileDir: mkdtempSync(join(tmpdir(), "settings-place-chrome-")),
  // No --hide-scrollbars: the pane's token-styled scrollbar is part of what is shown.
  extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"],
});
const conn = await connectCdp(chrome.wsUrl);
if (!conn) throw new Error("no CDP");
const demos: { kill: () => void }[] = [];
try {
  let n = 0;
  for (const lang of ["zh", "en"] as const) {
    const corePort = 7971 + n++;
    demos.push(await startDemo(lang, corePort));
    for (const dark of [false, true]) {
      const paper = dark ? "dark" : "light";
      for (const w of [390, 1180, 1400]) {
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
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${corePort}/app` }, s);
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
        // Settings: a wide bar has the Settings mark; a phone's bar is the one places button, then its menu.
        if (w <= 500) {
          await evalIn(conn, `document.querySelector('.places-btn')?.click()`, s);
          await sleep(450);
          await evalIn(conn, `(()=>{const m=document.querySelector('.pmenu');if(!m)return;const b=[...m.querySelectorAll('button,[role="menuitem"]')].find(x=>(x.textContent||'').includes(${JSON.stringify(lang === "zh" ? "设置" : "Settings")}));b?.click();})()`, s);
        } else {
          await clickText(conn, s, lang === "zh" ? "设置" : "Settings");
        }
        await sleep(1200);
        await evalIn(conn, `document.querySelector('.settings-sheet .sheet')?.scrollTo({top:0})`, s);
        await sleep(300);
        await shoot(conn, s, `${lang}/${paper}/${w}-overview.png`);
        // Partner: the usage tray under 想事情用 / What it thinks with.
        await evalIn(conn, `window.ducterCommand && ducterCommand("partner")`, s);
        await sleep(1000);
        await shoot(conn, s, `${lang}/${paper}/${w}-partner.png`);
        await evalIn(conn, `document.querySelector('.usage-week')?.scrollIntoView({block:'center'})`, s);
        await sleep(500);
        await shoot(conn, s, `${lang}/${paper}/${w}-partner-usage.png`);
        await conn.send("Target.closeTarget", { targetId });
      }
    }
  }
} finally {
  for (const d of demos) d.kill();
  chrome.proc.kill();
}