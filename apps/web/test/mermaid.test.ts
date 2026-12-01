// #326: local on-demand Mermaid diagram rendering, SVG second-pass sanitization, and lazy-load guards.
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { markdownDoc } from "../src/markdown-doc.ts";
import { markdown } from "../src/markdown.ts";
import {
  _setMermaidLoaderForTest,
  formatMermaidError,
  hasMermaidBlocks,
  MermaidLoadError,
  MermaidSyntaxError,
  readMermaidTheme,
  renderMermaid,
  sanitizeMermaidSvg,
  type MermaidApi,
} from "../src/mermaid.ts";
import { hydrateMermaid } from "../src/mermaid-view.tsx";

afterEach(() => {
  _setMermaidLoaderForTest(null);
});

describe("mermaid placeholder emission", () => {
  test("markdownDoc emits an escaped .md-mermaid placeholder for ```mermaid while leaving other fences on hl.ts", () => {
    const html = markdownDoc("```mermaid\nflowchart TB\n  A[\"a < b\"] --> B\n```\n\n```ts\nconst x = 1;\n```");
    expect(html).toContain('<div class="md-mermaid" data-mermaid="1"><pre class="md-code md-mermaid-src" data-lang="mermaid"><code>flowchart TB\n  A["a &lt; b"] --&gt; B</code></pre></div>');
    expect(html).toContain('<pre class="md-code" data-lang="ts">');
    expect(html).toContain('<span class="tk-k">const</span>');
  });

  test("markdown (chat bubbles) emits .md-mermaid only for ```mermaid fences and preserves plain code blocks", () => {
    const mmd = markdown("```mermaid\ngraph LR\n  A --> B\n```", "Copy");
    expect(mmd).toContain('<div class="md-mermaid" data-mermaid="1"><pre class="md-code md-mermaid-src" data-lang="mermaid"><code>graph LR\n  A --&gt; B</code></pre></div>');
    const plain = markdown("```\nx < y\n```");
    expect(plain).toBe("<pre><code>x &lt; y</code></pre>");
    const withCopy = markdown("```ts\nx < y\n```", "Copy");
    expect(withCopy).toContain('<div class="codeblock"><pre><code>x &lt; y</code></pre>');
  });
});

describe("second-pass SVG sanitization", () => {
  test("strips scripts, event handlers, dangerous URIs, iframes, animations, and external CSS urls", () => {
    const dirty = [
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" viewBox="0 0 200 100">',
      '<style>@import url("https://evil.example/x.css"); .node { fill: red; background: url(https://evil.example/a.png); } .ok { marker-end: url(#arrow); }</style>',
      "<script>alert('xss')</script>",
      '<iframe src="https://evil.example"></iframe>',
      '<object data="javascript:alert(1)"></object>',
      '<a href="javascript:alert(1)" xlink:href="https://evil.example" onclick="evil()">',
      '<rect width="40" height="20" style="fill: blue; background: expression(alert(1));" onmouseover="steal()"/>',
      "</a>",
      '<g><path d="M0 0 L10 10" marker-end="url(#arrow)" /><use href="#node1" /><animate attributeName="x" from="0" to="10" /></g>',
      "</svg>",
    ].join("");
    const safe = sanitizeMermaidSvg(dirty);
    expect(safe).toContain("<svg");
    expect(safe).not.toContain("<script");
    expect(safe).not.toContain("<iframe");
    expect(safe).not.toContain("<object");
    expect(safe).not.toContain("<animate");
    expect(safe).not.toMatch(/\bon(load|click|mouseover)\s*=/i);
    expect(safe).not.toContain("javascript:");
    expect(safe).not.toContain("https://evil.example");
    expect(safe).not.toContain("@import");
    expect(safe).not.toContain("expression(");
    // Safe SVG geometry and internal fragment references are preserved.
    expect(safe).toContain('marker-end="url(#arrow)"');
    expect(safe).toContain('href="#node1"');
    expect(safe).toContain('<path d="M0 0 L10 10"');
  });

  test("preserves Mermaid HTML5 foreignObject labels with <br> while stripping nested scripts", () => {
    const htmlLabelSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80"><g><foreignObject width="180" height="60"><div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel">Line 1<br>Line 2<script>alert(1)</script></span></div></foreignObject></g></svg>';
    const safe = sanitizeMermaidSvg(htmlLabelSvg);
    expect(safe).toContain("Line 1");
    expect(safe).toContain("Line 2");
    expect(safe).not.toContain("<script");
  });

  test("rejects non-SVG or empty output", () => {
    expect(() => sanitizeMermaidSvg("")).toThrow();
    expect(() => sanitizeMermaidSvg("<div>not svg</div>")).toThrow();
  });
});

describe("on-demand loading and strict Mermaid configuration", () => {
  test("app.js does not bundle mermaid", () => {
    const appJs = readFileSync(join(import.meta.dir, "../static/app.js"), "utf8");
    // Mermaid's runtime internals (mermaidAPI / dagre / cytoscape / elk) must never land in app.js.
    expect(appJs).not.toContain("mermaidAPI");
    expect(appJs).not.toContain("suppressErrorRendering:!1");
    expect(appJs).not.toContain("cytoscape-fcose");
    // Static mermaid.js exists alongside app.js as its own on-demand asset.
    const mermaidJs = readFileSync(join(import.meta.dir, "../static/mermaid.js"), "utf8");
    expect(mermaidJs.length).toBeGreaterThan(100_000);
  });

  test("a view with no mermaid blocks never loads /app/mermaid.js", () => {
    let calls = 0;
    _setMermaidLoaderForTest(async () => {
      calls++;
      return { initialize() {}, async render() { return { svg: "<svg></svg>" }; } };
    });
    const fakeNoDiagramRoot = {
      querySelector: () => null,
      querySelectorAll: () => [],
    } as unknown as ParentNode;
    expect(hasMermaidBlocks(fakeNoDiagramRoot)).toBe(false);
    const cleanup = hydrateMermaid(fakeNoDiagramRoot);
    cleanup();
    expect(calls).toBe(0);
  });

  test("renderMermaid enforces securityLevel strict, suppressErrorRendering true, theme tokens, and sanitizes SVG", async () => {
    let initConfig: Record<string, unknown> | undefined;
    let loadCalls = 0;
    let renderCalls = 0;
    const mockApi: MermaidApi = {
      initialize(cfg) {
        initConfig = cfg;
      },
      async render(_id, text) {
        renderCalls++;
        if (text.includes("BROKEN")) throw new Error("Syntax error in text\nline 2");
        return { svg: '<svg viewBox="0 0 10 10" onclick="bad()"><g><text>OK</text></g></svg>' };
      },
    };
    _setMermaidLoaderForTest(async () => {
      loadCalls++;
      return mockApi;
    });

    const theme = readMermaidTheme();
    const svg = await renderMermaid("flowchart TB\nA-->B", theme);
    expect(loadCalls).toBe(1);
    expect(renderCalls).toBe(1);
    expect(initConfig?.securityLevel).toBe("strict");
    expect(initConfig?.startOnLoad).toBe(false);
    expect(initConfig?.suppressErrorRendering).toBe(true);
    expect(initConfig?.theme).toBe("base");
    expect(svg).toContain("<svg");
    expect(svg).not.toContain("onclick");

    // Second render with identical source & theme uses cache without re-invoking mermaid.render.
    const cached = await renderMermaid("flowchart TB\nA-->B", theme);
    expect(cached).toBe(svg);
    expect(renderCalls).toBe(1);

    // Syntax error maps to MermaidSyntaxError with concise diagnostic text.
    await expect(renderMermaid("BROKEN DIAGRAM", theme)).rejects.toBeInstanceOf(MermaidSyntaxError);
  });

  test("load failure maps to MermaidLoadError and clears cache so Retry can succeed", async () => {
    let attempt = 0;
    _setMermaidLoaderForTest(async () => {
      attempt++;
      if (attempt === 1) throw new Error("network offline");
      return {
        initialize() {},
        async render() {
          return { svg: "<svg><g/></svg>" };
        },
      };
    });
    const theme = readMermaidTheme();
    await expect(renderMermaid("graph TD\nA-->B", theme)).rejects.toBeInstanceOf(MermaidLoadError);
    const recovered = await renderMermaid("graph TD\nA-->B", theme);
    expect(recovered).toContain("<svg");
    expect(attempt).toBe(2);
    expect(formatMermaidError(new Error("line 1\n  line 2  \n\nline 3\nline 4"))).toBe("line 1 — line 2 — line 3");
  });
});
