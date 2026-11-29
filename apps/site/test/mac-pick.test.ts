// D688: /download and /start both offer the two Mac builds, and the matching one leads when the
// browser can tell the CPU. This runs the built pages in Chrome with a faked navigator.userAgentData:
// Intel gets "Download for Intel" first and primary, Apple silicon gets the arm64 one, and an
// unknown browser keeps both (arm64 first by markup). No network: the pages come from dist.
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SITE = join(import.meta.dir, "..");
const DIST = join(SITE, "dist");
const CHROME = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const ready = Boolean(CHROME) && existsSync(join(DIST, "download.html")) && existsSync(join(DIST, "start.html"));

const FALLBACK = '<span class="dl-meta">The Intel build ships with the next release.</span>';
const INTEL = '<a class="btn secondary md" href="https://example.invalid/Ducter-x64.dmg" data-asset="dmgIntel" data-arch="intel">Download for Intel</a>';

/** The release the site was built from may predate the x64 asset; the page's fallback is the fixture. */
function fixture(page: "download.html" | "start.html"): string {
  const html = readFileSync(join(DIST, page), "utf8");
  return html.includes('data-asset="dmgIntel"') ? html : html.split(FALLBACK).join(INTEL);
}

async function cdp(port: number): Promise<string> {
  for (let i = 0; i < 100; i++) {
    try {
      const v = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl: string };
      if (v.webSocketDebuggerUrl) return v.webSocketDebuggerUrl;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error("Chrome's debugging port never answered");
}

type Group = { first: string | null; firstSecondary: boolean; all: string[] };

async function groupsFor(chrome: string, base: string, page: "download.html" | "start.html", arch: "intel" | "arm" | "unknown"): Promise<Group[]> {
  const dir = mkdtempSync(join(tmpdir(), "ducter-mac-pick-"));
  const port = 9900 + Math.floor(Math.random() * 300);
  const proc = spawn(chrome, [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-crash-reporter", "--no-first-run",
    "--no-default-browser-check", "--hide-scrollbars", `--remote-debugging-port=${port}`,
    `--user-data-dir=${join(dir, "profile")}`, "about:blank",
  ], { stdio: "ignore" });
  try {
    const ws = new WebSocket(await cdp(port));
    await new Promise<void>((ok, bad) => ((ws.onopen = () => ok()), (ws.onerror = () => bad(new Error("ws")))));
    let id = 0;
    const pend = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
    ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data));
      if (msg.id && pend.has(msg.id)) {
        const p = pend.get(msg.id)!;
        pend.delete(msg.id);
        msg.error ? p.bad(new Error(JSON.stringify(msg.error))) : p.ok(msg.result);
      }
    };
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<any>((ok, bad) => {
        const n = ++id;
        pend.set(n, { ok, bad });
        ws.send(JSON.stringify({ id: n, method, params }));
      });
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const sc = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<any>((ok, bad) => {
        const n = ++id;
        pend.set(n, { ok, bad });
        ws.send(JSON.stringify({ id: n, method, params, sessionId }));
      });
    await sc("Page.enable");
    await sc("Runtime.enable");
    const fake =
      arch === "unknown"
        ? 'Object.defineProperty(navigator, "userAgentData", { configurable: true, get: () => ({ platform: "macOS" }) });'
        : `Object.defineProperty(navigator, "userAgentData", { configurable: true, get: () => ({ platform: "macOS", getHighEntropyValues: async () => ({ architecture: "${arch === "intel" ? "x86" : "arm"}" }) }) });`;
    await sc("Page.addScriptToEvaluateOnNewDocument", { source: fake });
    await sc("Page.navigate", { url: `${base}/fixture/${page}` });
    await Bun.sleep(1200);
    const r = await sc("Runtime.evaluate", {
      expression: `JSON.stringify([...document.querySelectorAll("[data-mac-acts]")].map((a) => ({ first: a.querySelector("[data-arch]")?.getAttribute("data-arch") ?? null, firstSecondary: a.querySelector("[data-arch]")?.classList.contains("secondary") ?? false, all: [...a.querySelectorAll("[data-arch]")].map((b) => b.getAttribute("data-arch")) })))`,
      returnByValue: true,
    });
    await send("Target.closeTarget", { targetId });
    ws.close();
    return JSON.parse(String(r.result?.value ?? "[]")) as Group[];
  } finally {
    proc.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
}

describe.skipIf(!ready)("the Mac CPU pick on /download and /start", () => {
  test("both pages use the one shared module, not a copy", () => {
    const download = readFileSync(join(SITE, "src/scripts/download.ts"), "utf8");
    const start = readFileSync(join(SITE, "src/scripts/start.ts"), "utf8");
    expect(download).toContain('from "./mac-pick"');
    expect(start).toContain('from "./mac-pick"');
    expect(download).not.toContain("function macArch");
    expect(download).not.toContain("function leadWith");
  });

  test("Intel leads on both pages; Apple silicon leads on both; unknown keeps both", async () => {
    // A build that couldn't reach the release (offline, rate-limited) has no Mac download at all,
    // only the releases link; there is nothing to order, so the pick is not under test there.
    if (!["download.html", "start.html"].every((p) => readFileSync(join(DIST, p), "utf8").includes('data-arch="arm"'))) return;
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        const path = new URL(req.url).pathname;
        if (path === "/fixture/download.html" || path === "/fixture/start.html") {
          return new Response(fixture(path.endsWith("start.html") ? "start.html" : "download.html"), { headers: { "content-type": "text/html; charset=utf-8" } });
        }
        const rel = path.replace(/^\/+/, "");
        const file = Bun.file(join(DIST, rel));
        if (!file.size) return new Response("not found", { status: 404 });
        const type = rel.endsWith(".js") ? "text/javascript" : rel.endsWith(".css") ? "text/css" : rel.endsWith(".html") ? "text/html" : undefined;
        return new Response(file, type ? { headers: { "content-type": type } } : undefined);
      },
    });
    try {
      const base = `http://127.0.0.1:${server.port}`;
      const cases: { page: "download.html" | "start.html"; n: number }[] = [
        { page: "download.html", n: 2 }, // the top pick and the Mac home card
        { page: "start.html", n: 1 }, // the Mac step
      ];
      for (const c of cases) {
        for (const arch of ["intel", "arm", "unknown"] as const) {
          const groups = await groupsFor(CHROME!, base, c.page, arch);
          expect(groups, `${c.page} ${arch} groups`).toHaveLength(c.n);
          for (const g of groups) {
            expect(g.all, `${c.page} ${arch} keeps both`).toEqual(expect.arrayContaining(["arm", "intel"]));
            if (arch === "intel") {
              expect(g.first, `${c.page} intel first`).toBe("intel");
              expect(g.firstSecondary, `${c.page} intel primary`).toBe(false);
            } else if (arch === "arm") {
              expect(g.first, `${c.page} arm first`).toBe("arm");
              expect(g.firstSecondary, `${c.page} arm primary`).toBe(false);
            } else {
              // No CPU: the markup's order stays, both links stay.
              expect(g.first, `${c.page} unknown first`).toBe("arm");
              expect(g.firstSecondary, `${c.page} unknown remembers the secondary`).toBe(false);
            }
          }
        }
      }
    } finally {
      server.stop(true);
    }
  }, 90_000);
});
