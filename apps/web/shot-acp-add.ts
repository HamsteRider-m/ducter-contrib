// D-PENDING: 添加 ACP agent / Add an ACP agent on the web: the shelf always there (empty and with
// agents), the add sheet (found on this computer, by its command, from a folder or git address,
// an add that didn't take), and the D763 sheet that a found agent's Add opens. Web at 390 and 1280,
// zh and en, light and dark, into .shots/acp-add/web. Drives demo-acp-add.ts in headless Chrome.
//
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-acp-add.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = process.env.DUCTER_SHOTS_DIR ? join(process.env.DUCTER_SHOTS_DIR, "acp-add", "web") : join(ROOT, ".shots", "acp-add", "web");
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
async function startDemo(lang: "zh" | "en", port: number, added: boolean) {
  const dataDir = mkdtempSync(join(tmpdir(), `acp-add-${lang}-`));
  const proc = spawn("bun", ["apps/web/demo-acp-add.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_ACP_ADDED: added ? "1" : "0" }, stdio: ["ignore", "pipe", "pipe"] });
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
  const profile = mkdtempSync(join(tmpdir(), "acpadd-cdp-"));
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
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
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
    const clickText = (needle: string, scope = "document") =>
      c.evalJS(`(() => { const b = [...${scope}.querySelectorAll("button")].find((x) => (x.innerText||"").trim() === ${JSON.stringify(needle)} || (x.innerText||"").includes(${JSON.stringify(needle)})); if (!b) return false; b.click(); return true; })()`);
    const type = (label: string, value: string) =>
      c.evalJS(`(() => { const i = document.querySelector('input[aria-label=${JSON.stringify(label)}]'); if (!i) return false; i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    const zh = lang === "zh";
    await go("#settings=plugins");
    if (process.env.NOSCROLL !== "1") await c.evalJS(`document.querySelector('[data-shelf="agents"]')?.scrollIntoView({ block: "center" })`);
    await sleep(500);
    if (state !== "shelf-empty" && state !== "shelf-added") {
      const ok = await clickText(zh ? "添加 ACP agent" : "Add an ACP agent");
      if (!ok) console.log(`[${state}] no add row`);
      await sleep(900);
      if (state === "typed-err") {
        await type(zh ? "名字" : "Name", "Kestrel");
        await type(zh ? "命令" : "Command", "osprey --acp");
        await sleep(200);
        await c.evalJS(`(() => { const d = document.querySelector('.plug-add'); const b = [...d.querySelectorAll(".plug-sheet-go button")][0]; b.click(); })()`);
        await sleep(900);
        await c.evalJS(`document.querySelector('.plug-add')?.scrollTo(0, 99999)`);
        await sleep(300);
      } else if (state === "source") {
        await clickText(zh ? "从文件夹或 git 地址添加" : "From a folder or git address");
        await sleep(300);
        await type(zh ? "文件夹或 git 地址" : "Folder or git address", "~/agents/kestrel");
        await sleep(300);
      } else if (state === "go-sheet") {
        await c.evalJS(`(() => { const b = document.querySelector('.plug-found-row button'); b && b.click(); })()`);
        await sleep(1200);
        await c.evalJS(`document.querySelector('[role="dialog"]')?.scrollTo(0, 0)`);
        await sleep(300);
      }
    }
    if (process.env.PROBE) console.log(JSON.stringify(await c.evalJS(process.env.PROBE)));
    // Let every motion settle (the Settings sheet's own entrance included) before the capture.
    await sleep(Number(process.env.SETTLE_MS ?? 1500));
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-acpadd-${state}-${w}-${lang}-${dark ? "dark" : "light"}.png`;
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

// Each shot on a fresh demo: an Add changes the home, and the next shot must not see it.
const states = (process.env.STATES ?? "shelf-empty,add,typed-err,source,go-sheet,shelf-added").split(",");
const widths = (process.env.WIDTHS ?? "390,1280").split(",").map(Number);
for (const state of states)
  for (const lang of ["zh", "en"] as const) {
    const demo = await startDemo(lang, await freePort(), state === "shelf-added");
    try {
      for (const w of widths) for (const dark of [false, true]) await shot(w, lang, dark, demo, state);
    } finally {
      demo.kill();
    }
  }
console.log("--- acp add web shots done ---");
