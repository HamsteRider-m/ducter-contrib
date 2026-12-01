// D239: Markdown for a file a task made (a report like investigation.md), read as a document in
// the file viewer. Parsed as GFM via marked with an escape-first renderer so a file can never
// inject markup: raw HTML renders as escaped text, pictures show only their quiet alt words (a
// file's relative paths point at a folder the viewer doesn't have, and the page loads nothing
// from elsewhere under CSP), D356 file links stay links for Ducter's viewer, D567 wide tables
// scroll on their own, and fenced code keeps hl.ts syntax colouring untouched.
import { Marked, type RendererObject, type Tokens } from "marked";
import { fileLinkPath } from "@ducter/protocol/src/media.ts";
import { escHtml, hlLines } from "./hl.ts";

const esc = (s: string) => escHtml(s).replace(/"/g, "&quot;");

const fenceLang = (info: string) => {
  const w = info.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const alias: Record<string, string> = {
    typescript: "ts",
    javascript: "js",
    golang: "go",
    python: "py",
    rust: "rs",
    ruby: "rb",
    bash: "sh",
    shell: "sh",
    console: "sh",
    zsh: "sh",
    yml: "yaml",
    markdown: "md",
    html: "html",
    json: "json",
  };
  return alias[w] ?? w;
};

const plainCell = (c: string) => c.replace(/[*_`~]/g, "").trim();

const renderer: RendererObject = {
  space: () => "",
  heading({ tokens, depth }: Tokens.Heading) {
    return `<h${depth}>${this.parser.parseInline(tokens)}</h${depth}>`;
  },
  paragraph({ tokens }: Tokens.Paragraph) {
    return `<p>${this.parser.parseInline(tokens)}</p>`;
  },
  blockquote({ tokens }: Tokens.Blockquote) {
    return `<blockquote>${this.parser.parse(tokens)}</blockquote>`;
  },
  hr: () => "<hr>",
  br: () => "<br>",
  strong({ tokens }: Tokens.Strong) {
    return `<strong>${this.parser.parseInline(tokens)}</strong>`;
  },
  em({ tokens }: Tokens.Em) {
    return `<em>${this.parser.parseInline(tokens)}</em>`;
  },
  del({ tokens }: Tokens.Del) {
    return `<del>${this.parser.parseInline(tokens)}</del>`;
  },
  codespan({ text }: Tokens.Codespan) {
    const c = esc(text);
    return text.length > 28 ? `<code class="long">${c}</code>` : `<code>${c}</code>`;
  },
  code({ text, lang }: Tokens.Code) {
    const l = fenceLang(lang ?? "");
    if (l === "mermaid") {
      return `<div class="md-mermaid" data-mermaid="1"><pre class="md-code md-mermaid-src" data-lang="mermaid"><code>${escHtml(text)}</code></pre></div>`;
    }
    const html = l ? hlLines(text, `x.${l}`) : text.split("\n").map(escHtml);
    return `<pre class="md-code"${l ? ` data-lang="${esc(l)}"` : ""}><code>${html.join("\n")}</code></pre>`;
  },
  html(token: Tokens.HTML | Tokens.Tag) {
    if ("block" in token && token.block) {
      const trimmed = token.text.trim();
      return trimmed ? `<p>${escHtml(trimmed).replace(/\n/g, "<br>")}</p>` : "";
    }
    return escHtml(token.text);
  },
  image({ text }: Tokens.Image) {
    return text ? `<span class="md-pic">${escHtml(text)}</span>` : "";
  },
  link({ href, raw, text, tokens, autolink }: Tokens.Link) {
    const body = this.parser.parseInline(tokens);
    if (/^https?:\/\/\S+$/i.test(href)) {
      return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${body}</a>`;
    }
    // D356: a link to a file on the home or a worker opens in Ducter's own viewer.
    const file = fileLinkPath(href);
    if (file) {
      return `<a href="#" class="file-link" data-path="${esc(file)}" title="${esc(file)}">${body}</a>`;
    }
    return autolink ? escHtml(text) : escHtml(raw);
  },
  list(token: Tokens.List) {
    const tag = token.ordered ? "ol" : "ul";
    const start = token.ordered && token.start !== 1 && token.start !== "" ? ` start="${esc(String(token.start))}"` : "";
    return `<${tag}${start}>${token.items.map((it) => this.listitem(it)).join("")}</${tag}>`;
  },
  listitem(item: Tokens.ListItem) {
    const inner = this.parser.parse(item.tokens);
    if (item.task) {
      const box = `<span class="md-check${item.checked ? " on" : ""}" aria-hidden="true"></span>`;
      const body = inner.startsWith("<p>") ? `<p>${box}${inner.slice(3)}` : `${box}${inner}`;
      return `<li class="md-task${item.checked ? " done" : ""}">${body}</li>`;
    }
    return `<li>${inner}</li>`;
  },
  checkbox: () => "",
  table(token: Tokens.Table) {
    // D567: each cell's words in a box as wide as they need, up to a sensible measure, so a wide
    // table scrolls on its own rather than crushing its columns; the first column stays while
    // the rest scroll when it names the rows (words, not numbers).
    const key =
      token.header.length > 2 &&
      token.rows.length > 1 &&
      token.rows.every((r) => plainCell(r[0]?.text ?? "") && !/^[-+]?[\d.,%$€¥£\s/]+$/.test(plainCell(r[0]?.text ?? "")));
    const cell = (tag: "th" | "td", c: Tokens.TableCell) => {
      const a = c.align === "center" || c.align === "right" ? ` style="text-align:${c.align}"` : "";
      return `<${tag}${a}><div class="c">${this.parser.parseInline(c.tokens)}</div></${tag}>`;
    };
    const head = token.header.map((c) => cell("th", c)).join("");
    const body = token.rows.map((r) => `<tr>${r.map((c) => cell("td", c)).join("")}</tr>`).join("");
    return `<div class="md-table${key ? " key" : ""}" tabindex="0"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  },
  text(token: Tokens.Text | Tokens.Escape) {
    return "tokens" in token && token.tokens ? this.parser.parseInline(token.tokens) : escHtml(token.text);
  },
};

const md = new Marked({ gfm: true, breaks: true, renderer });

/** A Markdown file as HTML, everything escaped. */
export function markdownDoc(src: string): string {
  const norm = src.replace(/\r\n?/g, "\n");
  let body = norm;
  let front = "";
  // Front matter: shown as itself, quietly, above the document.
  const lines = norm.split("\n");
  if (lines[0]?.trim() === "---") {
    const end = lines.indexOf("---", 1);
    if (end > 0) {
      front = `<pre class="md-front"><code>${lines.slice(1, end).map(escHtml).join("\n")}</code></pre>`;
      body = lines.slice(end + 1).join("\n");
    }
  }
  return front + (md.parse(body) as string);
}
