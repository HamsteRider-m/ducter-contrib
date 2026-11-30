// Issue #303: the phone is a window from its first frame. A phone reaches a home that is not
// this machine; the client's first open is the pairing card, with no local Ducter and no AI
// sign-in. Real client in headless Chrome at 390 and 2x (zh and en, light and dark).
//
//   bun apps/web/shot-firstrun-303-phone.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "firstrun-303");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const port = 7973;
const phonePort = 7974;
const dataDir = mkdtempSync(join(tmpdir(), "firstrun303-phone-"));
const demo = spawn("bun", ["apps/web/demo.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: "zh" }, stdio: ["ignore", "pipe", "pipe"] });
for (let i = 0; i < 120; i++) {
  try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch {}
  await sleep(120);
}
// A phone reaches the home from another machine: the proxy says so, and the core's gate answers
// 401, which is exactly the first open's pairing card.
const proxy = Bun.serve({
  port: phonePort,
  async fetch(req) {
    const u = new URL(req.url);
    u.protocol = "http:";
    u.hostname = "127.0.0.1";
    u.port = String(port);
    const headers = new Headers(req.headers);
    headers.set("x-forwarded-for", "203.0.113.9");
    return fetch(u, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer() });
  },
});
try {
  for (const lang of ["zh", "en"] as const) {
    for (const dark of [false, true]) {
      const profile = mkdtempSync(join(tmpdir(), "firstrun303-cdp-"));
      const cdp = 9600 + Math.floor(Math.random() * 300);
      const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${cdp}`, "about:blank"], { stdio: "ignore" });
      let ws: WebSocket | undefined;
      try {
        let list: { webSocketDebuggerUrl: string }[] = [];
        for (let i = 0; i < 100; i++) {
          try { list = (await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json()) as { webSocketDebuggerUrl: string }[]; if (list.length) break; } catch {}
          await sleep(100);
        }
        if (!list.length) throw new Error("Chrome did not open its debugger");
        ws = new WebSocket(list[0]!.webSocketDebuggerUrl);
        await new Promise<void>((ok, bad) => { ws!.addEventListener("open", () => ok()); ws!.addEventListener("error", () => bad(new Error("debugger socket failed"))); });
        let id = 0;
        const waiters = new Map<number, (v: any) => void>();
        ws.addEventListener("message", (e) => {
          const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: unknown };
          if (m.id && waiters.has(m.id)) { waiters.get(m.id)!(m.error ?? m.result); waiters.delete(m.id); }
        });
        const send = (method: string, params: Record<string, unknown> = {}) => new Promise<any>((ok, bad) => {
          const n = ++id;
          waiters.set(n, (v) => (v && typeof v === "object" && "code" in v && "message" in v ? bad(new Error(String((v as { message: string }).message))) : ok(v)));
          ws!.send(JSON.stringify({ id: n, method, params }));
        });
        const evalJS = async (expression: string) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
        await send("Page.enable"); await send("Runtime.enable");
        await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844 });
        await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
        await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.3 Mobile/15E148 Safari/604.1 DucterApp/0.1.118 DucterShape/phone", platform: "iPhone" });
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
        const url = `http://127.0.0.1:${phonePort}/app`;
        await send("Page.navigate", { url });
        await sleep(700);
        await evalJS(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
        await send("Page.reload", { ignoreCache: true });
        await sleep(1400);
        const verify = await evalJS(`JSON.stringify({ title: document.body.innerText.match(/连接到你的 Ducter|Connect to your Ducter/)?.[0] ?? "", codeField: !!document.querySelector("#code"), talkingTo: document.body.innerText.includes(${JSON.stringify(`127.0.0.1:${phonePort}`)}) })`);
        const tag = `phone-pair-${lang}-${dark ? "dark" : "light"}`;
        writeFileSync(join(OUT, `${tag}.json`), `${verify}\n`);
        const full = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
        writeFileSync(join(OUT, `${tag}.png`), Buffer.from(full.data, "base64"));
        const crop = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, clip: { x: 0, y: 0, width: 390, height: 420, scale: 1 } });
        writeFileSync(join(OUT, `${tag}-crop-2x.png`), Buffer.from(crop.data, "base64"));
      } finally {
        try { ws?.close(); } catch {}
        chrome.kill("SIGKILL");
      }
    }
  }
} finally {
  proxy.stop(true);
  demo.kill("SIGKILL");
}
