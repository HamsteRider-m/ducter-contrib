// D684 (#270): the Ducter folder's marker rule uses the platform's own paths, not "/".
import { expect, test } from "bun:test";
import { inDucterFolder } from "../src/places.ts";

test("a worktree inside the Ducter folder is marked on Windows too", () => {
  expect(inDucterFolder("C:\\Users\\u\\ducter\\worktrees\\repo\\task", "C:\\Users\\u\\ducter", "win32")).toBe(true);
  expect(inDucterFolder("C:\\Users\\u\\ducter2\\repo", "C:\\Users\\u\\ducter", "win32")).toBe(false);
  expect(inDucterFolder("/Users/u/ducter/worktrees/r/t", "/Users/u/ducter", "darwin")).toBe(true);
});
