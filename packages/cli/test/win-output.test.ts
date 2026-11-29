// D699: the Windows CLI output boundary: a console is asked for UTF-8, redirected output
// stays UTF-8 (no BOM), and a console that refuses the code page falls back to ASCII "..." for
// progress lines. Platform and isTTY are injected, so this runs on any host.
import { expect, test } from "bun:test";
import { installWinOutput, type WinOutputDeps, type WinOutputMode } from "../src/win-output.ts";

function rig(platform: NodeJS.Platform, tty: boolean, consoleTakesUTF8: boolean) {
  const fds: Record<number, Uint8Array[]> = { 1: [], 2: [] };
  const con = {
    log: () => {},
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
  };
  const stdout = { write: (_chunk: unknown) => true };
  const stderr = { write: (_chunk: unknown) => true };
  let cpCalls = 0;
  const mode = installWinOutput({
    platform,
    stdoutTTY: tty,
    setConsoleCP: () => (cpCalls++, consoleTakesUTF8),
    console: con as unknown as WinOutputDeps["console"],
    stdout,
    stderr,
    write: (fd, bytes) => fds[fd]!.push(bytes),
  });
  const bytes = (fd: number) => Buffer.concat(fds[fd]!.map((b) => Buffer.from(b)));
  return { mode, con, stdout, stderr, bytes, cpCalls: () => cpCalls };
}

test("win32 redirected to a file or pipe writes UTF-8 bytes with no BOM", () => {
  const r = rig("win32", false, false);
  expect(r.mode).toBe("utf8");
  expect(r.cpCalls()).toBe(0); // no console attached: leave the code page alone
  r.con.log("在下载 %s…", "0.1.113");
  const out = r.bytes(1);
  expect(out.toString("utf8")).toBe("在下载 0.1.113…\n");
  expect([...out.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
  r.stdout.write("downloading …");
  expect(r.bytes(1).toString("utf8")).toBe("在下载 0.1.113…\ndownloading …");
  r.con.error("没成");
  expect(r.bytes(2).toString("utf8")).toBe("没成\n");
});

test("win32 on a console asks for UTF-8 and keeps the ellipsis", () => {
  const r = rig("win32", true, true);
  expect(r.mode).toBe("console");
  expect(r.cpCalls()).toBe(1);
  r.con.log("在核对…");
  expect(r.bytes(1).toString("utf8")).toBe("在核对…\n");
});

test("a console that refuses UTF-8 gets ASCII '...' for progress, never a replacement character", () => {
  const r = rig("win32", true, false);
  expect(r.mode).toBe("ascii");
  r.con.log("在下载 0.1.113…");
  expect(r.bytes(1).toString("utf8")).toBe("在下载 0.1.113...\n");
});

test("other platforms are left exactly as they were", () => {
  const con = { log: () => {}, info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };
  const before = con.log;
  const write = () => true;
  const stdout = { write };
  const mode: WinOutputMode = installWinOutput({ platform: "linux", console: con, stdout, stderr: { write: () => true } });
  expect(mode).toBe("native");
  expect(con.log).toBe(before);
  expect(stdout.write).toBe(write);
});
