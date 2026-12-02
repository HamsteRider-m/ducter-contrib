import { afterEach, describe, expect, test } from "bun:test";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";
import { DUCTER_VERSION } from "@ducter/protocol/src/version.ts";
import { PARTNER_FIGURES, PARTNER_LOOKS } from "@ducter/protocol/src/partners.ts";

const stops: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of stops.splice(0).reverse()) await f();
});

function boot(o: Parameters<typeof startCore>[0] = {}): Core {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, ...o });
  stops.push(t.cleanup, () => core.stop());
  return core;
}
// A reverse proxy on the same box (Caddy): loopback peer, but X-Forwarded-For says it's relayed.
const REMOTE = { "x-forwarded-for": "203.0.113.9" };

/** A browser-style socket: the token rides as a subprotocol, never as a header. */
function wsOpen(url: string, protocols: string[] | undefined, headers: Record<string, string> = {}): Promise<{ ok: boolean; ws?: WebSocket; welcome?: any }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url, { protocols, headers } as any);
    const timer = setTimeout(() => resolve({ ok: false }), 2000);
    ws.onopen = () => ws.send(JSON.stringify({ t: "hello" }));
    ws.onmessage = (m) => {
      const f = JSON.parse(String(m.data));
      if (f.t === "welcome") clearTimeout(timer), resolve({ ok: true, ws, welcome: f });
    };
    ws.onerror = () => (clearTimeout(timer), resolve({ ok: false }));
  });
}

describe("the phone/web client", () => {
  test("the app and the pairing landing are public; the code never reaches the server", async () => {
    const core = boot();
    const base = `http://127.0.0.1:${core.port}`;
    for (const path of ["/app", "/pair"]) {
      const r = await fetch(base + path, { headers: REMOTE });
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toContain("text/html");
      expect(r.headers.get("content-security-policy")).toContain("default-src 'self'");
      // D209: code and styles named by content, so a launch never revalidates them.
      const html = await r.text();
      expect(html).toMatch(/src="app\/app\.js\?v=[0-9a-z]+"/);
      expect(html).toMatch(/href="app\/app\.css\?v=[0-9a-z]+"/);
    }
    {
      const html = await (await fetch(base + "/app", { headers: REMOTE })).text();
      const js = /src="(app\/app\.js\?v=[0-9a-z]+)"/.exec(html)![1]!;
      const named = await fetch(`${base}/${js}`, { headers: REMOTE });
      expect(named.headers.get("cache-control")).toContain("immutable");
      // A name from before an update is today's file, never kept under the old name.
      const old = await fetch(`${base}/app/app.js?v=old`, { headers: REMOTE });
      expect(old.headers.get("cache-control")).toBe("no-cache");
      expect((await fetch(`${base}/app/app.js`, { headers: REMOTE })).headers.get("cache-control")).toBe("no-cache");
      // The page itself always revalidates, and answers 304 when it hasn't changed.
      const again = await fetch(base + "/app", { headers: { ...REMOTE, "if-none-match": (await fetch(base + "/app", { headers: REMOTE })).headers.get("etag")! } });
      expect(again.status).toBe(304);
    }
    for (const [path, type] of [
      ["/app/app.js", "javascript"],
      ["/app/app.css", "css"],
      ["/app/mermaid.js", "javascript"],
      ["/sw.js", "javascript"],
      ["/app/art/needsyou.webp", "image/webp"],
      ["/app/fonts/rounded-sc-bold.woff2", "font/woff2"],
      ["/app/manifest.webmanifest", "manifest"],
      // The tab icon is transparent and served by name; browsers also ask for /favicon.ico.
      ["/app/favicon.ico", "image/x-icon"],
      ["/app/favicon-32.png", "image/png"],
      ["/app/icon-maskable-192.png", "image/png"],
      ["/favicon.ico", "image/x-icon"],
    ]) {
      const r = await fetch(base + path!, { headers: REMOTE });
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toContain(type!);
    }
    const manifest = await (await fetch(`${base}/app/manifest.webmanifest`, { headers: REMOTE })).json();
    expect(manifest.icons.filter((i: { purpose?: string }) => i.purpose === "maskable").length).toBe(2);
    // Every piece of art the web client names is served (idle_closed.webp was a 404 on every load).
    const src = await Bun.file(new URL("../../../apps/web/src/views.tsx", import.meta.url)).text();
    const named = [...new Set([...src.matchAll(/app\/art\/([a-z_]+)\.webp/g)].map((m) => m[1]!))];
    // D565: every pose of every figure, its blink, and the sprout's in every clay (partners.tsx figArt).
    const poses = ["idle", "idle_closed", "working", "needsyou", "done", "napping", "waiting"];
    named.push(...poses);
    for (const f of PARTNER_FIGURES.filter((f) => f !== "pebble")) for (const p of poses) named.push(`fig/${f}_${p}`);
    for (const l of PARTNER_LOOKS.filter((l) => l !== "sand")) for (const p of poses) named.push(`fig/sprout-${l}_${p}`);
    for (const n of named) expect([n, (await fetch(`${base}/app/art/${n}.webp`, { headers: REMOTE })).status]).toEqual([n, 200]);
    expect((await fetch(`${base}/app/../devices.db`, { headers: REMOTE })).status).not.toBe(200);
    expect((await fetch(`${base}/app/nope.js`, { headers: REMOTE })).status).toBe(404);
    const root = await fetch(`${base}/`, { headers: REMOTE, redirect: "manual" });
    expect(root.status).toBe(302);
  });

  test("art and fonts show from the cache at once, even a day later or offline (the iPad's faces after a resume)", async () => {
    const core = boot();
    const base = `http://127.0.0.1:${core.port}`;
    // A page that comes back (its process reloaded after iOS took it away) paints from the cache.
    // Art and fonts asked for by name are used as they are and checked in the background: past a
    // day, a bare max-age made WebKit wait on the home (slow or not back yet after a resume) before
    // it drew the faces at the top, and offline it drew none.
    for (const path of ["/app/art/idle.webp", "/app/art/needsyou.webp", "/app/fonts/rounded-sc-bold.woff2", "/app/bricolage.woff", "/app/favicon-32.png"]) {
      const cc = (await fetch(base + path, { headers: REMOTE })).headers.get("cache-control") ?? "";
      const swr = Number(/stale-while-revalidate=(\d+)/.exec(cc)?.[1] ?? 0);
      expect([path, swr >= 30 * 86400]).toEqual([path, true]);
      expect(cc).not.toContain("immutable");
    }
    // Any file asked for by its content's name is kept for good, as code and styles are.
    const art = await fetch(`${base}/app/art/idle.webp`, { headers: REMOTE });
    const v = Bun.hash(await art.arrayBuffer()).toString(36).slice(0, 10);
    expect((await fetch(`${base}/app/art/idle.webp?v=${v}`, { headers: REMOTE })).headers.get("cache-control")).toContain("immutable");
    expect((await fetch(`${base}/app/art/idle.webp?v=old`, { headers: REMOTE })).headers.get("cache-control")).not.toContain("immutable");
    // Code and styles by bare name still revalidate (an update shows on the next open).
    expect((await fetch(`${base}/app/app.css`, { headers: REMOTE })).headers.get("cache-control")).toBe("no-cache");
  });

  test("remote: a browser socket carries its device token as a subprotocol and gets \"ducter\" back", async () => {
    const core = boot();
    // The good socket first, and no fetch before it: Bun 1.3's own WebSocket client stumbles after
    // a keep-alive fetch or a refused upgrade to the same server (curl and Chromium don't).
    const r = core.devices.redeem(core.devices.createCode().code, { name: "iPhone · Safari", platform: "ios" }) as { token: string; device: { id: string } };
    const ws = await wsOpen(core.url, ["ducter", r.token], { ...REMOTE, origin: "https://ducter.example.com" });
    expect(ws.ok).toBe(true);
    ws.ws!.close();
    // A browser drops the socket unless exactly one of its protocols comes back. (Checked on the
    // raw handshake: Bun's client garbles ws.protocol once other tests ran in the process.)
    const hs = await fetch(core.url.replace("ws:", "http:"), {
      headers: { ...REMOTE, upgrade: "websocket", connection: "Upgrade", "sec-websocket-version": "13", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", "sec-websocket-protocol": `ducter, ${r.token}` },
    });
    expect(hs.status).toBe(101);
    expect(hs.headers.get("sec-websocket-protocol")).toBe("ducter");
    expect((await wsOpen(core.url, undefined, REMOTE)).ok).toBe(false);
    expect((await wsOpen(core.url, ["ducter", "dvc.0123456789.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"], REMOTE)).ok).toBe(false);
    core.devices.revoke(r.device.id);
    expect((await wsOpen(core.url, ["ducter", r.token], REMOTE)).ok).toBe(false);
  });

  test("remote: pair at /pair; the API and the socket take that token; nothing without it", async () => {
    const core = boot();
    const base = `http://127.0.0.1:${core.port}`;
    const upgrade = (token?: string) =>
      fetch(`${base}/ws`, {
        headers: { ...REMOTE, upgrade: "websocket", connection: "Upgrade", "sec-websocket-version": "13", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", ...(token ? { "sec-websocket-protocol": `ducter, ${token}` } : {}) },
      }).then((r) => r.status);
    expect((await fetch(`${base}/api/me`, { headers: REMOTE })).status).toBe(401);
    expect(await upgrade()).toBe(401);

    const { code } = core.devices.createCode();
    const paired: any = await (await fetch(`${base}/pair`, { method: "POST", headers: REMOTE, body: JSON.stringify({ code, name: "iPhone · Safari", platform: "ios" }) })).json();
    expect(paired.token).toMatch(/^dvc\./);

    const me = await fetch(`${base}/api/me`, { headers: { ...REMOTE, authorization: `Bearer ${paired.token}` } });
    expect(me.status).toBe(200);
    const body: any = await me.json();
    expect(body).toMatchObject({ via: "device", deviceName: "iPhone · Safari", personaName: "Ducter" });
    // D200: the apps compare the home's version with their own.
    expect(body.version).toBe(DUCTER_VERSION);
    expect(body.push.publicKey).toMatch(/^[A-Za-z0-9_-]{80,}$/);
    expect(await upgrade(paired.token)).toBe(101);

    core.devices.revoke(paired.deviceId);
    expect(await upgrade(paired.token)).toBe(401);
    expect((await fetch(`${base}/api/me`, { headers: { ...REMOTE, authorization: `Bearer ${paired.token}` } })).status).toBe(401);
  });

  test("local stays token-free, and a cross-site page can't POST to the local API", async () => {
    const core = boot();
    const base = `http://127.0.0.1:${core.port}`;
    expect(await (await fetch(`${base}/api/me`)).json()).toMatchObject({ via: "local" });
    const evil = await fetch(`${base}/api/push/settings`, { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify({ done: true }) });
    expect(evil.status).toBe(403);
    const ok = await fetch(`${base}/api/push/settings`, { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ done: true }) });
    expect(await ok.json()).toMatchObject({ done: true });
  });

  test("subscribe brings the phone's quiet hours; a test push goes to this device; Go from a notification decides", async () => {
    const sent: string[] = [];
    const core = boot({ pushFetch: async (url) => (sent.push(url), new Response(null, { status: 201 })) });
    const base = `http://127.0.0.1:${core.port}`;
    const kp = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const p256dh = Buffer.from(await crypto.subtle.exportKey("raw", kp.publicKey)).toString("base64url");
    const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh, auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url") } };
    const post = (path: string, body: unknown) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

    expect((await post("/api/push/subscribe", { subscription: { endpoint: "http://insecure" } })).status).toBe(400);
    // Not a push service: the main would POST wherever a subscription points.
    const ssrf = await post("/api/push/subscribe", { subscription: { ...subscription, endpoint: "https://169.254.169.254/latest" } });
    expect([ssrf.status, (await ssrf.json()).error]).toEqual([400, "not a known push service"]);
    expect(core.push.subs()).toHaveLength(0);
    const r: any = await (await post("/api/push/subscribe", { subscription, locale: "zh", platform: "android", quiet: { start: "23:00", end: "08:00", tz: "Asia/Shanghai" } })).json();
    expect(r.settings.quiet).toEqual({ start: "23:00", end: "08:00", tz: "Asia/Shanghai" });
    // D59: the user's off sticks; a later subscribe (another phone, the iPhone app) doesn't undo it.
    expect((await (await post("/api/push/settings", { quiet: null })).json()).quiet).toBeNull();
    const again: any = await (await post("/api/push/subscribe", { subscription, locale: "zh", platform: "android", quiet: { start: "23:00", end: "08:00", tz: "Europe/Berlin" } })).json();
    expect(again.settings.quiet).toBeNull();
    expect((await post("/api/push/test", {})).status).toBe(200);
    expect(sent).toEqual(["https://fcm.googleapis.com/fcm/send/abc"]);

    core.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d_x", taskId: "t1", question: "Rebase?", goLabel: "Rebase", defaultOption: "go", reversible: true } });
    expect((await post("/api/decide", { decisionId: "d_x", option: "go" })).status).toBe(200);
    expect(core.decisions.isPending("d_x")).toBe(false);
    expect((await post("/api/decide", { decisionId: "d_x", option: "hold" })).status).toBe(409);
  });
});
