// D684 (#270): Windows kills the tree (no process groups), POSIX keeps the signal; a Windows
// path is a path, not a name to look up on PATH.
import { expect, test } from "bun:test";
import { killTree, resolveArgv } from "../src/which.ts";

test("win32 runs taskkill /T /F; POSIX calls kill()", () => {
  let killed = 0;
  const p = { pid: 4242, kill: () => void killed++ };
  const seen: string[][] = [];
  killTree(p, { platform: "win32", run: (argv) => void seen.push(argv) });
  expect(seen).toEqual([["taskkill", "/T", "/F", "/PID", "4242"]]);
  expect(killed).toBe(0);
  killTree(p, { platform: "linux", run: (argv) => void seen.push(argv) });
  expect(killed).toBe(1);
  expect(seen).toHaveLength(1);
});

test("a Windows path stays as it is; a bare name is looked up on PATH", () => {
  expect(resolveArgv(["C:\\Tools\\claude.exe", "--version"], { Path: "C:\\Tools" })).toEqual(["C:\\Tools\\claude.exe", "--version"]);
  expect(resolveArgv(["git", "status"], { Path: "" })[0]).toBe("git"); // not found: kept, so the spawn fails as before
});
