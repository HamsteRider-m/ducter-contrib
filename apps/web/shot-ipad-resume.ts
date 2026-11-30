// The iPad's resume, headless (D-PENDING): the faces at the top of the window (the partners' column
// and the conversation's bar) after iOS took the page's process away and the app loaded it again.
// The iPhone/iPad app has no service worker (WKWebView allows one only for app-bound domains), so
// the art comes from WebKit's HTTP cache: Chrome's follows the same Cache-Control rules.
//
// Each run, as the app on an iPad (1180x820 and 820x1180, touch, 2x, the app's user agent and
// window.ducterNative), against the demo home with its partners, through a proxy that is the link:
//   1. prime: the page opens once; the art is stored "a day ago" (Age: 90000 on its responses);
//   2. away: the page's tab and renderer go, as iOS ends the WebContent process;
//   3. back: a new page opens the kept page (the document at once, as the app's
//      returnCacheDataElseLoad does) over a slow link (6 s round trips) or none (no answer);
//   4. frames of the top at 0.1, 0.5, 1.5, 3 and 7 s, each with how many faces at the top drew.
// "before" serves the art with main's header (max-age=86400); "after" with the home's own.
//   bun apps/web/shot-ipad-resume.ts            → .shots/ipad-resume/
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "ipad-resume");
mkdirSync(OUT, { recursive: true });
const CHROME = [process.env.CHROME_PATH, process.env.DUCTER_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p): p is string => !!p && existsSync(p));
if (!CHROME) throw new Error("no Chrome (set DUCTER_CHROME)");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SLOW_MS = 6000;
const OLD_CACHE = "public, max-age=86400"; // main's header for art and fonts, before this change
const UA = "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DucterApp/0.1.127 DucterShape/tablet";
const NATIVE = "window.ducterNative = Object.freeze({platform: 'ios', version: '0.1.127', bundleId: 'co.nowledge.ducter.ios', apnsEnv: 'development', voice: 1});";

async function startDemo(port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "ipad-resume-"));
  const proc = spawn("bun", ["apps/web/demo.ts"], { cwd: ROOT, env: { ...process.env, DUCTER_PORT: String(port), DUCTER_DATA_DIR: dataDir, DEMO_LANG: "zh", DEMO_MEM: "none", DEMO_PARTNERS: "1" }, stdio: ["ignore", "ignore", "ignore"] });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return { port, kill: () => (proc.kill("SIGKILL"), rmSync(dataDir, { recursive: true, force: true })) };
    } catch {}
    await sleep(100);
  }
  proc.kill("SIGKILL");
  throw new Error("demo did not start");
}

type Cdp = { send: (m: string, p?: Record<string, unknown>) => Promise<any>; on: (f: (m: any) => void) => void; close: () => void };
async function attach(wsUrl: string): Promise<Cdp> {
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("ws")))));
  let id = 0;
  const waiters = new Map<number, (v: any) => void>();
  const events: ((m: any) => void)[] = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    if (m.id && waiters.has(m.id)) (waiters.get(m.id)!(m.error ? { __error: m.error } : m.result), waiters.delete(m.id));
    else for (const f of events) f(m);
  };
  return {
    send: (method, params = {}) =>
      new Promise((ok, bad) => {
        const n = ++id;
        waiters.set(n, (v) => (v && v.__error ? bad(new Error(`${method}: ${JSON.stringify(v.__error)}`)) : ok(v)));
        ws.send(JSON.stringify({ id: n, method, params }));
      }),
    on: (f) => events.push(f),
    close: () => ws.close(),
  };
}

async function page(dport: number): Promise<Cdp & { id: string }> {
  const t = (await (await fetch(`http://127.0.0.1:${dport}/json/new?about:blank`, { method: "PUT" })).json()) as { webSocketDebuggerUrl: string; id: string };
  return { ...(await attach(t.webSocketDebuggerUrl)), id: t.id };
}

async function setUp(p: Cdp, w: number, h: number) {
  await p.send("Page.enable");
  await p.send("Runtime.enable");
  await p.send("Network.enable");
  await p.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await p.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await p.send("Emulation.setUserAgentOverride", { userAgent: UA });
  await p.send("Page.addScriptToEvaluateOnNewDocument", { source: NATIVE });
}
const js = async (p: Cdp, expression: string) => (await p.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;

/** Every face drawn in the top band (the partners' rows and the bar), and whether each has its picture. */
const FACES = `(() => { const out = []; for (const i of document.querySelectorAll("#app img")) { const b = i.getBoundingClientRect(); if (b.top > 200 || b.width < 4) continue; const o = +getComputedStyle(i).opacity; if (o < 0.5) continue; out.push({ src: i.getAttribute("src"), drawn: i.complete && i.naturalWidth > 0 }); } return out; })()`;

/**
 * The link between the iPad and its home, as a proxy in front of the demo: it stamps the art as
 * stored a day ago (Age: 90000; before: with main's header), and on the way back it hands the
 * page itself over at once (the app's returnCacheDataElseLoad) while everything else that reaches
 * the network waits SLOW_MS (a link still waking) or fails (none). The HTTP cache answers the rest.
 */
function link(upstream: number, before: boolean) {
  const st = { mode: "prime" as "prime" | "slow" | "offline", html: "", toNet: [] as string[] };
  const stamp = (path: string, res: Response) => {
    if (!/^\/app\/(art|fonts)\//.test(path)) return res;
    const h = new Headers(res.headers);
    if (before) h.set("cache-control", OLD_CACHE);
    h.set("age", "90000");
    return new Response(res.body, { status: res.status, headers: h });
  };
  const server = Bun.serve<{ up?: WebSocket; queue: (string | ArrayBuffer | Uint8Array)[]; path: string }, unknown>({
    port: 0,
    async fetch(req, srv) {
      const u = new URL(req.url);
      if (st.mode !== "prime" && u.pathname === "/app" && st.html) return new Response(st.html, { headers: { "content-type": "text/html; charset=utf-8" } });
      if (st.mode !== "prime") {
        st.toNet.push(u.pathname);
      } else if (process.env.IR_DEBUG && u.pathname.startsWith("/app/art")) console.error(`prime ${u.pathname} ${req.headers.get("if-none-match") ?? ""}`);
      if (st.mode !== "prime") {
        // No link: nothing comes back (a route that is gone answers nothing; a 503 would be an answer).
        if (st.mode === "offline") return new Promise<Response>(() => {});
        await sleep(SLOW_MS);
      }
      if (req.headers.get("upgrade") === "websocket") {
        return srv.upgrade(req, { data: { queue: [], path: u.pathname + u.search }, headers: req.headers.get("sec-websocket-protocol") ? { "sec-websocket-protocol": "ducter" } : undefined }) ? undefined : new Response("no", { status: 400 });
      }
      const res = await fetch(`http://127.0.0.1:${upstream}${u.pathname}${u.search}`, { method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(), redirect: "manual" });
      return stamp(u.pathname, res);
    },
    websocket: {
      open(ws) {
        const up = new WebSocket(`ws://127.0.0.1:${upstream}${ws.data.path}`);
        ws.data.up = up;
        up.binaryType = "arraybuffer";
        up.onopen = () => {
          for (const m of ws.data.queue.splice(0)) up.send(m);
        };
        up.onmessage = (e) => ws.send(e.data as string);
        up.onclose = () => ws.close();
      },
      message(ws, m) {
        const up = ws.data.up;
        if (up && up.readyState === WebSocket.OPEN) up.send(m);
        else ws.data.queue.push(m);
      },
      close(ws) {
        ws.data.up?.close();
      },
    },
  });
  return { port: server.port, st, stop: () => server.stop(true) };
}

async function run(home: number, w: number, h: number, mode: "slow" | "offline", before: boolean) {
  const tag = `${w}x${h}-${mode}-${before ? "before" : "after"}`;
  const say = (m: string) => process.env.IR_DEBUG && console.error(`[${tag}] ${m}`);
  const net = link(home, before);
  const port = net.port;
  const profile = mkdtempSync(join(tmpdir(), "ipad-resume-cdp-"));
  const dport = 9200 + Math.floor(Math.random() * 600);
  const chrome = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${dport}`, "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${dport}/json/version`)).ok) break;
    } catch {}
    await sleep(100);
  }
  try {
    // 1. prime: the page opens once and keeps its screen; the art is stored "a day ago".
    const a = await page(dport);
    await setUp(a, w, h);
    await a.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` });
    for (let i = 0; i < 60; i++) {
      await sleep(200);
      if (await js(a, `!!document.querySelector(".pane.partners .pl-row") && !!document.querySelector(".scroll .bubble")`)) break;
    }
    await sleep(2500); // the kept screen is written (D209) and every face loaded
    net.st.html = await (await fetch(`http://127.0.0.1:${port}/app`)).text();
    // 2. away: the tab and its renderer go, as iOS ends the WebContent process (the disk cache stays).
    a.close();
    for (const t of (await (await fetch(`http://127.0.0.1:${dport}/json/list`)).json()) as { id: string; type: string }[]) if (t.type === "page") await fetch(`http://127.0.0.1:${dport}/json/close/${t.id}`);
    await sleep(1000);
    // 3. back, over a slow link or none.
    net.st.mode = mode;
    const b = await page(dport);
    await setUp(b, w, h);
    say("back");
    if (process.env.IR_DEBUG) b.on((m) => { if (m.method === "Network.responseReceived" && m.params.response.url.includes("/art/")) say(`got ${m.params.response.url.split("/art/")[1]} ${m.params.response.status} disk=${m.params.response.fromDiskCache} mem=${m.params.response.fromMemoryCache ?? ""} cc=${m.params.response.headers["cache-control"] ?? m.params.response.headers["Cache-Control"]} age=${m.params.response.headers.age}`); if (m.method === "Network.loadingFailed") say(`failed ${m.params.errorText}`); if (m.method === "Network.requestServedFromCache") say(`cache ${m.params.requestId}`); });
    const t0 = Date.now();
    await b.send("Page.navigate", { url: `http://127.0.0.1:${port}/app` });
    const frames: Record<string, unknown> = {};
    for (const at of [100, 500, 1500, 3000, 7000]) {
      while (Date.now() - t0 < at) await sleep(20);
      const faces = ((await js(b, FACES)) ?? []) as { src: string; drawn: boolean }[];
      frames[at] = { faces: faces.length, drawn: faces.filter((x) => x.drawn).length };
      const png = await b.send("Page.captureScreenshot", { format: "png", fromSurface: true, clip: { x: 0, y: 0, width: w, height: 200, scale: 1 } });
      writeFileSync(join(OUT, `${tag}-${String(at).padStart(4, "0")}ms.png`), Buffer.from(png.data, "base64"));
    }
    b.close();
    const art = net.st.toNet.filter((p) => p.startsWith("/app/art/"));
    say(`art asked of the home: ${art.join(" ")}`);
    const firstAllDrawnMs = Object.entries(frames).find(([, f]) => (f as { faces: number; drawn: number }).faces > 0 && (f as { faces: number; drawn: number }).faces === (f as { faces: number; drawn: number }).drawn)?.[0];
    return { tag, firstFrameAllFacesDrawnMs: firstAllDrawnMs ? Number(firstAllDrawnMs) : null, artAskedOfHome: art.length, frames };
  } finally {
    chrome.kill("SIGKILL");
    net.stop();
    rmSync(profile, { recursive: true, force: true });
  }
}

const demo = await startDemo(7983);
const report: unknown[] = [];
const only = process.env.IR_ONLY; // e.g. "1180x820-slow"
try {
  for (const [w, h] of [
    [1180, 820],
    [820, 1180],
  ] as const)
    for (const link of ["slow", "offline"] as const)
      for (const before of [true, false]) {
        if (only && !`${w}x${h}-${link}`.startsWith(only)) continue;
        const r = await run(demo.port, w, h, link, before);
        console.log(JSON.stringify(r));
        report.push(r);
      }
} finally {
  demo.kill();
}
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
