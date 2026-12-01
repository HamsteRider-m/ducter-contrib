// issue #343 (supersedes D749): the ACP agent plugin on the web — Plugins' 你的 agent / Your agents
// shelf, its 打开 / Turn on sheet, the agent in the New task who list, and a task running on it with
// its degraded line. Web at 390 and 1180, zh and en, light and dark, into .shots/acp-plugin/web.
// Drives demo-acp.ts in headless Chrome over CDP.
//
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-acp.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = process.env.DUCTER_SHOTS_DIR ? join(process.env.DUCTER_SHOTS_DIR, "acp-plugin", "web") : join(ROOT, ".shots", "acp-plugin", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function freePort(): Promise<number> {
  for (;;) {
    const p = 17200 + Math.floor(Math.random() * 2000);
    try {
      await fetch(`http://127.0.0.1:${p}/health`, { signal: AbortSignal.timeout(250) });
    } catch {
      return p;
    }
  }
}
async function startDemo(lang: "zh" | "en", port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), `acp-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo-acp.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang }, stdio: ["ignore", "pipe", "pipe"] });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => proc.kill("SIGKILL") };
    } catch {
      /* starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

type Cdp = { send: (m: string, p?: Record<string, unknown>) => Promise<any>; evalJS: (e: string, awaitPromise?: boolean) => Promise<any> };

async function shot(w: number, lang: "zh" | "en", dark: boolean, demo: { port: number }, state: string) {
  const profile = mkdtempSync(join(tmpdir(), "acp-cdp-"));
  const port = 9720 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let ws: WebSocket | undefined;
  try {
    let list: { webSocketDebuggerUrl: string }[] = [];
    for (let i = 0; i < 100; i++) {
      try {
        list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { webSocketDebuggerUrl: string }[];
        if (list.length) break;
      } catch {
        /* opening */
      }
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
    const c: Cdp = { send, evalJS: async (expression, awaitPromise = false) => (await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true })).result?.value };

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Page.bringToFront");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 940, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    const base = `http://127.0.0.1:${demo.port}/app`;
    const go = async (hash: string) => {
      await send("Page.navigate", { url: `about:blank` });
      await sleep(150);
      await send("Page.navigate", { url: `${base}${hash}` });
      await sleep(2600);
    };
    await send("Page.navigate", { url: base });
    await sleep(700);
    await c.evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.notify.asked","1")`);
    const clickText = (needle: string) =>
      c.evalJS(`(() => { const b = [...document.querySelectorAll("button")].find((x) => (x.innerText||"").includes(${JSON.stringify(needle)})); if (!b) return false; b.click(); return true; })()`);
    if (state === "shelf" || state === "sheet") {
      await go("#settings=plugins");
      await c.evalJS(`document.querySelector('[data-shelf="agents"]')?.scrollIntoView({ block: "center" })`);
      await sleep(500);
      if (state === "sheet") {
        const ok = await clickText(lang === "zh" ? "打开" : "Turn on");
        if (!ok) console.log(`[${state}] no Turn on button`);
        await sleep(900);
        await c.evalJS(`document.querySelector('[role="dialog"]')?.scrollTo(0, 0)`);
        await sleep(300);
      }
    } else if (state === "who") {
      await go("");
      const ok = await clickText(lang === "zh" ? "新建" : "New task");
      if (!ok) console.log(`[${state}] no New task button`);
      await sleep(1400);
      const who = await c.evalJS(`(() => { const b = [...document.querySelectorAll("button.pill")].find((x) => (x.getAttribute("aria-label")||"").includes(${JSON.stringify(lang === "zh" ? "谁来做" : "Who does it")})); if (!b) return false; b.click(); return true; })()`);
      if (!who) console.log(`[${state}] no who pill`);
      await sleep(900);
    } else {
      await go("#task=t-acp");
    }
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-acp-${state}-${w}-${lang}-${dark ? "dark" : "light"}.png`;
    writeFileSync(join(OUT, name), Buffer.from(png.data, "base64"));
    console.log(name);
  } finally {
    try {
      ws?.close();
    } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

const demos = new Map<"zh" | "en", { port: number; kill: () => void }>();
try {
  for (const lang of ["zh", "en"] as const) demos.set(lang, await startDemo(lang, await freePort()));
  for (const w of [390, 1180]) for (const lang of ["zh", "en"] as const) for (const dark of [false, true]) for (const state of ["shelf", "sheet", "who", "task"]) await shot(w, lang, dark, demos.get(lang)!, state);
} finally {
  for (const d of demos.values()) d.kill();
}
console.log("--- acp plugin web shots done ---");