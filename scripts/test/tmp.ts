// Preloaded by every `bun test` run (first in bunfig.toml): one temp root per run, and a hard
// stop on any test reaching the network. Issue #308: interrupted runs used to leave hundreds of
// `ducter-core-*` directories (and one test's real Chrome download) on the machine.
//
// **Temp root.** Every test's `TMPDIR` points at one `ducter-test-<pid>-XXXXXX` directory under
// the OS tmp. A normal exit, a failing test, SIGINT and SIGTERM all remove it; a run that was
// SIGKILLed cannot, so the next run sweeps every root whose creating process is gone. Tests that
// call `mkdtempSync(join(tmpdir(), ...))` directly are covered too, because `tmpdir()` itself now
// returns the run root.
//
// **Network guard.** `fetch`, `Bun.fetch`, `Bun.connect` and `WebSocket` refuse any host that is
// not loopback. A test's own local server is fine; googlechromelabs.github.io, a package registry
// or any other outside host is not. The refused URL is recorded and the run exits non-zero even
// if the test caught the error, so a download can never hide behind a `catch`.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { afterAll } from "bun:test";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

const OS_TMP = tmpdir();
const BASE = (() => {
  const given = process.env.DUCTER_TEST_TMPDIR?.trim();
  if (!given) return OS_TMP;
  return isAbsolute(given) ? given : resolve(given);
})();
mkdirSync(BASE, { recursive: true, mode: 0o700 });

const ROOT_RE = /^ducter-test-(\d+)-/;

function alive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Remove test roots left by runs whose process is gone. Safe by construction: only directories
 * named `ducter-test-<pid>-*` are touched, and a pid that is still alive keeps its root.
 */
export function sweepStaleTestRoots(base = BASE): number {
  let removed = 0;
  let names: string[] = [];
  try {
    names = readdirSync(base);
  } catch {
    return 0;
  }
  for (const name of names) {
    const m = ROOT_RE.exec(name);
    if (!m) continue;
    const pid = Number(m[1]);
    if (pid === process.pid || alive(pid)) continue;
    try {
      rmSync(join(base, name), { recursive: true, force: true, maxRetries: 2 });
      removed++;
    } catch {
      /* another run may be removing it too */
    }
  }
  return removed;
}

const swept = sweepStaleTestRoots();
export const TEST_TMP_ROOT = mkdtempSync(join(BASE, `ducter-test-${process.pid}-`));

// The run root is the one temp folder every test and every child it starts sees. `TMP`, `TEMP`
// and `TMPDIR` are all set: Node, Bun and the agents' own child processes read different ones.
process.env.DUCTER_TEST_RUN_ROOT = TEST_TMP_ROOT;
process.env.TMPDIR = TEST_TMP_ROOT;
process.env.TMP = TEST_TMP_ROOT;
process.env.TEMP = TEST_TMP_ROOT;
try {
  writeFileSync(join(TEST_TMP_ROOT, "owner.json"), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), swept }) + "\n");
} catch {
  /* the root is still usable; owner.json is only for a person reading a stuck run */
}

const tracked = new Set<string>();

/** A fresh test directory inside this run's root. Tests should still clean it up themselves. */
export function testTempDir(prefix = "dir-"): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(TEST_TMP_ROOT, prefix));
  tracked.add(dir);
  return {
    dir,
    cleanup: () => {
      tracked.delete(dir);
      rmSync(dir, { recursive: true, force: true, maxRetries: 2 });
    },
  };
}

/** Directories made by `testTempDir` that their tests did not clean up (the root will still go). */
export function uncleanedTestDirs(): string[] {
  return [...tracked];
}

let cleaned = false;
export function cleanupTestRoot(): void {
  if (cleaned) return;
  cleaned = true;
  try {
    rmSync(TEST_TMP_ROOT, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // A file another process still holds is left for the next run's sweep, never a crash here.
  }
}

// ---- the network guard ----

export interface TestNetworkHit {
  url: string;
  at: string;
  stack?: string;
}
const hits: TestNetworkHit[] = [];

function loopback(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h === "::1" || h === "::" || h === "0.0.0.0") return true;
  return /^127\./.test(h);
}

function urlOf(input: unknown): string | undefined {
  const v = input as { url?: unknown } | null | undefined;
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  if (typeof v?.url === "string") return v.url;
  return undefined;
}

/** Throws when a test asks for a host that is not this machine. Exported so a guard test can prove it. */
export function guardTestNetwork(input: unknown): void {
  const raw = urlOf(input);
  if (!raw) return;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return; // not a URL a network API would accept either
  }
  if (u.protocol !== "http:" && u.protocol !== "https:" && u.protocol !== "ws:" && u.protocol !== "wss:" && u.protocol !== "tcp:") return;
  if (!u.hostname || loopback(u.hostname)) return;
  const hit: TestNetworkHit = { url: u.href, at: new Date().toISOString(), stack: new Error().stack?.split("\n").slice(2, 5).join("\n") };
  hits.push(hit);
  throw new Error(
    `test guard: no test may reach the network (${u.host}); use a local server, a fake fetch seam, or a fixture. ` +
      `If this is a deliberate live check, set DUCTER_TEST_ALLOW_NETWORK=1 and run it outside the suite.`,
  );
}

export function testNetworkHits(): readonly TestNetworkHit[] {
  return hits;
}
export function clearTestNetworkHits(): void {
  hits.length = 0;
}

const allowNetwork = process.env.DUCTER_TEST_ALLOW_NETWORK === "1";
if (!allowNetwork) {
  const fetchNow = globalThis.fetch;
  const bunFetch = Bun.fetch;
  const guardedFetch = Object.assign(
    (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
      guardTestNetwork(input);
      return fetchNow(input, init);
    },
    fetchNow,
  ) as typeof fetch;
  globalThis.fetch = guardedFetch;
  try {
    (Bun as unknown as { fetch: typeof fetch }).fetch = guardedFetch;
  } catch {
    /* Bun's own binding is old; the global wrapper still holds */
  }
  void bunFetch;

  const connect = Bun.connect;
  (Bun as unknown as { connect: typeof connect }).connect = ((opts: Parameters<typeof connect>[0]) => {
    const o = opts as { hostname?: string; host?: string; unix?: string };
    if (!o.unix) guardTestNetwork(`tcp://${o.hostname ?? o.host ?? ""}`);
    return connect(opts);
  }) as typeof connect;

  const OriginalWebSocket = globalThis.WebSocket;
  if (OriginalWebSocket) {
    globalThis.WebSocket = new Proxy(OriginalWebSocket, {
      construct(target, args) {
        guardTestNetwork(args[0]);
        return Reflect.construct(target, args);
      },
    });
  }
}

// A run always leaves the machine as it found it. Bun's test runner does not emit Node's `exit`
// event (checked on 1.4.4), so a test process finishes in a preload `afterAll`; a plain `bun -e`
// child, a demo or `bun run` still finishes on `exit`. On SIGKILL neither runs; that is exactly
// what `sweepStaleTestRoots` on the next run is for.
let finished = false;
function finish(): void {
  if (finished) return;
  finished = true;
  if (hits.length) {
    console.error(`\n[test guard] ${hits.length} test request(s) reached outside this machine:`);
    for (const h of hits) console.error(`  ${h.url}${h.stack ? `\n${h.stack}` : ""}`);
    process.exitCode = 1;
  }
  cleanupTestRoot();
}
try {
  afterAll(finish);
} catch {
  /* not the test runner (a guard's `bun -e` child): its `exit` handler below finishes */
}
process.once("exit", finish);

const signalExit = (code: number) => {
  finish();
  process.exit(code);
};
for (const [sig, code] of [
  ["SIGINT", 130],
  ["SIGTERM", 143],
  ["SIGHUP", 129],
] as const) {
  process.once(sig, () => signalExit(code));
}
