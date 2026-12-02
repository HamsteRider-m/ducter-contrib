// #379: the round-done ask in the conversation, web, before and after, from the real web client
// against apps/web/demo-keep-done-379.ts (one demo per language). Headless Chrome only; it never
// activates a window. Evidence, not source (D75): .shots/fix379/<phase>/web/.
//   DUCTER_PORT=7379 DEMO_LANG=zh bun apps/web/demo-keep-done-379.ts &
//   SHOT_PHASE=after SHOT_LANG=zh DUCTER_PORT=7379 bun apps/web/shot-keep-done-379.ts
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const ROOT = join(import.meta.dir, "..", "..");
const PHASE = process.env.SHOT_PHASE === "before" ? "before" : "after";
const LANG = process.env.SHOT_LANG === "en" ? "en" : "zh";
const PORT = Number(process.env.DUCTER_PORT ?? 7379);
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "fix379", PHASE, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function shot(w: number, dark: boolean, details: boolean) {
  const profile = mkdtempSync(join(tmpdir(), "fix379-cdp-"));
  const port = 9500 + Math.floor(Math.random() * 300);
  const chrome = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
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
      new Promise<any>((ok) => {
        const n = ++id;
        waiters.set(n, ok);
        ws!.send(JSON.stringify({ id: n, method, params }));
      });
    const evalJS = async (expression: string) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 820, deviceScaleFactor: 2, mobile: w < 500 });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app` });
    await sleep(700);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})`);
    await send("Page.navigate", { url: "about:blank" });
    await sleep(150);
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app` });
    let ready = false;
    for (let i = 0; i < 40 && !ready; i++) {
      ready = await evalJS(`!!document.querySelector(".askq .tray")`);
      if (!ready) await sleep(250);
    }
    if (!ready) throw new Error(`no ask at ${w} ${LANG}: ${await evalJS("document.body.innerText.slice(-400)")}`);
    if (details) {
      const opened = await evalJS(`(() => { const b = [...document.querySelectorAll(".askq .tray button.tb")].find((x) => x.getAttribute("aria-expanded") === "false"); if (!b) return false; b.click(); return true; })()`);
      if (!opened) {
        console.log(`no Details at ${w} ${LANG} ${dark ? "dark" : "light"}`);
        return;
      }
    }
    await sleep(600);
    await evalJS(`document.querySelector(".askq")?.scrollIntoView({block:"center", behavior:"instant"})`);
    await sleep(400);
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-${w}-${LANG}-${dark ? "dark" : "light"}-${details ? "details" : "closed"}.png`;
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

for (const w of [1180, 390]) for (const dark of [false, true]) for (const details of [false, true]) await shot(w, dark, details);
console.log(`--- fix379 ${PHASE} web ${LANG} done ---`);
