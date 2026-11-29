// #283: a link to a file on a Windows worker arrives through file:///C:/..., which fileLinkPath
// turns into C:/Users/..., while the task's folder is recorded as C:\Users\.... The home compared
// the raw strings, found no task holding the path, and answered "outside" for the task's own file.
import { describe, expect, test } from "bun:test";
import { pathUnder } from "@ducter/protocol";

describe("a path is under a folder whichever way the separators were written", () => {
  test("a Windows folder matches its file through either separator", () => {
    const folder = "C:\\Users\\hamst\\.t3\\projects\\smartview";
    expect(pathUnder("C:\\Users\\hamst\\.t3\\projects\\smartview\\a.md", folder)).toBe(true);
    expect(pathUnder("C:/Users/hamst/.t3/projects/smartview/a.md", folder)).toBe(true);
    expect(pathUnder("C:\\Users\\hamst\\.t3\\projects\\smartview\\drafts/a.md", folder)).toBe(true);
  });

  test("a drive path compares case-insensitively, a Unix path does not", () => {
    expect(pathUnder("c:/users/HAMST/.t3/projects/smartview/a.md", "C:\\Users\\hamst\\.t3\\projects\\smartview")).toBe(true);
    expect(pathUnder("/root/task/A.md", "/root/task")).toBe(true);
    expect(pathUnder("/root/Task/a.md", "/root/task")).toBe(false);
  });

  test("a sibling with a shared prefix is outside", () => {
    expect(pathUnder("C:\\Users\\hamst\\.t3\\projects\\smartview-old\\a.md", "C:\\Users\\hamst\\.t3\\projects\\smartview")).toBe(false);
    expect(pathUnder("/root/task-old/a.md", "/root/task")).toBe(false);
  });

  test("a trailing separator on the folder changes nothing", () => {
    expect(pathUnder("/root/task/a.md", "/root/task/")).toBe(true);
    expect(pathUnder("C:\\Users\\u\\task\\a.md", "C:\\Users\\u\\task\\")).toBe(true);
  });

  test("the folder itself and an empty folder", () => {
    expect(pathUnder("/root/task", "/root/task")).toBe(true);
    expect(pathUnder("/root/task/a.md", "")).toBe(false);
  });
});
