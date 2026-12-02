// D206/D356, #283: readShown reads one file a task may show — only from the task's own folders —
// on the computer the task runs on. A link that names a Windows drive must resolve on a win32
// worker however it was written (file:///C:/…, C:/…, C:\…, ~\…), and containment compares paths
// the way Windows does (either separator, a drive case-insensitive), without widening what is
// readable: a sibling with a shared prefix, a `..` escape or another drive stays outside. The
// win32 semantics are exercised with path.win32 injected — no Windows machine needed; the POSIX
// cases below are the unchanged behaviour.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, win32 } from "node:path";
import { readShown, ShownFail, shownRoots, within, type ShownFile } from "../src/shown.ts";

const text = (f: ShownFile) => new TextDecoder().decode(f.bytes);

/** readShown(…) refusing with exactly this code (its message is a sentence, not an enum). */
const refuses = (fn: () => ShownFile, code: string) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ShownFail);
    expect((e as ShownFail).code).toBe(code);
    return;
  }
  throw new Error("expected a refusal");
};

describe("readShown on POSIX (the unchanged rules)", () => {
  let dir: string;
  const cwd = () => join(dir, "task");
  const data = () => join(dir, "data");
  const opts = () => ({ dataDir: data() });
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "ducter-shown-"));
    mkdirSync(cwd(), { recursive: true });
    mkdirSync(join(dir, "task-old"), { recursive: true });
    mkdirSync(join(data(), "scratch", "t1"), { recursive: true });
    mkdirSync(data(), { recursive: true });
    writeFileSync(join(cwd(), "a.md"), "hi");
    writeFileSync(join(dir, "task-old", "a.md"), "sibling");
    writeFileSync(join(dir, "secret.md"), "secret");
    writeFileSync(join(data(), "log.json"), "{}");
    writeFileSync(join(data(), "scratch", "t1", "ok.md"), "scratch");
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("a relative name reads from the task's working folder", () => {
    const f = readShown({ path: "a.md", cwd: cwd(), taskId: "t1" }, opts());
    expect(f.name).toBe("a.md");
    expect(text(f)).toBe("hi");
  });

  test("an absolute path inside the working folder reads", () => {
    const f = readShown({ path: join(cwd(), "a.md"), cwd: cwd(), taskId: "t1" }, opts());
    expect(text(f)).toBe("hi");
  });

  test("a sibling with a shared prefix is outside", () => {
    refuses(() => readShown({ path: join(dir, "task-old", "a.md"), cwd: cwd(), taskId: "t1" }, opts()), "outside");
  });

  test("a `..` escape resolves out and is refused", () => {
    refuses(() => readShown({ path: join(cwd(), "..", "secret.md"), cwd: cwd(), taskId: "t1" }, opts()), "outside");
  });

  test("~/ expands to the home", () => {
    writeFileSync(join(dir, "home.md"), "home");
    // The home is this task's working folder (a folder task over the home folder), so the
    // expanded path is inside the roots; a ~/ file anywhere else stays outside, as before.
    const f = readShown({ path: "~/home.md", cwd: dir, taskId: "t1" }, { ...opts(), homedir: () => dir });
    expect(text(f)).toBe("home");
  });

  test("the task's own scratch reads, even with no working folder", () => {
    const f = readShown({ path: "scratch/t1/ok.md", cwd: "", taskId: "t1" }, opts());
    expect(text(f)).toBe("scratch");
  });

  test("a folder task over the home folder still can't read Ducter's own data", () => {
    // cwd = dir holds the data folder inside it: the file is inside the working folder, but it is
    // the data folder's own file, and only the task's scratch/evidence there are readable.
    refuses(() => readShown({ path: join(data(), "log.json"), cwd: dir, taskId: "t1" }, opts()), "outside");
  });

  test("a symlink pointing outside resolves out and is refused", () => {
    symlinkSync(join(dir, "secret.md"), join(cwd(), "link.md"));
    refuses(() => readShown({ path: "link.md", cwd: cwd(), taskId: "t1" }, opts()), "outside");
  });

  test("a missing file says missing; a directory is not a file", () => {
    refuses(() => readShown({ path: "nope.md", cwd: cwd(), taskId: "t1" }, opts()), "missing");
    refuses(() => readShown({ path: ".", cwd: cwd(), taskId: "t1" }, opts()), "missing");
  });

  test("POSIX comparisons are case-sensitive and keep `\\` a plain character", () => {
    expect(within("/root/task", "/root/task/a.md", posix)).toBe(true);
    expect(within("/root/task", "/root/Task/a.md", posix)).toBe(false);
    expect(within("/root/task", "/root/task-old/a.md", posix)).toBe(false);
    expect(within("/root/task", "/root/task\\a.md", posix)).toBe(false);
  });
});

describe("readShown on win32 (path.win32 injected, no Windows machine needed)", () => {
  const home = () => "C:\\Users\\u";
  const opts = () => ({ dataDir: "C:\\data", codexHome: "C:\\Users\\u\\.codex", path: win32, homedir: home });

  test("the URL's own leading slash is gone before the drive is read", () => {
    // The file does not exist (this is a POSIX machine); the stripped path is the one named.
    refuses(() => readShown({ path: "/C:/Users/u/x.md", cwd: "C:\\Users\\u", taskId: "t1" }, opts()), "missing");
    const said = (() => {
      try {
        readShown({ path: "/C:/Users/u/x.md", cwd: "C:\\Users\\u", taskId: "t1" }, opts());
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    })();
    expect(said).toContain("C:/Users/u/x.md: no such file");
    expect(said).not.toContain("/C:/Users/u/x.md: no such file");
  });

  test("~\\ expands to the Windows home", () => {
    const said = (() => {
      try {
        readShown({ path: "~\\notes\\x.md", cwd: "C:\\Users\\u", taskId: "t1" }, opts());
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    })();
    expect(said).toContain("C:\\Users\\u\\notes\\x.md: no such file");
  });

  test("on POSIX /C:/… is a real path and keeps its slash", () => {
    const said = (() => {
      try {
        readShown({ path: "/C:/x", cwd: "/tmp", taskId: "t1" }, { dataDir: "/tmp" });
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    })();
    expect(said).toContain("/C:/x: no such file");
  });

  test("within compares the way Windows does: either separator, a drive case-insensitive", () => {
    expect(within("C:\\Users\\u\\task", "C:\\Users\\u\\task\\a.md", win32)).toBe(true);
    expect(within("C:\\Users\\u\\task", "c:/users/u/task/a.md", win32)).toBe(true);
    expect(within("C:\\Users\\u\\task", "C:\\Users\\u\\TASK", win32)).toBe(true);
    expect(within("C:\\Users\\u\\task\\", "C:\\Users\\u\\task\\a.md", win32)).toBe(true);
    expect(within("C:\\Users\\u\\task", "C:\\Users\\u\\task\\drafts\\a.md", win32)).toBe(true);
  });

  test("nothing outside the folder is read: a shared prefix, another drive, a `..` escape", () => {
    expect(within("C:\\Users\\u\\task", "C:\\Users\\u\\task-old\\a.md", win32)).toBe(false);
    expect(within("C:\\Users\\u\\task", "D:\\Users\\u\\task\\a.md", win32)).toBe(false);
    // A `..` escape is resolved out by readShown's realpath before within sees it; landed out:
    expect(within("C:\\Users\\u\\task", "C:\\Users\\u\\secret.md", win32)).toBe(false);
  });

  test("shownRoots uses the win32 module the same way", () => {
    const roots = shownRoots({ cwd: "C:\\Users\\u\\task", taskId: "t1" }, opts());
    expect(roots).toEqual([
      "C:\\Users\\u\\task",
      "C:\\data\\scratch\\t1",
      "C:\\data\\evidence\\t1",
      "C:\\Users\\u\\.codex\\generated_images",
    ]);
  });
});
// #390: Antigravity draws now, but its pictures live under ~/.gemini/antigravity-cli/brain/<conversation>/,
// a tree that also holds other conversations' transcripts and uploads. That tree is not a shown root:
// a picture from there is refused with the one fix (copy it into the evidence folder, #309).
describe("an Antigravity picture is shown only after it is copied into the evidence folder", () => {
  let dir: string;
  const home = () => join(dir, "home");
  const data = () => join(dir, "data");
  const brain = () => join(home(), ".gemini", "antigravity-cli", "brain", "conv-1");
  const opts = () => ({ dataDir: data(), homedir: home, codexHome: join(home(), ".codex") });
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "ducter-shown-agy-"));
    mkdirSync(brain(), { recursive: true });
    mkdirSync(join(data(), "evidence", "t1"), { recursive: true });
    writeFileSync(join(brain(), "cat.png"), "png");
    writeFileSync(join(brain(), "transcript.md"), "another conversation");
    writeFileSync(join(data(), "evidence", "t1", "cat.png"), "png");
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("the brain tree is not a root: its picture and its transcripts are refused, saying what to do", () => {
    expect(shownRoots({ cwd: "", taskId: "t1" }, opts()).some((r) => r.includes("antigravity-cli"))).toBe(false);
    refuses(() => readShown({ path: join(brain(), "cat.png"), cwd: "", taskId: "t1" }, opts()), "outside");
    refuses(() => readShown({ path: join(brain(), "transcript.md"), cwd: "", taskId: "t1" }, opts()), "outside");
    refuses(() => readShown({ path: "~/.gemini/antigravity-cli/brain/conv-1/cat.png", cwd: "", taskId: "t1" }, opts()), "outside");
  });

  test("the same picture copied into the task's evidence folder is shown", () => {
    const f = readShown({ path: join(data(), "evidence", "t1", "cat.png"), cwd: "", taskId: "t1" }, opts());
    expect(f.name).toBe("cat.png");
    expect(text(f)).toBe("png");
  });
});
