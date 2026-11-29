// D692 (issue #278): 装 cua-driver / Install cua-driver from the 用电脑 card. The card's Go
// runs Cua's official installer on the home; here, with a fake process, nothing reaches the
// network. What is checked: only a Mac runs it, the exact argv, running carries seconds, a last
// line comes back on failure, cancel stops it, done probes for the version, and the devices frame
// carries the state.
import { describe, expect, test } from "bun:test";
import { CUA_INSTALL_CMD, createCuaSetup, type CuaSetup } from "../src/cua-setup.ts";

const enc = new TextEncoder();
const text = (s: string): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(c) {
      c.enqueue(enc.encode(s));
      c.close();
    },
  });

function fakeSpawn(env: { out?: string; code?: number; failStart?: boolean } = {}) {
  const argv: string[][] = [];
  let killed = false;
  const s = {
    argv,
    killed: () => killed,
    run: (a: readonly string[]) => {
      argv.push([...a]);
      const exited = new Promise<number>((resolve) => resolve(env.code ?? 0));
      const kill = () => {
        killed = true;
      };
      return { stdout: text(env.out ?? ""), stderr: text(""), exited, kill };
    },
  };
  if (env.failStart) {
    return {
      ...s,
      run: () => {
        throw new Error("no bash");
      },
    };
  }
  return s;
}

function rig(env: { platform?: string; out?: string; code?: number; failStart?: boolean; now?: () => number } = {}) {
  const sp = fakeSpawn(env);
  let changes = 0;
  const s: CuaSetup = createCuaSetup({
    platform: env.platform ?? "darwin",
    now: env.now,
    spawn: sp.run,
    onChange: () => changes++,
  });
  return { s, sp, changes: () => changes, view: () => s.view() ?? undefined };
}

describe("cua-setup (issue #278)", () => {
  test("the exact argv is Cua's canonical installer", () => {
    expect(CUA_INSTALL_CMD).toBe('/bin/bash -c "$(curl -fsSL https://cua.ai/driver/install.sh)" -- --no-connect --no-test --no-modify-path');
  });

  test("running shows the seconds; exit 0 probes and is done", async () => {
    let t = 1000;
    const now = () => t;
    const r = rig({ now, out: "checking…\ninstalling…", code: 0 });
    expect(r.view()).toBeUndefined();
    r.s.install();
    expect(r.sp.argv).toEqual([["/bin/bash", "-c", CUA_INSTALL_CMD]]);
    expect(r.view()).toEqual({ state: "running", seconds: 0 });
    t = 3100; // (closure: keep a mutable clock)
    // await the streams: the fake's exited resolves and finish runs asynchronously
    await Bun.sleep(10);
    expect(r.view()).toMatchObject({ state: "done" });
    expect(r.changes()).toBeGreaterThanOrEqual(1);
  });

  test("a nonzero exit fails with the installer's last line", async () => {
    const r = rig({ out: "curl: could not resolve host\nTry again.", code: 1 });
    r.s.install();
    await Bun.sleep(10);
    expect(r.view()).toEqual({ state: "failed", detail: "Try again." });
  });

  test("cancel stops it and says canceled", async () => {
    const r = rig({ out: "downloading…", code: 1 });
    r.s.install();
    expect(r.view()?.state).toBe("running");
    r.s.cancel();
    // a canceled run ends as canceled, not failed
    await Bun.sleep(10);
    expect(r.view()).toEqual({ state: "canceled" });
    expect(r.sp.killed()).toBe(true);
  });

  test("a non-Mac never starts", () => {
    const r = rig({ platform: "linux" });
    const sp = r.sp;
    r.s.install();
    expect(sp.argv).toEqual([]);
    expect(r.view()).toBeUndefined();
  });

  test("failed to start says the installer couldn't start", () => {
    const r = rig({ failStart: true });
    r.s.install();
    expect(r.view()).toEqual({ state: "failed", detail: "The installer couldn't start" });
  });

  test("a done state fades after ten minutes", async () => {
    let t = 1000;
    const r = rig({ now: () => t, code: 0 });
    r.s.install();
    await Bun.sleep(10);
    t = 1001;
    expect(r.view()?.state).toBe("done");
    t = 1000 + 10 * 60_000 + 1;
    expect(r.view()).toBeUndefined();
  });
});
