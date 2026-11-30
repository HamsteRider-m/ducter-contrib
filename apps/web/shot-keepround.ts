// D711: the author's broken Keep page, before and after the one-clock fix, from the real web
// client against the demo core seeded with the whole night's history (apps/web/demo-keepround.ts:
// 15 上一轮还在跑 skips and the run's one 等你 round). Before runs on the committed 0.1.117 bundle
// (no skip fold, no waiting line); after runs on `bun run build:web`'s bundle.
//
//   # the demo (run once, keep it up for web before+after and the Mac shots):
//   DUCTER_PORT=7960 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-keepround.ts
//   KEEP_ID=kp_… KEEPROUND_PHASE=before DUCTER_PORT=7960 bun apps/web/shot-keepround.ts
//   bun run build:web && KEEP_ID=kp_… KEEPROUND_PHASE=after DUCTER_PORT=7960 bun apps/web/shot-keepround.ts
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const ROOT = join(import.meta.dir, "..", "..");
const PHASE = process.env.KEEPROUND_PHASE === "after" ? "after" : "before";
const PORT = Number(process.env.DUCTER_PORT ?? 7960);
const KEEP = process.env.KEEP_ID;
const ONLY = process.env.KEEPROUND_ONLY;
if (!KEEP) throw new Error("KEEP_ID is needed (the demo prints it)");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "keepround", PHASE, "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function shot(w: number, lang: "zh" | "en", dark: boolean, state: "page" | "rounds") {
  const profile = mkdtempSync(join(tmpdir(), "keepround-cdp-"));
  const port = 9500 + Math.floor(Math.random() * 300);
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
  let ws: WebSocket | undefined;
  try {
    let list: { webSocketDebuggerUrl: string }[] = [];
    for (let i = 0; i < 80; i++) {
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
    const evalJS = async (expression: string, awaitPromise = false) => (await send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true })).result?.value;

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Page.bringToFront");
    const height = w < 500 ? 1400 : 1600;
    await send("Emulation.setDeviceMetricsOverride", { width: w, height, deviceScaleFactor: 1, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    // The language sticks on the first visit; the keep opens from the hash at boot.
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app` });
    await sleep(700);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
    // A full document, not a hash change: the interface language is read at boot. The first ask
    // can land before the Keep page's module is wired (a dropped frame), so a fresh document is
    // tried again; the page asks on its own after that.
    let ready = false;
    for (let attempt = 0; attempt < 3 && !ready; attempt++) {
      await send("Page.navigate", { url: "about:blank" });
      await sleep(150);
      await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app#keep=${KEEP}` });
      await sleep(2500);
      for (let i = 0; i < 30 && !ready; i++) {
        ready = await evalJS(`!!document.querySelector(".kp-rounds")`);
        if (!ready) await sleep(300);
      }
    }
    if (!ready) {
      const info = await evalJS(`location.hash + " / " + document.body.innerText.slice(-500)`);
      throw new Error(`the keep page did not open at ${w} ${lang} ${dark}: ${info}`);
    }
    if (state === "rounds") {
      await evalJS(`document.querySelector(".kp-rounds")?.scrollIntoView({block:"start", behavior:"instant"})`);
      await sleep(350);
    }
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    writeFileSync(join(OUT, `web-${w}-${lang}-${dark ? "dark" : "light"}-${state}.png`), Buffer.from(png.data, "base64"));
    console.log(`web-${w}-${lang}-${dark ? "dark" : "light"}-${state}.png`);
  } finally {
    try {
      ws?.close();
    } catch {}
    chrome.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

const LANGS = (process.env.KEEPROUND_LANGS ?? "zh,en").split(",").filter((x): x is "zh" | "en" => x === "zh" || x === "en");
const WIDTHS = (process.env.KEEPROUND_WIDTHS ?? "1180,390").split(",").map((x) => Number(x)).filter((x) => x === 1180 || x === 390);
const PAPERS = process.env.KEEPROUND_PAPERS === "both" ? [false, true] : [false];
const plan: [number, "zh" | "en", boolean, "page" | "rounds"][] = [];
for (const w of WIDTHS) {
  for (const lang of LANGS) {
    for (const dark of PAPERS) {
      plan.push([w, lang, dark, "page"]);
      plan.push([w, lang, dark, "rounds"]);
    }
  }
}
for (const p of plan) await shot(...p);
console.log(`--- keepround ${PHASE} web shots done ---`);