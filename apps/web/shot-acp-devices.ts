// D-PENDING: a computer's own ACP agents on the web: Your devices › this computer › 再登录一个 with
// the ACP part (three found; none found; by its command), an added agent's tile and its panel (D763's
// sheet in the panel's look, then on), and Plugins without an ACP shelf. Web at 390 and 1280, zh and
// en, light and dark, into .shots/acp-devices/web. Drives demo-acp-devices.ts in headless Chrome.
//
//   DUCTER_CHROME=/path/to/chrome bun apps/web/shot-acp-devices.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = process.env.DUCTER_SHOTS_DIR ? join(process.env.DUCTER_SHOTS_DIR, "acp-devices", "web") : join(ROOT, ".shots", "acp-devices", "web");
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

/** Which demo each state needs: what is found, and whether Gemini CLI is already added (off or on). */
const DEMO: Record<string, { found?: "none"; added?: "off" | "on" }> = {
  found: {},
  none: { found: "none" },
  typed: {},
  sheet: { added: "off" },
  on: { added: "on" },
  plugins: {},
};

async function startDemo(lang: "zh" | "en", port: number, state: string) {
  const dataDir = mkdtempSync(join(tmpdir(), `acp-dev-${lang}-`));
  const d = DEMO[state] ?? {};
  const proc = spawn("bun", ["apps/web/demo-acp-devices.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: lang, DEMO_ACP_FOUND: d.found ?? "", DEMO_ACP_ADDED: d.added ?? "" }, stdio: ["ignore", "pipe", "pipe"] });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => (proc.kill("SIGKILL"), rmSync(dataDir, { recursive: true, force: true })) };
    } catch {
      /* starting */
    }
    await sleep(120);
  }
  proc.kill("SIGKILL");
  throw new Error(`demo ${lang} did not start`);
}

async function shot(w: number, lang: "zh" | "en", dark: boolean, demo: { port: number }, state: string) {
  const profile = mkdtempSync(join(tmpdir(), "acpdev-cdp-"));
  const port = 9720 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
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
    const evalJS = async (expression: string) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    const base = `http://127.0.0.1:${demo.port}/app`;
    await send("Page.navigate", { url: base });
    await sleep(700);
    await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.notify.asked","1")`);
    await send("Page.navigate", { url: "about:blank" });
    await sleep(150);
    await send("Page.navigate", { url: `${base}#settings=${state === "plugins" ? "plugins" : "devices"}` });
    await sleep(2600);
    const zh = lang === "zh";
    const click = (sel: string, needle = "") =>
      evalJS(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => !${JSON.stringify(needle)} || (x.innerText||"").includes(${JSON.stringify(needle)}) || (x.getAttribute("aria-label")||"").includes(${JSON.stringify(needle)})); if (!b) return false; b.click(); return true; })()`);
    if (state !== "plugins") {
      // Your devices › this computer (the home's own row opens its card).
      if (!(await evalJS(`!!document.querySelector(".dc-tray")`))) {
        const ok = await click("button, [role=button]", zh ? "我在这台上运行" : "I run here");
        if (!ok) console.log(`[${state}] no home row`);
        await sleep(1200);
      }
      if (state === "sheet" || state === "on") {
        await click(".coin-tile", "Gemini CLI");
      } else {
        await click(".coin-tile.socket");
        await sleep(900);
        if (state === "typed") {
          await click(".acp-part button", zh ? "用命令添加" : "Add by its command");
          await sleep(300);
          await evalJS(`(() => { const set = (l, v) => { const i = document.querySelector('.acp-typed input[aria-label="' + l + '"]'); if (!i) return; i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }; set(${JSON.stringify(zh ? "名字" : "Name")}, "Kestrel"); set(${JSON.stringify(zh ? "命令" : "Command")}, "kestrel --acp"); })()`);
        }
      }
      await sleep(900);
      await evalJS(`document.querySelector(".dc-detail")?.scrollIntoView({ block: ${JSON.stringify(w < 500 ? "start" : "center")} })`);
    }
    if (process.env.PROBE) console.log(JSON.stringify(await evalJS(process.env.PROBE)));
    await sleep(Number(process.env.SETTLE_MS ?? 1200));
    const png = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `web-acpdev-${state}-${w}-${lang}-${dark ? "dark" : "light"}.png`;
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

// Each state on a fresh demo: an Add changes the home, and the next shot must not see it.
const states = (process.env.STATES ?? "found,none,typed,sheet,on,plugins").split(",");
const widths = (process.env.WIDTHS ?? "390,1280").split(",").map(Number);
const langs = (process.env.LANGS ?? "zh,en").split(",") as ("zh" | "en")[];
const modes = (process.env.MODES ?? "light,dark").split(",");
for (const state of states)
  for (const lang of langs) {
    const demo = await startDemo(lang, await freePort(), state);
    try {
      for (const w of widths) for (const m of modes) await shot(w, lang, m === "dark", demo, state);
    } finally {
      demo.kill();
    }
  }
console.log("--- acp devices web shots done ---");
