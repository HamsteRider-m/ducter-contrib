// The guard for issue #308: a test may not reach the network, and a run — finished, failed or
// interrupted — may not leave its temp root behind.
//
// The preload (scripts/test/tmp.ts) does the work in every test process. These cases prove the
// edges a normal test never reaches: a clean exit that forgot a directory, a SIGTERM, and the
// sweep that cleans up after a SIGKILL on the next run.
import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  TEST_TMP_ROOT,
  clearTestNetworkHits,
  sweepStaleTestRoots,
  testNetworkHits,
  testTempDir,
} from "../../scripts/test/tmp.ts";

const ROOT = join(import.meta.dir, "../..");
const TMP_MODULE = join(ROOT, "scripts/test/tmp.ts");

function child(code: string) {
  return Bun.spawn([process.execPath, "--preload", TMP_MODULE, "-e", code], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
}

async function firstLine(p: ReturnType<typeof child>): Promise<string> {
  const reader = p.stdout.getReader();
  let out = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    out += new TextDecoder().decode(value);
    if (out.includes("\n")) break;
  }
  reader.releaseLock();
  return out.split("\n")[0]!.trim();
}

test("one run root is under the OS tmp, and it is the temp folder every test sees", () => {
  expect(TEST_TMP_ROOT.startsWith(dirname(tmpdir()) + "/")).toBe(true);
  expect(tmpdir()).toBe(TEST_TMP_ROOT);
  expect(process.env.TMPDIR).toBe(TEST_TMP_ROOT);
});

test("an outside host is refused, and the refusal is recorded even if a test catches it", async () => {
  expect(() => fetch("https://googlechromelabs.github.io/chrome-for-testing/")).toThrow(/test guard: no test may reach the network/);
  expect(testNetworkHits().map((h) => h.url)).toContain("https://googlechromelabs.github.io/chrome-for-testing/");
  expect(() => new WebSocket("wss://example.com/socket")).toThrow(/test guard: no test may reach the network/);
  expect(() => (Bun.connect as any)({ hostname: "example.com", port: 80 })).toThrow(/test guard: no test may reach the network/);
  expect(testNetworkHits()).toHaveLength(3);
  clearTestNetworkHits(); // this test's own deliberate attempts are not a suite failure
  // The same call through an async function is a rejection, as a real fetch would be.
  await expect((async () => fetch("https://example.com/"))()).rejects.toThrow(/test guard/);
  clearTestNetworkHits();
});

test("a test's temp dir sits in the run root and its cleanup removes it", () => {
  const d = testTempDir("guard-");
  expect(d.dir.startsWith(TEST_TMP_ROOT + "/")).toBe(true);
  writeFileSync(join(d.dir, "x"), "x");
  d.cleanup();
  expect(existsSync(d.dir)).toBe(false);
});

test("a run that exits with a directory its test forgot still leaves nothing", async () => {
  const p = child(
    `import { TEST_TMP_ROOT, testTempDir } from ${JSON.stringify(TMP_MODULE)};\n` +
      `const d = testTempDir("forgotten-");\n` +
      `await Bun.write(d.dir + "/x", "x");\n` +
      `console.log(TEST_TMP_ROOT);\n`,
  );
  const root = await firstLine(p);
  expect(await p.exited).toBe(0);
  expect(root.length).toBeGreaterThan(0);
  expect(existsSync(root)).toBe(false);
});

test("SIGTERM removes the run root before the process goes", async () => {
  const p = child(
    `import { TEST_TMP_ROOT, testTempDir } from ${JSON.stringify(TMP_MODULE)};\n` +
      `const d = testTempDir("killed-");\n` +
      `await Bun.write(d.dir + "/x", "x");\n` +
      `console.log(TEST_TMP_ROOT);\n` +
      `await Bun.sleep(60_000);\n`,
  );
  const root = await firstLine(p);
  expect(existsSync(root)).toBe(true);
  p.kill("SIGTERM");
  expect(await p.exited).toBe(143);
  expect(existsSync(root)).toBe(false);
});

test("the next run sweeps roots whose process is gone, and keeps a live one", async () => {
  const base = dirname(TEST_TMP_ROOT);
  const dead = Bun.spawn([process.execPath, "-e", "process.exit(0)"], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  const deadPid = dead.pid;
  await dead.exited;
  const gone = mkdtempSync(join(base, `ducter-test-${deadPid}-`));
  writeFileSync(join(gone, "chrome.zip"), "left behind");
  const live = mkdtempSync(join(base, `ducter-test-${process.pid}-`));
  const removed = sweepStaleTestRoots(base);
  expect(removed).toBeGreaterThanOrEqual(1);
  expect(existsSync(gone)).toBe(false);
  expect(existsSync(live)).toBe(true);
  rmSync(live, { recursive: true, force: true });
});
