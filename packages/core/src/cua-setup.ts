// D692 (issue #278): 装 cua-driver / Install cua-driver from the 用电脑 / Use the computer
// card (and the web's same card), instead of opening GitHub. The person's tap on the Go runs Cua's
// canonical installer — the same line `cua-driver update --apply` runs (FIX.cua in
// packages/cli/src/doctor.ts, CuaInstall in apps/desktop/internal/local/cua.go): it puts
// CuaDriver.app in /Applications, asks no password, and --no-connect/--no-test/--no-modify-path
// keep it from wiring itself into the person's other agents, running its self-test, or editing the
// shell profile. One install at a time, on the home (macOS only; the card only offers it on the
// home). Progress reaches the clients in devices frames (`cua`), and the abilities re-probe when it
// ends, so the card moves on to the two macOS switches by itself.
import type { CuaSetupView } from "@ducter/protocol";
import { spawnNow } from "@ducter/protocol/src/which.ts";

export const CUA_INSTALL_CMD = `/bin/bash -c "$(curl -fsSL https://cua.ai/driver/install.sh)" -- --no-connect --no-test --no-modify-path`;
export const CUA_DONE_SHOWN_MS = 10 * 60_000;

type CuaProbe = () => Promise<{ version: string } | { missing: string }>;

export interface CuaSetup {
  view(): CuaSetupView | undefined;
  /** The person's Go: run the official installer. No-op while one runs, or on a non-Mac. */
  install(): void;
  cancel(): void;
  stop(): void;
}

export function createCuaSetup(opts: {
  /** macOS only; anything else never starts (the card never offers it there). */
  platform?: string;
  probe?: CuaProbe;
  now?: () => number;
  /** Tests: a fake process factory instead of Bun.spawn. */
  spawn?: (argv: readonly string[]) => { stdout: ReadableStream<Uint8Array>; stderr: ReadableStream<Uint8Array>; exited: Promise<number>; kill(): void };
  /** A frame should go out (progress every second or so, and when it ends). */
  onChange?: () => void;
}): CuaSetup {
  const platform = opts.platform ?? process.platform;
  const now = opts.now ?? Date.now;
  const probe = opts.probe;
  const spawn = opts.spawn ?? ((argv) => spawnNow(argv, { stdout: "pipe", stderr: "pipe", stdin: "ignore", env: process.env }));
  let proc: { stdout: ReadableStream<Uint8Array>; stderr: ReadableStream<Uint8Array>; exited: Promise<number>; kill(): void } | undefined;
  let runningAt = 0;
  let done: { state: "done" | "failed" | "canceled"; at: number; detail?: string; version?: string } | undefined;
  let canceled = false;
  let last: string | undefined;
  // Progress frames: the card's seconds move while it runs.
  let tick: ReturnType<typeof setInterval> | undefined;
  const stopTick = () => {
    if (tick !== undefined) clearInterval(tick);
    tick = undefined;
  };

  const finish = async (code: number) => {
    stopTick();
    proc = undefined;
    const out = last ? { detail: last } : {};
    if (canceled) done = { state: "canceled", at: now() };
    else if (code === 0) {
      let version: string | undefined;
      if (probe) {
        const p = await probe();
        if ("version" in p) version = p.version;
      }
      done = { state: "done", at: now(), ...(version ? { version } : {}) };
    } else done = { state: "failed", at: now(), ...out };
    opts.onChange?.();
  };

  return {
    view(): CuaSetupView | undefined {
      if (proc) return { state: "running", seconds: Math.floor((now() - runningAt) / 1000) };
      if (done && now() - done.at < CUA_DONE_SHOWN_MS) {
        return done.state === "done"
          ? { state: "done", ...(done.version ? { version: done.version } : {}) }
          : { state: done.state, ...(done.detail ? { detail: done.detail } : {}) };
      }
      return undefined;
    },
    install() {
      if (proc || platform !== "darwin") return;
      canceled = false;
      last = undefined;
      runningAt = now();
      try {
        proc = spawn(["/bin/bash", "-c", CUA_INSTALL_CMD]);
      } catch {
        done = { state: "failed", at: now(), detail: "The installer couldn't start" };
        opts.onChange?.();
        return;
      }
      const read = async (stream: ReadableStream<Uint8Array> | null) => {
        if (!stream) return;
        const text = await new Response(stream).text();
        for (const line of text.split("\n")) {
          const s = line.trim();
          if (s) last = s;
        }
      };
      stopTick();
      tick = setInterval(() => {
        if (proc) opts.onChange?.();
      }, 1000);
      (tick as unknown as { unref?: () => void }).unref?.();
      void (async () => {
        const p = proc!;
        await Promise.all([read(p.stdout), read(p.stderr)]);
        const code = await p.exited;
        await finish(code);
      })();
      opts.onChange?.();
    },
    cancel() {
      if (!proc) return;
      canceled = true;
      try {
        proc.kill();
      } catch {
        /* already gone */
      }
    },
    stop() {
      stopTick();
      if (proc) {
        try {
          proc.kill();
        } catch {
          /* already gone */
        }
        proc = undefined;
      }
    },
  };
}
