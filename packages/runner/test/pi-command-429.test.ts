import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unwrapManagedPi } from "../src/oar.ts";

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.reverse()) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

function makeTempDir() {
  const d = mkdtempSync(join(tmpdir(), "ducter-pi-429-"));
  dirs.push(d);
  return d;
}

function seedManagedPi(
  root: string,
  opts: {
    version?: string;
    binField?: string | Record<string, string>;
    createCli?: boolean;
    withLocalShim?: boolean;
    withPiNode?: boolean;
    withSiblingNode?: boolean;
    posix?: boolean;
  } = {},
) {
  const version = opts.version ?? "1.8.0";
  const binDir = join(root, ".pi", "agent", "bin");
  const installDir = join(root, ".pi", "agent", "install");
  const pkgDir = join(installDir, "releases", version, "node_modules", "@earendil-works", "pi-coding-agent");
  mkdirSync(binDir, { recursive: true });
  mkdirSync(join(pkgDir, "dist"), { recursive: true });

  writeFileSync(join(binDir, "pi-launcher.js"), "// stock managed Pi launcher\n");
  writeFileSync(join(installDir, "current-version"), `${version}\n`);
  writeFileSync(join(pkgDir, "package.json"), JSON.stringify({ name: "@earendil-works/pi-coding-agent", bin: opts.binField ?? { pi: "dist/cli.js" } }));

  const cliPath = join(pkgDir, "dist", "cli.js");
  if (opts.createCli !== false) writeFileSync(cliPath, "export {};\n");

  const piCmd = join(binDir, opts.posix ? "pi" : "pi.cmd");
  if (opts.posix) {
    writeFileSync(piCmd, "#!/bin/sh\nexec node \"$(dirname \"$0\")/pi-launcher.js\" \"$@\"\n");
  } else {
    writeFileSync(
      piCmd,
      '@ECHO off\r\nSETLOCAL\r\nSET "node=node"\r\nIF EXIST "%LOCALAPPDATA%\\pi-node\\current\\node.exe" SET "node=%LOCALAPPDATA%\\pi-node\\current\\node.exe"\r\n"%node%" "%~dp0pi-launcher.js" %*\r\n',
    );
  }

  let localShim: string | undefined;
  if (opts.withLocalShim) {
    const localBin = join(root, ".local", "bin");
    mkdirSync(localBin, { recursive: true });
    if (opts.posix) {
      localShim = join(localBin, "pi");
      symlinkSync(piCmd, localShim);
    } else {
      localShim = join(localBin, "pi.cmd");
      writeFileSync(localShim, '@"%~dp0\\..\\..\\.pi\\agent\\bin\\pi.cmd" %*\r\n');
    }
  }

  const localAppData = join(root, "AppData", "Local");
  const piNode = join(localAppData, "pi-node", "current", "node.exe");
  if (opts.withPiNode) {
    mkdirSync(join(localAppData, "pi-node", "current"), { recursive: true });
    writeFileSync(piNode, "");
  }

  const siblingNode = join(binDir, opts.posix ? "node" : "node.exe");
  if (opts.withSiblingNode) writeFileSync(siblingNode, "");

  return { binDir, piCmd, localShim, cliPath, localAppData, piNode, siblingNode };
}

describe("#429: unwrapManagedPi", () => {
  test("Windows direct managed pi.cmd unwraps to managed pi-node + release cli.js", () => {
    const root = makeTempDir();
    const s = seedManagedPi(root, { withPiNode: true });
    const res = unwrapManagedPi(s.piCmd, {
      platform: "win32",
      env: { LocalAppData: s.localAppData },
      which: () => "/usr/bin/old-node",
    });
    expect(res).toEqual({ command: s.piNode, args: [realpathSync(s.cliPath)] });
  });

  test("Windows forwarding .local\\bin\\pi.cmd shim follows relative target and unwraps", () => {
    const root = makeTempDir();
    const s = seedManagedPi(root, { withLocalShim: true, withPiNode: true });
    const res = unwrapManagedPi(s.localShim!, {
      platform: "win32",
      env: { LOCALAPPDATA: s.localAppData },
      which: () => "/usr/bin/old-node",
    });
    expect(res).toEqual({ command: s.piNode, args: [realpathSync(s.cliPath)] });
  });

  test("falls back from pi-node to sibling node.exe, then PATH node", () => {
    const root1 = makeTempDir();
    const s1 = seedManagedPi(root1, { withSiblingNode: true });
    expect(
      unwrapManagedPi(s1.piCmd, { platform: "win32", env: { LOCALAPPDATA: s1.localAppData }, which: () => "/sys/node.exe" }),
    ).toEqual({ command: realpathSync(s1.siblingNode), args: [realpathSync(s1.cliPath)] });

    const root2 = makeTempDir();
    const s2 = seedManagedPi(root2, {});
    expect(
      unwrapManagedPi(s2.piCmd, { platform: "win32", env: { LOCALAPPDATA: s2.localAppData }, which: () => "/sys/node.exe" }),
    ).toEqual({ command: "/sys/node.exe", args: [realpathSync(s2.cliPath)] });
  });

  test("POSIX symlinked managed Pi also unwraps past pi-launcher.js", () => {
    const root = makeTempDir();
    const s = seedManagedPi(root, { posix: true, withLocalShim: true });
    const res = unwrapManagedPi(s.localShim!, {
      platform: "darwin",
      env: {},
      which: () => "/opt/homebrew/bin/node",
    });
    expect(res).toEqual({ command: "/opt/homebrew/bin/node", args: [realpathSync(s.cliPath)] });
  });

  test("non-managed pi binary returns unchanged", () => {
    const root = makeTempDir();
    const pi = join(root, "pi.cmd");
    writeFileSync(pi, "@echo off\r\n");
    expect(unwrapManagedPi(pi, { platform: "win32", env: {}, which: () => "/sys/node.exe" })).toEqual({ command: pi, args: [] });
  });

  test("rejects traversal in current-version or package.json bin and falls back safely", () => {
    const root1 = makeTempDir();
    const s1 = seedManagedPi(root1, { withPiNode: true });
    writeFileSync(join(root1, ".pi", "agent", "install", "current-version"), "../escape\n");
    expect(unwrapManagedPi(s1.piCmd, { platform: "win32", env: { LOCALAPPDATA: s1.localAppData }, which: () => "/sys/node.exe" })).toEqual({
      command: s1.piCmd,
      args: [],
    });

    const root2 = makeTempDir();
    const outside = join(root2, "outside.js");
    writeFileSync(outside, "export {};\n");
    const s2 = seedManagedPi(root2, { withPiNode: true, binField: { pi: "../../../../../../../outside.js" } });
    expect(unwrapManagedPi(s2.piCmd, { platform: "win32", env: { LOCALAPPDATA: s2.localAppData }, which: () => "/sys/node.exe" })).toEqual({
      command: s2.piCmd,
      args: [],
    });
  });

  test("cyclic forwarding .cmd shims and missing node fall back safely", () => {
    const root = makeTempDir();
    const a = join(root, "a.cmd");
    const b = join(root, "b.cmd");
    writeFileSync(a, '@"%~dp0\\b.cmd" %*\r\n');
    writeFileSync(b, '@"%~dp0\\a.cmd" %*\r\n');
    expect(unwrapManagedPi(a, { platform: "win32", env: {}, which: () => "/sys/node.exe" })).toEqual({ command: a, args: [] });

    const root2 = makeTempDir();
    const s2 = seedManagedPi(root2, {});
    expect(unwrapManagedPi(s2.piCmd, { platform: "win32", env: {}, which: () => null })).toEqual({ command: s2.piCmd, args: [] });
  });
});
