// D239: a Markdown file a task made, rendered as a document in the file viewer.
import { expect, test } from "bun:test";
import { markdownDoc } from "../src/markdown-doc.ts";

const REPORT = `---
task: ttl-flake
---
# Investigation: the flaky TTL test

The test **waited on real time** for a 1 s expiry. See \`cache.test.ts\`.

## What I found

| Run | Result | Time |
|---|:---:|--:|
| 1 | pass | 1.02 s |
| 2 | fail | 0.98 s |

> The machine was busy,
> so the timer fired early.

- [x] Reproduced it
- [ ] Fixed upstream
  - nested note

1. Fake clock
2. Retry

\`\`\`ts
const ttl = 1000; // ms
\`\`\`

---

![a chart](chart.png) and <script>alert(1)</script>
`;

test("a report renders as a document: headings, tables, quotes, task lists, nested lists, coloured code", () => {
  const h = markdownDoc(REPORT);
  expect(h).toContain('<pre class="md-front"><code>task: ttl-flake</code></pre>');
  expect(h).toContain("<h1>Investigation: the flaky TTL test</h1>");
  expect(h).toContain("<h2>What I found</h2>");
  expect(h).toContain("<strong>waited on real time</strong>");
  expect(h).toContain('<th style="text-align:center"><div class="c">Result</div></th>');
  expect(h).toContain('<td style="text-align:right"><div class="c">0.98 s</div></td>');
  expect(h).toContain("<blockquote><p>The machine was busy,<br>so the timer fired early.</p></blockquote>");
  expect(h).toContain('<li class="md-task done"><span class="md-check on" aria-hidden="true"></span>Reproduced it</li>');
  expect(h).toMatch(/Fixed upstream<ul><li>nested note<\/li><\/ul><\/li>/);
  expect(h).toContain("<ol><li>Fake clock</li><li>Retry</li></ol>");
  expect(h).toContain('<pre class="md-code" data-lang="ts">');
  expect(h).toContain('<span class="tk-k">const</span>');
  expect(h).toContain("<hr>");
  // A picture is its words; markup in the file is text.
  expect(h).toContain('<span class="md-pic">a chart</span>');
  expect(h).not.toContain("<script>");
  expect(h).toContain("&lt;script&gt;");
});

// D567: a wide table scrolls on its own (focusable for the keys); its first column stays while the
// rest scroll when it names the rows, never when it holds numbers or the table is two columns.
test("a wide table: its own scroller, a sticky first column when it names the rows", () => {
  const named = markdownDoc("| Product | Free | Starter |\n|---|---|---:|\n| **Mem0** | Hobby | $19 |\n| Zep | Free | $25 |");
  expect(named).toContain('<div class="md-table key" tabindex="0">');
  const numbered = markdownDoc("| Run | Pass | Cost |\n|---|---|---|\n| 1 | yes | 0.1 |\n| 2 | no | 0.2 |");
  expect(numbered).toContain('<div class="md-table" tabindex="0">');
  expect(markdownDoc("| a | b |\n|---|---|\n| x | y |\n| z | w |")).toContain('<div class="md-table" tabindex="0">');
});

test("a setext heading, an ordered list that starts later, and a link", () => {
  const h = markdownDoc("Summary\n=======\n\n3. third\n4. fourth\n\n[docs](https://ducter.dev/docs)");
  expect(h).toContain("<h1>Summary</h1>");
  expect(h).toContain('<ol start="3">');
  expect(h).toContain('<a href="https://ducter.dev/docs" target="_blank" rel="noopener noreferrer">docs</a>');
});

test("GFM strikethrough, autolinks, and loose task lists render cleanly", () => {
  const h = markdownDoc("~~deprecated~~ and https://ducter.ai/docs\n\n- [x] first\n\n- [ ] second");
  expect(h).toContain("<del>deprecated</del>");
  expect(h).toContain('<a href="https://ducter.ai/docs" target="_blank" rel="noopener noreferrer">https://ducter.ai/docs</a>');
  expect(h).toContain('<li class="md-task done"><p><span class="md-check on" aria-hidden="true"></span>first</p></li>');
  expect(h).toContain('<li class="md-task"><p><span class="md-check" aria-hidden="true"></span>second</p></li>');
});

test("escape-first protections hold under marked: raw HTML, dangerous links, quiet images, and D356 file links", () => {
  const h = markdownDoc(
    [
      "<div onclick=alert(1)>block</div>",
      "",
      "inline <img src=x onerror=alert(1)> and <script><img src=y></script>",
      "",
      "[bad](javascript:alert(1)) [data](data:text/html,hi) [rel](notes.md) ![](empty.png)",
      "",
      "[unix](/tmp/report.md) [file](file:///tmp/a%20b.md#L3) [win](C:\\Users\\u\\x.md) [home](~/notes/a.md)",
    ].join("\n"),
  );
  expect(h).not.toContain("<div onclick");
  expect(h).not.toContain("<img");
  expect(h).not.toContain("<script>");
  expect(h).toContain("&lt;div onclick=alert(1)&gt;block&lt;/div&gt;");
  expect(h).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(h).toContain("&lt;script&gt;&lt;img src=y&gt;&lt;/script&gt;");
  expect(h).toContain("[bad](javascript:alert(1))");
  expect(h).not.toContain('href="javascript:');
  expect(h).not.toContain('href="data:');
  expect(h).not.toContain('href="notes.md"');
  expect(h).not.toContain('<span class="md-pic"></span>');
  expect(h).toContain('<a href="#" class="file-link" data-path="/tmp/report.md" title="/tmp/report.md">unix</a>');
  expect(h).toContain('<a href="#" class="file-link" data-path="/tmp/a b.md" title="/tmp/a b.md">file</a>');
  expect(h).toContain('<a href="#" class="file-link" data-path="C:\\Users\\u\\x.md" title="C:\\Users\\u\\x.md">win</a>');
  expect(h).toContain('<a href="#" class="file-link" data-path="~/notes/a.md" title="~/notes/a.md">home</a>');
});
