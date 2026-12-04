// D-PENDING: the conversation's summaries in Nowledge Mem, opt-in, on the web and phone client from
// the real page: Settings › 记忆's switch off and on (with the partner's word), and the one offer
// under the 想起了 from Claude Code, then after 打开. Headless Chrome over CDP against demo.ts with
// DEMO_RECALL=1 DEMO_MEM=cloud and DEMO_MEMTALK=offer|on, at 390 and 1180, zh and en, light and
// dark, 2x; each PNG and a tight crop into .shots/partner-to-mem/web.
//   bun run build:web && bun apps/web/shot-memtalk.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "partner-to-mem", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Demo {
  port: number;
  kill: () => void;
}
async function startDemo(lang: "zh" | "en", talk: "offer" | "on", port: number): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), `memtalk-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_RECALL: "1", DEMO_MEM: "cloud", DEMO_MEMTALK: talk },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.stdout?.on("data", (d: Buffer) => process.env.MT_DEBUG && process.stdout.write(d));
  proc.stderr?.on("data", (d: Buffer) => process.env.MT_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => (proc.kill("SIGKILL"), rmSync(dataDir, { recursive: true, force: true })) };
    } catch {
      /* still starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

async function shoot(w: number, lang: "zh" | "en", dark: boolean, demo: Demo, talk: "offer" | "on") {
  const profile = mkdtempSync(join(tmpdir(), "memtalk-cdp-"));
  const port = 9400 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let ws: WebSocket | undefined;
  try {
    let list: { webSocketDebuggerUrl: string }[] = [];
    for (let i = 0; i < 80 && !list.length; i++) {
      try {
        list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { webSocketDebuggerUrl: string }[];
      } catch {
        /* opening */
      }
      if (!list.length) await sleep(100);
    }
    if (!list.length) throw new Error("Chrome did not open its debugger");
    ws = new WebSocket(list[0]!.webSocketDebuggerUrl);
    await new Promise<void>((ok, bad) => (ws!.addEventListener("open", () => ok()), ws!.addEventListener("error", () => bad(new Error("debugger socket failed")))));
    let id = 0;
    const waiters = new Map<number, (v: any) => void>();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: unknown };
      if (m.id && waiters.has(m.id)) (waiters.get(m.id)!(m.error ?? m.result), waiters.delete(m.id));
    });
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<any>((ok) => {
        const n = ++id;
        waiters.set(n, ok);
        ws!.send(JSON.stringify({ id: n, method, params }));
      });
    const evalJS = async (expression: string, awaitPromise = false) => (await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true })).result?.value;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    const go = async (path: string) => {
      await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` });
      await sleep(800);
      await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
      await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app${path}` });
      await sleep(2900);
    };
    const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
    const snap = async (name: string, sel?: string, pad = 24) => {
      await sleep(300);
      const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
      writeFileSync(join(OUT, `web-${name}-${tag}.png`), Buffer.from(png.data, "base64"));
      if (sel) {
        const r = (await evalJS(`(() => { const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x,y:b.y,w:b.width,h:b.height}; })()`)) as { x: number; y: number; w: number; h: number } | null;
        if (r) {
          const clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: Math.min(w, r.w + pad * 2), height: r.h + pad * 2, scale: 1 };
          const c = await send("Page.captureScreenshot", { format: "png", fromSurface: true, clip });
          writeFileSync(join(OUT, `web-${name}-${tag}-crop.png`), Buffer.from(c.data, "base64"));
        }
      }
      console.log(`web-${name}-${tag}.png`);
    };

    if (talk === "offer") {
      // The conversation: the offer under the 想起了 from Claude Code.
      await go("");
      for (let i = 0; i < 30 && !(await evalJS(`!!document.querySelector(".memtalk-offer")`)); i++) await sleep(300);
      if (!(await evalJS(`!!document.querySelector(".memtalk-offer")`))) throw new Error(`no offer at ${tag}: ${String(await evalJS("document.body.innerText")).slice(-400)}`);
      await evalJS(`(() => { const o=document.querySelector(".memtalk-offer"); o.scrollIntoView({block:"center"}); return true; })()`);
      // The crop: the reply's foot, the 想起了 line and the offer under it.
      await evalJS(`(() => { const o=document.querySelector(".memtalk-offer"); const p=o.parentElement; p.setAttribute("data-shot","1"); return true; })()`);
      if (process.env.MT_PROBE) console.log(await evalJS(`JSON.stringify([...document.querySelectorAll(".memtalk-offer")].map((o)=>{const r=o.previousElementSibling; const w=r&&r.querySelector(".recall-words"); return {offer:o.getBoundingClientRect().x, words:o.querySelector(".memtalk-offer-words").getBoundingClientRect().x, recall:r&&r.className, recallX:r&&r.getBoundingClientRect().x, recallWords:w&&w.getBoundingClientRect().x, ml:getComputedStyle(r).marginLeft}}))`));
      await snap("offer", "[data-shot]", 16);
      // 打开: the line becomes where to turn it off.
      await evalJS(`(() => { const b=[...document.querySelectorAll(".memtalk-offer button")][0]; b.click(); return true; })()`);
      await sleep(700);
      await snap("offer-done", "[data-shot]", 16);
      // Settings › 记忆: the switch now on, as the offer left it.
    }
    await go("#settings=memory");
    for (let i = 0; i < 30 && !(await evalJS(`!!document.querySelector(".mem-talk")`)); i++) await sleep(300);
    if (!(await evalJS(`!!document.querySelector(".mem-talk")`))) throw new Error(`no switch row at ${tag}: ${String(await evalJS("document.body.innerText")).slice(-400)}`);
    await evalJS(`document.querySelector(".mem-talk").scrollIntoView({block:"center"})`);
    await snap(talk === "offer" ? "memory-on-from-offer" : "memory-on", ".mem-talk", 12);
    // Off: the switch tapped, the partner's word about what stays.
    await evalJS(`document.querySelector(".mem-talk input[role=switch]").click()`);
    await sleep(600);
    await evalJS(`document.querySelector(".mem-talk").scrollIntoView({block:"center"})`);
    await snap(talk === "offer" ? "memory-off-after" : "memory-off", ".mem-talk", 12);
  } finally {
    try {
      ws?.close();
    } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

let n = 0;
for (const talk of ["offer", "on"] as const) {
  for (const lang of ["zh", "en"] as const) {
    for (const w of [1180, 390]) {
      for (const dark of [false, true]) {
        if (process.env.MT_W && Number(process.env.MT_W) !== w) continue;
        if (process.env.MT_LANG && process.env.MT_LANG !== lang) continue;
        const demo = await startDemo(lang, talk, 7971 + (n++ % 20));
        try {
          await shoot(w, lang, dark, demo, talk);
        } finally {
          demo.kill();
        }
      }
    }
  }
}
console.log("--- memtalk web shots done ---");
