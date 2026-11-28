// D684 (#270): Windows folder roots are split with ';', keep drive paths, and expand ~\.
import { expect, test } from "bun:test";
import { folderRoots, listFolders, type FsLike } from "../src/repos.ts";

test("DUCTER_FOLDER_ROOTS on Windows: ';' split, drive paths kept, no ':' split of C:", () => {
  const r = folderRoots({ DUCTER_FOLDER_ROOTS: "C:\\code;D:\\work;~/src" }, "C:\\Users\\u", "win32");
  expect(r).toEqual({ roots: ["C:\\code", "D:\\work", "C:\\Users\\u\\src"], explicit: true });
  // The old split would have read "C" and "\\code;D..." and dropped everything.
  expect(folderRoots({ DUCTER_FOLDER_ROOTS: "C:\\code" }, "C:\\Users\\u", "win32").roots).toEqual(["C:\\code"]);
  expect(folderRoots({}, "C:\\Users\\u", "win32")).toEqual({ roots: ["C:\\Users\\u"], explicit: false });
});

test("listFolders lists a Windows folder and refuses one outside the roots", () => {
  const fs: FsLike = {
    readdir: () => ["repo-a", "file.txt"],
    isDir: (p) => p === "C:\\code\\repo-a" || p === "C:\\code",
    real: (p) => p,
    isLink: () => false,
  };
  const ok = listFolders("C:\\code", "C:\\Users\\u", fs, 50, ["C:\\code"], "win32");
  expect(ok.ok).toBe(true);
  if (ok.ok) {
    expect(ok.folders.map((f) => f.name)).toEqual(["repo-a"]);
    expect(ok.path).toBe("C:\\code");
  }
  const out = listFolders("D:\\elsewhere", "C:\\Users\\u", fs, 50, ["C:\\code"], "win32");
  expect(out).toEqual({ ok: false, reason: "not_found", message: "There's no folder at D:\\elsewhere." });
});
