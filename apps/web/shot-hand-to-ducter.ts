// D-PENDING: 交给 Ducter / Hand it to Ducter on the web. The partner's card for a conversation still
// open in its terminal (ask), the wait on Tasks after Go (card), the one line once it closed and
// goes on (taken), and Past tasks' card offering 等你在那边退出就接上 then saying it waits (past,
// past-wait). Drives the real client against demo-hand-to-ducter.ts in headless Chrome over CDP, at
// 390 and 1280, zh and en, light and dark, into .shots/hand-to-ducter/web.
//
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-hand-to-ducter.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "hand-to-ducter", "web");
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
async function startDemo(lang: "zh" | "en", stage: Stage, port: number): Promise<Demo> {
  const dataDir = mkdtempSync(join(tmpdir(), `hand-${lang}-${stage}-`));
  const proc = spawn("bun", ["apps/web/demo-hand-to-ducter.ts"], {
    cwd: ROOT,
    env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_STAGE: stage === "past-wait" ? "past" : stage },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.stdout?.on("data", (d: Buffer) => process.env.HAND_DEBUG && process.stdout.write(d));
  proc.stderr?.on("data", (d: Buffer) => process.env.HAND_DEBUG && process.stderr.write(d));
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

async function shot(w: number, lang: "zh" | "en", dark: boolean, stage: Stage, demo: Demo) {
  const profile = mkdtempSync(join(tmpdir(), "hand-cdp-"));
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
    const past = stage === "past" || stage === "past-wait";
    await send("Page.navigate", { url: `http://127.0.0.1:${demo.port}/app` });
    await sleep(900);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
    // A fresh home's notification ask is onboarding noise here, not the moment being shot.
    await evalJS(`localStorage.setItem("ducter.notify.asked", "1")`);
    await send("Page.reload", { ignoreCache: true });
    await sleep(2500);
    if (past) await evalJS(`location.hash = "#past"`);
    await sleep(2800);
    if (past) {
      // The lead conversation's 接着做: refused as still open, so its card offers the wait.
      const click = `(() => { const c = [...document.querySelectorAll(".pcard.out")].find((x) => (x.getAttribute("data-id") || "").includes("7c1b2e44")); const b = c && c.querySelector(".pacts button"); if (b) b.click(); return !!b; })()`;
      if (!(await evalJS(click))) throw new Error("no lead card in Past tasks");
      await sleep(900);
      if (stage === "past-wait") {
        await evalJS(click);
        await sleep(900);
      }
    }
    await sleep(400);
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-${stage}-${w}-${lang}-${dark ? "dark" : "light"}.png`;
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

type Stage = "ask" | "card" | "taken" | "past" | "past-wait";
const demos = new Map<string, Demo>();
async function demoFor(lang: "zh" | "en", stage: Stage) {
  const key = `${lang}/${stage}`;
  let d = demos.get(key);
  if (!d) {
    d = await startDemo(lang, stage, await freePort());
    demos.set(key, d);
  }
  return d;
}
const only = process.env.HAND_ONLY?.split(",");
try {
  for (const stage of ["ask", "card", "taken", "past", "past-wait"] as const) {
    if (only && !only.includes(stage)) continue;
    for (const w of [390, 1280]) {
      for (const lang of ["zh", "en"] as const) {
        for (const dark of [false, true]) {
          // A tap in Past tasks changes the demo's state: each such shot gets its own demo.
          if (stage.startsWith("past")) demos.get(`${lang}/${stage}`)?.kill(), demos.delete(`${lang}/${stage}`);
          await shot(w, lang, dark, stage, await demoFor(lang, stage));
        }
      }
    }
  }
} finally {
  for (const d of demos.values()) d.kill();
}
console.log("--- hand-to-ducter web shots done ---");
