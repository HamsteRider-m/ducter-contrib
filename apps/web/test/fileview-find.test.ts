// D242: find in a long file, and the client's side of expiring media keys.
import { expect, test } from "bun:test";
import { keyExpires, keyStale } from "@ducter/protocol";
import { FIND_MAX, findAll, textMap } from "../src/fileview-find.ts";

test("find: every match, case set aside, in order; none for an empty query; bounded", () => {
  expect(findAll("Ref ref REF", "ref")).toEqual([
    [0, 3],
    [4, 7],
    [8, 11],
  ]);
  expect(findAll("钥匙只能取这一个文件；钥匙不会过期", "钥匙")).toEqual([
    [0, 2],
    [11, 13],
  ]);
  expect(findAll("aaaa", "aa")).toEqual([
    [0, 2],
    [2, 4],
  ]);
  expect(findAll("anything", "")).toEqual([]);
  expect(findAll("x".repeat(FIND_MAX * 2), "x")).toHaveLength(FIND_MAX);
  // A lowering that changes lengths falls back to the exact case, never to wrong offsets.
  expect(findAll("İstanbul istanbul", "istanbul")).toEqual([[9, 17]]);
});

test("a key says when it ends; a pre-D242 key names no time", () => {
  const end = Date.UTC(2026, 10, 14, 12);
  const k = `${Math.floor(end / 1000).toString(36)}.abcdefghijklmnopqrstuv`;
  expect(keyExpires(k)).toBe(end);
  expect(keyStale(k, end - 120_000)).toBe(false);
  expect(keyStale(k, end - 30_000)).toBe(true);
  expect(keyExpires("abcdefghijklmnopqrstuv")).toBeUndefined();
  expect(keyStale("abcdefghijklmnopqrstuv", end)).toBe(false);
});

test("textMap skips Mermaid SVG, toolbar, and skeleton nodes while keeping document prose searchable", () => {
  const mkText = (data: string, ancestorClasses: string[]) => ({
    data,
    parentElement: {
      closest: (sel: string) => {
        const classes = sel.split(",").map((s) => s.trim());
        return classes.some((c) => c.startsWith(".") && ancestorClasses.includes(c.slice(1))) ? { tagName: "DIV" } : null;
      },
    },
  });
  const nodes = [
    mkText("Architecture", ["p"]),
    mkText("Mermaid", ["md-mermaid-bar"]),
    mkText("Drawing diagram…", ["md-mermaid-skel"]),
    mkText("SVG Node Label", ["md-mermaid-svg"]),
    mkText("Conclusion", ["p"]),
  ];
  let idx = 0;
  const fakeRoot = {
    ownerDocument: {
      createTreeWalker: (_root: unknown, _what: number, filter: { acceptNode: (n: unknown) => number }) => ({
        nextNode: () => {
          while (idx < nodes.length) {
            const n = nodes[idx++]!;
            if (filter.acceptNode(n) === 1) return n;
          }
          return null;
        },
      }),
    },
  } as unknown as Node;

  const map = textMap(fakeRoot);
  expect(map.text).toContain("Architecture");
  expect(map.text).toContain("Conclusion");
  expect(map.text).not.toContain("Mermaid");
  expect(map.text).not.toContain("Drawing diagram");
  expect(map.text).not.toContain("SVG Node Label");
});
