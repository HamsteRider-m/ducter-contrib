// #304/#309 shots, from the real web client: before (the leftover cards and cancelled lines, and
// a report that says both files are attached) and after (one task, one line, and a truthful
// partial refusal). 390 and 1180, zh and en, light and dark, at 2x, into .shots/taskopen/.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "taskopen", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function startDemo(phase: string, lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `taskopen-${phase}-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_TASKOPEN: phase, DEMO_MEM: "none" }, stdio: ["ignore", "pipe", "pipe"] });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => proc.kill("SIGKILL") };
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${phase} ${lang} did not start`);
}

async function shot(phase: string, w: number, lang: "zh" | "en", dark: boolean, demo: { port: number }) {
  const profile = mkdtempSync(join(tmpdir(), "taskopen-cdp-"));
  const port = 9500 + Math.floor(Math.random() * 300);
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let ws: WebSocket | undefined;
  try {
    let list: { webSocketDebuggerUrl: string }[] = [];
    for (let i = 0; i < 80; i++) {
      try {
        list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { webSocketDebuggerUrl: string }[];
        if (list.length) break;
      } catch {}
      await sleep(100);
    }
    if (!list.length) throw new Error("Chrome did not open its debugger");
    ws = new WebSocket(list[0]!.webSocketDebuggerUrl);
    await new Promise<void>((ok, bad) => {
      ws!.addEventListener("open", () => ok());
      ws!.addEventListener("error", () => bad(new Error("debugger socket failed")));
    });
    let id = 0;
    const waiters = new Map<number, (v: any) => void>();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: unknown };
      if (m.id && waiters.has(m.id)) {
        waiters.get(m.id)!(m.error ?? m.result);
        waiters.delete(m.id);
      }
    });
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<any>((ok, bad) => {
        const n = ++id;
        waiters.set(n, (v) => (v && typeof v === "object" && "code" in v && "message" in v ? bad(new Error(String((v as { message: string }).message))) : ok(v)));
        ws!.send(JSON.stringify({ id: n, method, params }));
      });
    const evalJS = async (expression: string, awaitPromise = false) => (await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true })).result?.value;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` });
    await sleep(1000);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
    await send("Page.reload", { ignoreCache: true });
    await sleep(2600);
    const needle = phase === "before" ? (lang === "zh" ? "两份报告都在下面" : "Both reports are below") : lang === "zh" ? "notes.md 没能附上" : "notes.md could not be attached";
    const userNeedle = lang === "zh" ? "先修一下下载页，再看看发版说明。" : "Fix the download page first, then look at the release notes.";
    const box = await evalJS(`(() => { const all=[...document.querySelectorAll("p,div,span")].filter(e=>(e.textContent||"").includes(${JSON.stringify(needle)})); all.sort((a,b)=>(a.textContent||"").length-(b.textContent||"").length); const e=all[0]; if(!e) return null; const us=[...document.querySelectorAll("p,div,span")].filter(x=>(x.textContent||"").includes(${JSON.stringify(userNeedle)})); us.sort((a,b)=>(a.textContent||"").length-(b.textContent||"").length); const u=us[0]; if(!u) return null; const p=e.closest("[class*=msg],[class*=entry],[class*=row]")||e.parentElement; const q=u.closest("[class*=msg],[class*=entry],[class*=row]")||u.parentElement; const r=(p||e).getBoundingClientRect(), qr=(q||u).getBoundingClientRect(); (q||u).scrollIntoView({block:"start"}); const top=Math.min(qr.top, r.top), bottom=Math.max(qr.bottom,r.bottom); return {x:12,y:Math.round(Math.max(0,top-16)),w:${w}-24,h:Math.round(Math.min(900-Math.max(0,top-16),bottom-top+32))}; })()`);
    if (!box) throw new Error(`no seeded message at ${phase} ${w} ${lang}: ${(await evalJS("document.body.innerText.slice(-1400)")) ?? ""}`);
    await sleep(350);
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-${w}-${lang}-${dark ? "dark" : "light"}-${phase}.png`;
    writeFileSync(join(OUT, name), Buffer.from(png.data, "base64"));
    const crop = await send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: true, clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } });
    writeFileSync(join(OUT, name.replace(/\.png$/, "-crop@2x.png")), Buffer.from(crop.data, "base64"));
    console.log(name);
  } finally {
    try { ws?.close(); } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

const demos: Record<string, { port: number; kill: () => void }> = {};
const ports = { "before-zh": 7961, "before-en": 7962, "after-zh": 7963, "after-en": 7964 };
try {
  for (const [key, port] of Object.entries(ports)) {
    const [phase, lang] = key.split("-") as [string, "zh" | "en"];
    demos[key] = await startDemo(phase, lang, port);
  }
  for (const phase of ["before", "after"]) for (const w of [390, 1180]) for (const lang of ["zh", "en"] as const) for (const dark of [false, true]) await shot(phase, w, lang, dark, demos[`${phase}-${lang}`]!);
} finally {
  for (const d of Object.values(demos)) d.kill();
}
console.log("--- taskopen web shots done ---");
