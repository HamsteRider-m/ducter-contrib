// #326: Workbench -> Files formatted preview for .md / .markdown / .mdx files.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { isMarkdownPath } from "../src/workbench.tsx";

describe("Workbench Markdown preview", () => {
  test("recognizes .md, .markdown, and .mdx case-insensitively and ignores other extensions", () => {
    for (const p of ["README.md", "docs/design.MD", "notes/spec.markdown", "guide/intro.mdx", "a/b.MdX"]) {
      expect(isMarkdownPath(p)).toBe(true);
    }
    for (const p of ["src/app.ts", "README", "notes.txt", "README.md.bak", "diagram.mmd", "data.json"]) {
      expect(isMarkdownPath(p)).toBe(false);
    }
  });

  test("uses shared Btn toggle and MarkdownHtml preview alongside Edit and raw code view", () => {
    const src = readFileSync(new URL("../src/workbench.tsx", import.meta.url), "utf8");
    expect(src).toContain('import { MarkdownHtml } from "./mermaid-view.tsx";');
    expect(src).toContain('label={f.source ? t("file.formatted") : t("file.source")}');
    expect(src).toContain('<MarkdownHtml class="wb-md fv-doc" html={mdHtml} />');
  });
});
