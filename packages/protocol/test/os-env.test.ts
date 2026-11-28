// D684: the platform module's shapes, tested on any OS by passing "win32" in.
import { expect, test } from "bun:test";
import {
  WINDOWS_BASICS, delimiterOf, envGet, envKey, envSet, expandTilde, isAbs, isInside, joinPathDirs, nameIn, pathDirs, withPathDirs,
} from "../src/os-env.ts";

test("the delimiter follows the platform", () => {
  expect(delimiterOf("win32")).toBe(";");
  expect(delimiterOf("linux")).toBe(":");
  expect(delimiterOf("darwin")).toBe(":");
});

test("Windows env names are matched case-insensitively; POSIX is exact", () => {
  const e = { Path: "C:\\A;C:\\B", SystemRoot: "C:\\Windows", HOME: "C:\\Users\\u" };
  expect(envKey(e, "PATH", "win32")).toBe("Path");
  expect(envGet(e, "PATH", "win32")).toBe("C:\\A;C:\\B");
  expect(envKey({ PATH: "/bin" }, "PATH", "linux")).toBe("PATH");
  expect(envGet({ PATH: "/bin" }, "path", "linux")).toBeUndefined();
});

test("envSet leaves one key and keeps the existing spelling on Windows", () => {
  const e: Record<string, string | undefined> = { Path: "C:\\A", PATH: "C:\\B", path: "C:\\C" };
  envSet(e, "PATH", "C:\\D", "win32");
  expect(Object.keys(e).filter((k) => k.toLowerCase() === "path")).toEqual(["Path"]);
  expect(e.Path).toBe("C:\\D");
  expect(envGet(e, "PATH", "win32")).toBe("C:\\D");
  // POSIX writes the name exactly and never touches a different-case neighbour.
  const p: Record<string, string | undefined> = { PATH: "/bin" };
  envSet(p, "PATH", "/usr/bin", "linux");
  expect(p.PATH).toBe("/usr/bin");
});

test("a Windows PATH keeps C:\\A and gains a dir joined with ';', never ':'", () => {
  const e = { Path: "C:\\A;C:\\B" };
  expect(pathDirs(e, "win32")).toEqual(["C:\\A", "C:\\B"]);
  const next = withPathDirs(e, ["C:\\Users\\u\\.local\\bin"], "win32");
  expect(next).toBe("C:\\A;C:\\B;C:\\Users\\u\\.local\\bin");
  expect(next).not.toContain(":C:");
  expect(next.split(";")).toContain("C:\\Users\\u\\.local\\bin");
  // Deduped case-insensitively on Windows; POSIX keeps two spellings apart.
  expect(joinPathDirs(["C:\\A", "c:\\a", "C:\\B"], "win32")).toBe("C:\\A;C:\\B");
  expect(joinPathDirs(["/bin", "/bin"], "linux")).toBe("/bin");
});

test("absolute and inside use the platform's own path rules", () => {
  expect(isAbs("C:\\x", "win32")).toBe(true);
  expect(isAbs("\\\\server\\share\\x", "win32")).toBe(true);
  expect(isAbs("/x", "win32")).toBe(true); // rooted at the current drive
  expect(isAbs("/x", "linux")).toBe(true);
  expect(isInside("C:\\d\\ducter\\worktrees\\r", "C:\\d\\ducter", "win32")).toBe(true);
  expect(isInside("c:\\D\\Ducter\\worktrees\\r", "C:\\d\\ducter", "win32")).toBe(true);
  expect(isInside("C:\\d\\ducter2\\x", "C:\\d\\ducter", "win32")).toBe(false);
  expect(isInside("D:\\d\\ducter\\x", "C:\\d\\ducter", "win32")).toBe(false);
  expect(isInside("/d/ducter/worktrees/r", "/d/ducter", "linux")).toBe(true);
  expect(isInside("/d/ducter2/r", "/d/ducter", "linux")).toBe(false);
});

test("tilde expands on both separators on Windows only", () => {
  expect(expandTilde("~", "C:\\Users\\u", "win32")).toBe("C:\\Users\\u");
  expect(expandTilde("~\\x", "C:\\Users\\u", "win32")).toBe("C:\\Users\\u\\x");
  expect(expandTilde("~/x", "C:\\Users\\u", "win32")).toBe("C:\\Users\\u\\x");
  expect(expandTilde("~\\x", "/home/u", "linux")).toBe("~\\x");
  expect(expandTilde("~/x", "/home/u", "linux")).toBe("/home/u/x");
});

test("Windows basics include the environment a program needs, matched case-insensitively", () => {
  for (const k of ["Path", "PATHEXT", "SystemRoot", "USERPROFILE", "APPDATA", "ComSpec", "ProgramFiles(x86)", "PSModulePath"]) {
    expect(nameIn(WINDOWS_BASICS, k, "win32")).toBe(true);
  }
  expect(nameIn(WINDOWS_BASICS, "path", "win32")).toBe(true);
  expect(nameIn(WINDOWS_BASICS, "path", "linux")).toBe(false);
  expect(nameIn(WINDOWS_BASICS, "ANTHROPIC_API_KEY", "win32")).toBe(false);
});
