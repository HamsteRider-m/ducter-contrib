// D712 (the author's home, 0.1.117, 2026-11-30 09:55): the web's before/after of an answered ask.
// Before: the task's question is open — the card says 等你 with the pre-Go status, and the header and
// the pill say one needs-you. After: the person tapped 好 (Go) — the card says 在做 with no pre-Go
// line, the header reads 在做 and the pill is gone. Report: the task posted them and its report
// revises that one card's line. Drives the real client against demo-answered-ask.ts in headless
// Chrome over CDP, at 390 and 1180, zh and en, light and dark; each PNG under 4096 px, into
// .shots/goland/web.
//
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-answered-ask.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "goland", "web");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Demo {
  port: number;
  kill: () => void;
}
/** A port nothing answers on now (another demo's server must never stand in for ours). */
async function freePort(): Promise<number> {
  for (;;) {
    const p = 17000 + Math.floor(Math.random() * 2000);
    try {
      await fetch(`http://127.0.0.1:${p}/health`, { signal: AbortSignal.timeout(250) });
    } catch {
      return p;
    }
  }
}
async function startDemo(lang: "zh" | "en", stage: "before" | "after" | "report", port: number): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), `answered-ask-${lang}-${stage}-`));
  const proc = spawn("bun", ["apps/web/demo-answered-ask.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_ASK_STAGE: stage },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.stdout?.on("data", (d: Buffer) => process.env.ANSWERED_ASK_DEBUG && process.stdout.write(d));
  proc.stderr?.on("data", (d: Buffer) => process.env.ANSWERED_ASK_DEBUG && process.stderr.write(d));
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) {
        if (proc.exitCode !== null) throw new Error(`demo ${lang}/${stage} exited on port ${port} (is another demo running?)`);
        return { port, kill: () => proc.kill("SIGKILL") };
      }
    } catch {
      /* still starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang}/${stage} did not start`);
}

async function shot(w: number, lang: "zh" | "en", dark: boolean, stage: "before" | "after" | "report", demo: Demo) {
  const profile = mkdtempSync(join(tmpdir(), "answered-ask-cdp-"));
  const port = 9700 + Math.floor(Math.random() * 500);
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
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` });
    await sleep(900);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
    // A fresh home's notification ask is onboarding noise here, not the moment being shot.
    await evalJS(`localStorage.setItem("ducter.notify.asked", "1")`);
    await send("Page.reload", { ignoreCache: true });
    await sleep(2800);
    // The moment is in the conversation: its card and the bar's count.
    const ok = await evalJS(`!!document.querySelector(".subject-card") || !!document.querySelector(".conv") || document.body.innerText.length > 0`);
    if (!ok) throw new Error(`the app drew nothing at ${w} ${lang}`);
    await evalJS(`new Promise((ok)=>setTimeout(ok,300))`, true);
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-${w}-${lang}-${dark ? "dark" : "light"}-${stage}.png`;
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

const demos = new Map<string, Demo>();
async function demoFor(lang: "zh" | "en", stage: "before" | "after" | "report") {
  const key = `${lang}/${stage}`;
  let d = demos.get(key);
  if (!d) {
    d = await startDemo(lang, stage, await freePort());
    demos.set(key, d);
  }
  return d;
}
try {
  for (const w of [390, 1180]) {
    for (const lang of ["zh", "en"] as const) {
      for (const dark of [false, true]) {
        for (const stage of ["before", "after", "report"] as const) {
          if (process.env.ANSWERED_ASK_ONLY && process.env.ANSWERED_ASK_ONLY !== stage) continue;
          await shot(w, lang, dark, stage, await demoFor(lang, stage));
        }
      }
    }
  }
} finally {
  for (const d of demos.values()) d.kill();
}
console.log("--- D712 web shots done ---");