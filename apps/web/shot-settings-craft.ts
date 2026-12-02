// Settings Batch E (design/reviews/2026-12-01-settings.md, "Batch E"): the craft list on the web
// client over the real demo home (apps/web/demo-settings-real.ts: fakes, never the network):
// Plugins' real look previews and accent ring, Look's 更多外观, Import's importers, Chat apps'
// short rows, Accounts by service, Passwords & cards without the mask or 已存, and To-do sources'
// folded scope. 390 and 1180, zh and en, light and dark, plus a 2x crop of each pane's first card.
//   DUCTER_SHOTS_DIR=.shots/settings-craft bun apps/web/shot-settings-craft.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectCdp, type CdpConn } from "../../packages/core/src/browser/cdp.ts";
import { launchChrome } from "../../packages/core/src/browser/chrome.ts";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "settings-craft", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const evalIn = (conn: CdpConn, expr: string, sid?: string) => conn.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid).then((r) => r?.result?.value);

async function startDemo(lang: string, port: number): Promise<{ kill: () => void }> {
  const dataDir = mkdtempSync(join(tmpdir(), "settings-craft-data-"));
  const proc = spawn("bun", ["apps/web/demo-settings-real.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_AUTOUPDATE: "0", DEMO_PARTNERS: "1", DEMO_NEEDS: "1", DEMO_USAGE: "1" }, stdio: ["ignore", "pipe", "pipe"] });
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

async function clickText(conn: CdpConn, sid: string, text: string): Promise<boolean> {
  return !!evalIn(
    conn,
    `(()=>{const xs=[...document.querySelectorAll('button,a,[role="button"],[role="tab"]')];const e=xs.find(x=>(x.textContent||'').trim()===${JSON.stringify(text)}||x.getAttribute('aria-label')===${JSON.stringify(text)});if(!e)return false;e.click();return true;})()`,
    sid,
  );
}
const rectOf = (conn: CdpConn, sid: string, js: string) => evalIn(conn, `(()=>{const e=${js};if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left+scrollX,y:r.top+scrollY,w:r.width,h:r.height};})()`, sid);
async function shoot(conn: CdpConn, sid: string, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sid);
  writeFileSync(join(OUT, file), Buffer.from(shot.data, "base64"));
  console.log("shot", join(OUT, file));
}
async function crop(conn: CdpConn, sid: string, r: { x: number; y: number; w: number; h: number }, file: string) {
  const shot = await conn.send("Page.captureScreenshot", { format: "png", clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 2 }, captureBeyondViewport: true }, sid);
  writeFileSync(join(OUT, file), Buffer.from(shot.data, "base64"));
  console.log("crop", join(OUT, file));
}

const chrome = await launchChrome({ chrome: CHROME, profileDir: mkdtempSync(join(tmpdir(), "settings-craft-chrome-")), extra: ["--no-sandbox", "--disable-crash-reporter", "--disable-gpu", "--disable-background-timer-throttling"] });
const conn = await connectCdp(chrome.wsUrl);
const demos: { kill: () => void }[] = [];
const PANES = ["plugins", "phone", "import", "chats", "accounts", "autofill", "todos"] as const;
const ANCHOR: Record<(typeof PANES)[number], string> = {
  plugins: "外观", phone: "外观", import: "可以带进来的", chats: "还能连上", accounts: "能看的", autofill: "登录", todos: "我看哪些",
};
const ANCHOR_EN: Record<(typeof PANES)[number], string> = {
  plugins: "Looks", phone: "Looks", import: "Available", chats: "You can also connect", accounts: "Can read", autofill: "Sign-ins", todos: "What I look at",
};
/** The rail tab's words (the wide web has the Mac's rail, not the list's rows). */
const TAB: Record<(typeof PANES)[number], { zh: string; en: string }> = {
  plugins: { zh: "插件", en: "Plugins" },
  phone: { zh: "外观和声音", en: "Look and sound" },
  import: { zh: "导入", en: "Import" },
  chats: { zh: "聊天软件", en: "Chat apps" },
  accounts: { zh: "账号", en: "Accounts" },
  autofill: { zh: "密码和银行卡", en: "Passwords & cards" },
  todos: { zh: "待办来源", en: "To-do sources" },
};
try {
  let n = 0;
  for (const lang of (process.env.SHOT_LANG ? [process.env.SHOT_LANG as "zh" | "en"] : ["zh", "en"] as const)) {
    const corePort = 7971 + n++;
    demos.push(await startDemo(lang, corePort));
    for (const dark of (process.env.SHOT_PAPER ? [process.env.SHOT_PAPER === "dark"] : [false, true])) {
      for (const w of (process.env.SHOT_W ? [Number(process.env.SHOT_W)] : [1180, 390])) {
        const created = await conn.send("Target.createTarget", { url: "about:blank" });
        const sid = (await conn.send("Target.attachToTarget", { targetId: created.targetId, flatten: true })).sessionId as string;
        await conn.send("Page.enable", {}, sid);
        await conn.send("Runtime.enable", {}, sid);
        await conn.send("Emulation.setDeviceMetricsOverride", { width: w, height: w <= 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false, screenWidth: w, screenHeight: w <= 500 ? 844 : 900 }, sid);
        await conn.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] }, sid);
        if (w <= 500) await conn.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 }, sid);
        await conn.send("Page.navigate", { url: `http://127.0.0.1:${corePort}/app` }, sid);
        for (let i = 0; i < 100; i++) {
          if ((await evalIn(conn, "document.readyState", sid)) === "complete") break;
          await sleep(100);
        }
        await evalIn(conn, `localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`, sid);
        await conn.send("Page.reload", {}, sid);
        for (let i = 0; i < 100; i++) {
          if ((await evalIn(conn, "document.readyState", sid)) === "complete") break;
          await sleep(100);
        }
        await sleep(1200);
        // Into Settings: the phone's bar is the places button then its menu; a wide one has the mark.
        if (w <= 500) {
          let opened = "";
          for (let i = 0; i < 5 && opened !== "ok"; i++) {
            await evalIn(conn, `document.querySelector('.places-btn')?.click()`, sid);
            await sleep(700);
            opened = await evalIn(conn, `(()=>{const m=document.querySelector('.pmenu');if(!m)return 'no-menu';const b=[...m.querySelectorAll('button,[role="menuitem"]')].find(x=>(x.textContent||'').includes(${JSON.stringify(lang === "zh" ? "设置" : "Settings")}));if(!b)return 'no-item:'+m.textContent.slice(0,120);b.click();return 'ok';})()`, sid);
            if (opened !== "ok") await sleep(600);
          }
          if (opened !== "ok") console.log(`settings at ${w} ${lang} ${dark ? "dark" : "light"}: ${opened}`);
        } else {
          await clickText(conn, sid, lang === "zh" ? "设置" : "Settings");
        }
        await sleep(900);
        const paper = dark ? "dark" : "light";
        for (const page of PANES) {
          // Back to the list, then into the pane (the sheet is one pushed page at a time).
          await evalIn(conn, `document.querySelector('.set-back:not(.list-back)')?.click()`, sid);
          await sleep(450);
          const got = await evalIn(conn, `(()=>{const b=document.querySelector('[data-page="${page}"]');if(!b)return 'no-row';b.click();return 'ok';})()`, sid);
          if (got !== "ok") {
            const title = TAB[page][lang];
            if (!(await clickText(conn, sid, title))) {
              console.log(`skip ${page} at ${w} ${lang} ${paper}: ${got}`);
              continue;
            }
          }
          await sleep(900);
          const anchor = lang === "zh" ? ANCHOR[page] : ANCHOR_EN[page];
          await evalIn(
            conn,
            `(()=>{const xs=[...document.querySelectorAll('b,small,h3,p,span')];const e=xs.find(x=>(x.textContent||'').trim()===${JSON.stringify(anchor)});(e||document.querySelector('.set-page.pushed'))?.scrollIntoView({block:"start"});return !!e;})()`,
            sid,
          );
          await sleep(650);
          await shoot(conn, sid, `web-${w}-${lang}-${paper}-${page}.png`);
          const r = await rectOf(
            conn,
            sid,
            `(()=>{const xs=[...document.querySelectorAll('b,small,h3,p,span')];const e=xs.find(x=>(x.textContent||'').trim()===${JSON.stringify(anchor)});return e?e.closest('.set-card')||e.closest('section'):null;})()`,
          );
          if (r) await crop(conn, sid, { x: 0, y: Math.max(0, r.y - 10), w: Math.min(w, 720), h: Math.min(r.h + 20, 900) }, `web-${w}-${lang}-${paper}-${page}-crop@2x.png`);
        }
        await conn.send("Target.closeTarget", { targetId: created.targetId });
      }
    }
  }
} finally {
  demos.forEach((d) => d.kill());
  await conn.send("Browser.close").catch(() => {});
}