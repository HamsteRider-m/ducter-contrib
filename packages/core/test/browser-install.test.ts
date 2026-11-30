// Issue #308: an install is no longer fire-and-forget into a test's temp dir. Tests get the
// not-in-tests seam (see devices.test.ts), and a home that stops mid-install aborts it: the zip
// and the half-unpacked folder are removed, and no download is left running.
import { afterEach, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { browserDir, installChrome } from "../src/browser/chrome.ts";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let core: Core | undefined;
let td: ReturnType<typeof tempDir> | undefined;
afterEach(async () => {
  await core?.stop();
  core = undefined;
  td?.cleanup();
  td = undefined;
});

test("an install aborted after its download leaves no zip and no half-unpacked folder", async () => {
  td = tempDir();
  const c = new AbortController();
  let asked = 0;
  const r = await installChrome({
    dataDir: td.dir,
    platform: "linux",
    arch: "x64",
    signal: c.signal,
    fetch: (async (url: string) => {
      asked++;
      if (asked === 1)
        return new Response(
          JSON.stringify({ channels: { Stable: { version: "157.0.8103.38", downloads: { chrome: [{ platform: "linux64", url: "https://example.invalid/chrome.zip" }] } } } }),
        );
      c.abort(); // the person left while the zip was arriving
      return new Response("PK");
    }) as typeof fetch,
    exec: async () => ({ code: 0, out: "" }),
  });
  expect(r).toMatchObject({ ok: false, reason: "failed", message: "cancelled" });
  expect(readdirSync(browserDir(td.dir))).toEqual([]);
});

test("stop aborts an installer still in flight", async () => {
  td = tempDir();
  let seen: AbortSignal | undefined;
  core = startCore({
    dataDir: td.dir,
    port: 0,
    push: false,
    browser: {
      installer: (signal) => {
        seen = signal;
        return new Promise((resolve) => signal!.addEventListener("abort", () => resolve({ ok: false, reason: "failed", message: "cancelled" }), { once: true }));
      },
    },
  });
  const installing = core.ducterBrowser!.install();
  for (let i = 0; i < 100 && !seen; i++) await Bun.sleep(5);
  expect(seen?.aborted).toBe(false);
  await core.stop();
  core = undefined;
  expect(await installing).toMatchObject({ ok: false, message: "cancelled" });
  expect(seen?.aborted).toBe(true);
});
