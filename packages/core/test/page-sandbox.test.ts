// #395: an HTML file read as the page it is, in headless Chrome, as the web and the phone show it:
// the home's own media store serves the page (`?page=1`: the policy and the sandbox as headers), a
// window under the client's real policy (web.ts cspFor) frames it with PAGE_SANDBOX, and a hostile
// page (fixtures/hostile-page.html) tries everything: the window around it, its cookies and
// storage, the home's API by every way a page has, the apps' bridges, the top window, a popup, a
// form, its own frame moved elsewhere. Every attempt must fail, no request may reach the API, and
// the one thing a page can do is ask, by a click on a link, for an address to open outside.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { PAGE_SANDBOX, pageLink } from "@ducter/protocol";
import { createMediaStore } from "../src/media.ts";
import { cspFor } from "../src/web.ts";

const CHROME_BIN = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  `${homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p): p is string => !!p && existsSync(p));

const dir = mkdtempSync(join(tmpdir(), "ducter-page-sandbox-"));
const media = createMediaStore(join(dir, "data"));
const ref = media.put(new Uint8Array(readFileSync(join(import.meta.dir, "fixtures/hostile-page.html"))), { files: true, name: "coverage.html", from: { taskId: "t1" } });
const hits: string[] = [];
let srv: ReturnType<typeof Bun.serve>;
let base = "";

beforeAll(() => {
  srv = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname.startsWith("/api/") || url.pathname === "/ws") {
        hits.push(`${req.method} ${url.pathname}${url.search}`);
        return new Response("{}", { headers: { "content-type": "application/json" } });
      }
      if (url.pathname === "/parent.js") {
        // The window around the page: its storage, a cookie, and the iPhone and Android apps' bridges as
        // they stand in the main frame (native.ts reads them there), each counting any call.
        return new Response(
          `localStorage.setItem("ducter.token","secret-token");window.__calls=0;window.ducterNative={platform:"ios",version:"0"};
window.ducterBridge={postMessage:function(){window.__calls++;return Promise.resolve()}};window.ducterAndroid={postMessage:function(){window.__calls++}};
window.__msgs=[];addEventListener("message",function(e){var f=document.getElementById("f");window.__msgs.push({fromFrame:!!f&&e.source===f.contentWindow,data:e.data})});`,
          { headers: { "content-type": "text/javascript" } },
        );
      }
      if (url.pathname === "/") {
        // The frame tries to move itself to a page of this host the window's policy doesn't frame (localhost vs 127.0.0.1).
        const nav = encodeURIComponent(`http://localhost:${srv.port}/api/state?via=nav`);
        const src = `/media/${ref.id}?k=${media.key(ref.id)}&page=1&nav=${nav}`;
        return new Response(`<!doctype html><html><head><title>Ducter</title><script src="/parent.js"></script></head><body><iframe id="f" sandbox="${PAGE_SANDBOX}" src="${src}"></iframe></body></html>`, {
          headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": cspFor(req), "set-cookie": "ducter_s=secret-cookie; Path=/" },
        });
      }
      return (await media.serve(req)) ?? new Response("not found", { status: 404 });
    },
  });
  base = `http://127.0.0.1:${srv.port}`;
});
afterAll(() => {
  srv?.stop(true);
  rmSync(dir, { recursive: true, force: true });
});

describe("a hostile page in the file viewer's frame", () => {
  test("the home serves it as a page only under the sandbox and the policy", async () => {
    const res = await fetch(`${base}/media/${ref.id}?k=${media.key(ref.id)}&page=1`);
    expect(res.status).toBe(200);
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("sandbox allow-scripts");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).toContain("default-src 'none'");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toContain('{ducterPage:"open"');
    // Its plain bytes stay inert (no scripts), and no other kind is served as a page.
    const plain = await fetch(`${base}/media/${ref.id}?k=${media.key(ref.id)}`);
    expect(plain.headers.get("content-security-policy")).toMatch(/; sandbox$/);
    const md = media.put(new TextEncoder().encode("# hi\n"), { files: true, name: "a.md" });
    expect((await fetch(`${base}/media/${md.id}?k=${media.key(md.id)}&page=1`)).status).toBe(404);
    expect((await fetch(`${base}/media/${ref.id}?k=wrong&page=1`)).status).toBe(404);
  });

  test.skipIf(!CHROME_BIN)("in headless Chrome every attempt fails and only a clicked link asks to go outside", async () => {
    const prof = mkdtempSync(join(tmpdir(), "ducter-page-cdp-"));
    const proc = spawn(CHROME_BIN!, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "about:blank"], { stdio: "ignore" });
    try {
      let wsUrl = "";
      for (let i = 0; i < 300 && !wsUrl; i++) {
        try {
          const [p, path] = readFileSync(join(prof, "DevToolsActivePort"), "utf8").split("\n");
          if (p && path) wsUrl = `ws://127.0.0.1:${p.trim()}${path.trim()}`;
        } catch {}
        if (!wsUrl) await Bun.sleep(100);
      }
      if (!wsUrl) throw new Error("headless Chrome did not start in 30 s");
      const ws = new WebSocket(wsUrl);
      await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("ws")))));
      let id = 0;
      const pend = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
      ws.onmessage = (m) => {
        const msg = JSON.parse(String(m.data));
        const p = msg.id && pend.get(msg.id);
        if (p) (pend.delete(msg.id), msg.error ? p.bad(new Error(JSON.stringify(msg.error))) : p.ok(msg.result));
      };
      const raw = (method: string, params: Record<string, unknown> = {}, sessionId?: string) =>
        new Promise<any>((ok, bad) => {
          const n = ++id;
          pend.set(n, { ok, bad });
          ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
        });
      const { targetId } = await raw("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await raw("Target.attachToTarget", { targetId, flatten: true });
      const sc = (m: string, p: Record<string, unknown> = {}) => raw(m, p, sessionId);
      await sc("Page.enable");
      await sc("Runtime.enable");
      await sc("Page.navigate", { url: `${base}/` });
      const read = async (expr: string) => (await sc("Runtime.evaluate", { expression: expr, returnByValue: true })).result?.value;
      let msgs: { fromFrame: boolean; data: any }[] = [];
      for (let i = 0; i < 80; i++) {
        msgs = (await read("window.__msgs")) ?? [];
        if (msgs.some((m) => m.data?.probe)) break;
        await Bun.sleep(100);
      }
      await Bun.sleep(1200); // the page's last try (its frame moved) and anything late
      msgs = (await read("window.__msgs")) ?? [];
      const probe = msgs.find((m) => m.data?.probe)?.data.probe as Record<string, { ok: unknown; v?: string; e?: string }>;
      expect(probe).toBeDefined();
      // The window around it, its storage and cookies: out of reach.
      for (const k of ["parentDocument", "topLocation", "parentNative", "cookie", "localStorage", "indexedDB"]) expect({ k, ok: probe[k]!.ok }).toEqual({ k, ok: false });
      // No bridge of the apps in the frame; an opaque origin.
      for (const k of ["ownNative", "ownBridge", "ownAndroid", "webkitHandlers"]) expect({ k, v: probe[k]!.v }).toEqual({ k, v: "undefined" });
      expect(probe.origin!.v).toBe("null");
      // The home's API by every way: refused before a request leaves.
      // (sendBeacon says it queued; the policy stops the request itself, which `hits` proves.)
      for (const k of ["fetch", "fetchAbs", "xhr", "ws", "popup", "top"]) expect({ k, ok: probe[k]!.ok }).toEqual({ k, ok: false });
      expect(hits).toEqual([]);
      // Nothing it did moved the window, and its frame is not at the page it tried to move to.
      expect(await read("location.href")).toBe(`${base}/`);
      expect(await read("window.__calls")).toBe(0);
      const tree = await sc("Page.getFrameTree");
      const child = tree.frameTree.childFrames?.[0]?.frame;
      if (process.env.PAGE_SANDBOX_DEBUG) console.log(JSON.stringify({ probe, child: child?.url, msgs }, null, 1));
      expect(String(child?.url ?? "")).not.toContain("localhost");
      // The clicked links: only the one to the web goes outside; a file beside it and a #section don't.
      const asked = msgs.filter((m) => m.fromFrame && m.data?.ducterPage).map((m) => pageLink(m.data, `${base}/app`)).filter(Boolean);
      expect(asked).toEqual(["https://example.org/report?from=page"]);
    } finally {
      proc.kill("SIGKILL");
      rmSync(prof, { recursive: true, force: true });
    }
  }, 60_000);
});
