// D-PENDING shots, from the real web client over demo-subagent.ts: the tray with its subagent rows,
// a finished subagent's conversation opened (its prompt, its folded steps opened, its result) and the
// running one live, at 390, 1000 and 1400, zh and en, light and dark, at 2x, with crops of the head
// and the foot; into .shots/subagent-open/web/. Headless Chrome only (never a window in front).
//   bun apps/web/shot-subagent.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "subagent-open", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const only = process.env.SHOT_ONLY; // e.g. "1400-zh-light"

async function startDemo(lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `subagent-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo-subagent.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => proc.kill("SIGKILL") };
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

async function session(w: number, dark: boolean, run: (s: { send: (m: string, p?: Record<string, unknown>) => Promise<any>; js: (e: string) => Promise<any> }) => Promise<void>) {
  const profile = mkdtempSync(join(tmpdir(), "subagent-cdp-"));
  const port = 9300 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let ws: WebSocket | undefined;
  try {
    let list: { webSocketDebuggerUrl: string; type: string }[] = [];
    for (let i = 0; i < 80; i++) {
      try {
        list = ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as typeof list).filter((x) => x.type === "page");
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
        waiters.get(m.id)!(m.error ? { __err: m.error } : m.result);
        waiters.delete(m.id);
      }
    });
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<any>((ok, bad) => {
        const n = ++id;
        waiters.set(n, (v) => (v && v.__err ? bad(new Error(JSON.stringify(v.__err))) : ok(v)));
        ws!.send(JSON.stringify({ id: n, method, params }));
      });
    const js = async (expression: string) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: w < 500 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await run({ send, js });
  } finally {
    try {
      ws?.close();
    } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

const title = (lang: string, which: "done" | "live") => (which === "done" ? "S1: re-judge" : "S2: check every session id");

async function shoot(demo: { port: number }, w: number, lang: "zh" | "en", dark: boolean) {
  const tag = `${w}-${lang}-${dark ? "dark" : "light"}`;
  if (only && only !== tag) return;
  await session(w, dark, async ({ send, js }) => {
    const snap = async (name: string, clip?: { x: number; y: number; width: number; height: number }) => {
      const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      writeFileSync(join(OUT, `${tag}-${name}.png`), Buffer.from(png.data, "base64"));
      console.log(`${tag}-${name}`);
    };
    await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` });
    await sleep(900);
    await js(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.bgTray", "open")`);
    await send("Page.navigate", { url: "about:blank" });
    await sleep(200);
    await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app#task=t_locomo/full` });
    await sleep(2800);
    // The tray, its finished fold open: both subagent rows go somewhere.
    await js(`(() => { const b=[...document.querySelectorAll(".bg-tray button.tray-main")].find(x=>/做完了|done/.test(x.textContent||"") && !x.closest(".tray-row.head")); b && b.click(); })()`);
    await sleep(500);
    await snap("tray");
    const tray = await js(`(() => { const r=document.querySelector(".bg-tray")?.getBoundingClientRect(); return r && {x:Math.max(0,r.x-12), y:Math.max(0,r.y-12), width:Math.min(${w},r.width+24), height:r.height+24}; })()`);
    if (tray) await snap("tray-crop", tray);
    // Open the finished one.
    const opened = await js(`(() => { const b=[...document.querySelectorAll(".bg-tray button.tray-main")].find(x=>(x.textContent||"").includes(${JSON.stringify(title(lang, "done"))})); if(!b) return false; b.click(); return true; })()`);
    if (!opened) throw new Error(`${tag}: no finished subagent row: ${await js("document.body.innerText.slice(0,1200)")}`);
    await sleep(1400);
    await js(`document.querySelector("main.scroll")?.scrollTo({top:0})`);
    await sleep(300);
    await snap("done-top");
    const head = await js(`(() => { const a=document.querySelector(".agent-page"); const r=a?.getBoundingClientRect(); return r && {x:Math.max(0,r.x-16), y:Math.max(0,r.y-16), width:Math.min(${w}-Math.max(0,r.x-16), r.width+32), height:Math.min(320, r.height)}; })()`);
    if (head) await snap("done-head-crop", head);
    // Its steps opened (the fold of the turn's work), then its end.
    await js(`(() => { const h=document.querySelector(".agent-page button.work-head"); h && h.click(); const s=document.querySelector("main.scroll"); const r=h && h.getBoundingClientRect(); if (s && r) s.scrollBy({top: r.top - 140}); })()`);
    await sleep(500);
    await snap("done-steps");
    await js(`(() => { const s=document.querySelector("main.scroll"); s && s.scrollTo({top:s.scrollHeight}); })()`);
    await sleep(500);
    await snap("done-end");
    const foot = await js(`(() => { const r=document.querySelector(".agent-dock")?.getBoundingClientRect(); const t=document.querySelector(".bg-tray")?.getBoundingClientRect(); if(!r) return null; const y=Math.max(0,(t?t.y:r.y)-16); return {x:0, y, width:${w}, height:Math.min(${w < 500 ? 844 : 900}-y, r.bottom-y+8)}; })()`);
    if (foot) await snap("foot-crop", foot);
    // The running one, live: open it, then again after its record grew.
    await js(`(() => { const b=[...document.querySelectorAll(".bg-tray button.tray-main")].find(x=>(x.textContent||"").includes(${JSON.stringify(title(lang, "live"))})); b && b.click(); })()`);
    await sleep(1500);
    await js(`(() => { const s=document.querySelector("main.scroll"); s && s.scrollTo({top:s.scrollHeight}); })()`);
    await sleep(300);
    await snap("live-a");
    // One screen, one back: on a phone the top bar's own back first (it names the task), then Esc
    // from the other one; each returns to the task, never past it.
    if (w < 500) {
      const bar = await js(`(() => { const b=document.querySelector("header.top button.back"); return b ? b.textContent : null; })()`);
      if (!bar || !bar.includes(lang === "zh" ? "跑一遍" : "Run the LoCoMo")) throw new Error(`${tag}: the bar's back says ${bar}`);
      await snap("back-bar-before", { x: 0, y: 0, width: w, height: 120 });
      await js(`document.querySelector("header.top button.back").click()`);
      await sleep(700);
      const atTask = await js(`location.hash.includes("task=t_locomo") && !document.querySelector(".agent-page") && !!document.querySelector(".task-head")`);
      if (!atTask) throw new Error(`${tag}: the bar's back did not return to the task: ${await js("location.hash")}`);
      await snap("back-bar");
      await js(`(() => { const b=[...document.querySelectorAll(".bg-tray button.tray-main")].find(x=>(x.textContent||"").includes(${JSON.stringify(title(lang, "live"))})); b && b.click(); })()`);
      await sleep(900);
    }
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await sleep(700);
    const back = await js(`!document.querySelector(".agent-page") && !!document.querySelector(".task-head")`);
    if (!back) throw new Error(`${tag}: Esc did not go back to the task`);
    await snap("back");
  });
}

const demos: Record<string, { port: number; kill: () => void }> = {};
try {
  demos.zh = await startDemo("zh", 7971);
  demos.en = await startDemo("en", 7972);
  for (const w of [1400, 1000, 390]) for (const lang of ["zh", "en"] as const) for (const dark of [false, true]) await shoot(demos[lang]!, w, lang, dark);
} finally {
  for (const d of Object.values(demos)) d.kill();
}
console.log("--- subagent web shots done ---");
