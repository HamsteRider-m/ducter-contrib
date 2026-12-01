// #326: local on-demand Mermaid diagram rendering under strict CSP (script-src 'self').
// Never statically imports mermaid so app.js stays lean; loads app/mermaid.js (mermaid@11.17.2,
// MIT) only when a rendered Markdown view actually contains a .md-mermaid block. Enforces
// securityLevel: "strict", suppressErrorRendering: true, and a second-pass SVG sanitizer
// (sanitizeMermaidSvg) before injecting any SVG into the DOM.
import { A } from "./app.ts";
import { currentMode } from "./theme.ts";

export interface MermaidApi {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}

export interface MermaidTheme {
  dark: boolean;
  key: string;
  themeVariables: Record<string, string | boolean>;
}

const BLOCKED_TAGS = new Set([
  "script",
  "iframe",
  "object",
  "embed",
  "applet",
  "audio",
  "video",
  "link",
  "meta",
  "base",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "frame",
  "frameset",
  "noscript",
  "template",
  "animate",
  "set",
  "animatemotion",
  "animatetransform",
  "handler",
  "listener",
]);

const URI_ATTRS = new Set(["href", "xlink:href", "src", "action", "formaction", "poster", "background", "cite", "data"]);
const SAFE_FRAGMENT = /^#[A-Za-z0-9_.:-]+$/;

function sanitizeCss(css: string): string {
  return css
    .replace(/@import\b[^;]*(;|$)/gi, "")
    .replace(/expression\s*\([^)]*\)/gi, "none")
    .replace(/(?:javascript|vbscript)\s*:/gi, "")
    .replace(/-moz-binding\s*:[^;]*(;|$)/gi, "")
    .replace(/behavior\s*:[^;]*(;|$)/gi, "")
    .replace(/url\(\s*(['"]?)(?!#)[^)]*\1\s*\)/gi, "none");
}

function sanitizeInlineStyle(val: string): string {
  const cleaned = sanitizeCss(val).trim();
  if (/expression\s*\(|javascript:|vbscript:|@import|-moz-binding|behavior\s*:/i.test(cleaned)) return "";
  return cleaned;
}

/**
 * Second-pass SVG sanitizer run after mermaid.render() (which already runs in securityLevel:
 * "strict"). Strips executable/embedded elements, event handlers, non-fragment URIs, and unsafe
 * CSS expressions/external url() references while preserving safe SVG geometry and internal
 * marker references (#...).
 */
export function sanitizeMermaidSvg(raw: string): string {
  const input = (raw ?? "").trim();
  if (!input || !/<svg\b/i.test(input)) throw new Error("Empty or invalid SVG output");

  if (typeof DOMParser !== "undefined") {
    // Parse as inert HTML5 document (never executes scripts or fetches subresources) so Mermaid's
    // HTML5 <foreignObject> labels containing <br> parse cleanly while keeping SVG casing intact.
    const doc = new DOMParser().parseFromString(input, "text/html");
    const root = doc.body.querySelector("svg");
    if (!root) throw new Error("Malformed SVG output");
    const all = [root, ...Array.from(root.querySelectorAll("*"))];
    for (const el of all) {
      if (!el.parentNode && el !== root) continue;
      const tag = (el.localName || el.tagName).toLowerCase();
      if (BLOCKED_TAGS.has(tag)) {
        el.parentNode?.removeChild(el);
        continue;
      }
      if (tag === "style") {
        el.textContent = sanitizeCss(el.textContent ?? "");
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name;
        const lower = name.toLowerCase();
        if (/^on/i.test(lower)) {
          el.removeAttribute(name);
          continue;
        }
        if (URI_ATTRS.has(lower) || lower.endsWith(":href")) {
          if (!SAFE_FRAGMENT.test(attr.value.trim())) el.removeAttribute(name);
          continue;
        }
        if (lower === "style") {
          const safe = sanitizeInlineStyle(attr.value);
          if (safe) el.setAttribute(name, safe);
          else el.removeAttribute(name);
        }
      }
    }
    return root.outerHTML;
  }

  // Non-DOM fallback (e.g. Bun unit tests without DOMParser): deterministic strip pass.
  let out = input;
  const blocked = Array.from(BLOCKED_TAGS).join("|");
  const pairRe = new RegExp(`<\\s*(${blocked})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`, "gi");
  const singleRe = new RegExp(`<\\s*(${blocked})\\b[^>]*\\/?>`, "gi");
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(pairRe, "").replace(singleRe, "");
  }
  out = out.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_m, attrs: string, body: string) => `<style${attrs}>${sanitizeCss(body)}</style>`);
  out = out.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  out = out.replace(/\s+((?:xlink:)?href|src|action|formaction|poster|background|cite|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (m, _attr: string, dq?: string, sq?: string, bare?: string) => {
    const val = (dq ?? sq ?? bare ?? "").trim();
    return SAFE_FRAGMENT.test(val) ? m : "";
  });
  out = out.replace(/\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_m, dq?: string, sq?: string) => {
    const safe = sanitizeInlineStyle(dq ?? sq ?? "");
    return safe ? ` style="${safe.replace(/"/g, "&quot;")}"` : "";
  });
  if (!/<svg\b/i.test(out)) throw new Error("Sanitized output is not an SVG");
  return out;
}

// ---------- on-demand script loader (never bundled into app.js) ----------

type MermaidLoader = () => Promise<MermaidApi>;
let libPromise: Promise<MermaidApi> | undefined;
let testLoader: MermaidLoader | null = null;

/** Test hook: injects a mock loader (or null to restore the real /app/mermaid.js script loader). */
export function _setMermaidLoaderForTest(loader: MermaidLoader | null) {
  testLoader = loader;
  libPromise = undefined;
  renderCache.clear();
  lastThemeKey = "";
}

/** True when a container holds at least one mermaid block waiting to be hydrated. */
export function hasMermaidBlocks(root: ParentNode | null | undefined): boolean {
  return !!root?.querySelector(".md-mermaid");
}

function loadScriptMermaid(): Promise<MermaidApi> {
  const g = globalThis as unknown as { mermaid?: MermaidApi };
  if (g.mermaid && typeof g.mermaid.render === "function") return Promise.resolve(g.mermaid);
  if (typeof document === "undefined") return Promise.reject(new Error("Mermaid requires a browser document"));
  const url = new URL("app/mermaid.js", A.base).href;
  return new Promise<MermaidApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-ducter-mermaid="1"]');
    if (existing) {
      if (g.mermaid && typeof g.mermaid.render === "function") return resolve(g.mermaid);
      existing.addEventListener("load", () => (g.mermaid?.render ? resolve(g.mermaid) : reject(new Error("Mermaid API unavailable"))), { once: true });
      existing.addEventListener("error", () => reject(new Error("Failed to load /app/mermaid.js")), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = url;
    s.async = true;
    s.dataset.ducterMermaid = "1";
    s.onload = () => {
      if (g.mermaid && typeof g.mermaid.render === "function") resolve(g.mermaid);
      else reject(new Error("Mermaid API unavailable"));
    };
    s.onerror = () => {
      s.remove();
      reject(new Error("Failed to load /app/mermaid.js"));
    };
    document.head.appendChild(s);
  });
}

/** Loads /app/mermaid.js once on demand; clears cache on failure so Retry can try again. */
export function loadMermaid(): Promise<MermaidApi> {
  if (!libPromise) {
    const fn = testLoader ?? loadScriptMermaid;
    libPromise = fn().catch((err) => {
      libPromise = undefined;
      throw err;
    });
  }
  return libPromise;
}

// ---------- active theme tokens live sync ----------

const FALLBACK_LIGHT = {
  bg: "#f5efe6",
  surface: "#fffaf2",
  sunken: "#ede4d7",
  ink: "#2b241d",
  inkSoft: "#594e43",
  inkMuted: "#7d7063",
  line: "#ddd2c3",
  line2: "#c7b9a6",
  accent: "#d96b38",
  onAccent: "#fffaf2",
  sans: "system-ui, -apple-system, sans-serif",
};
const FALLBACK_DARK = {
  bg: "#1f1c19",
  surface: "#2a2622",
  sunken: "#24201d",
  ink: "#f2ebe1",
  inkSoft: "#c7bdb0",
  inkMuted: "#988d80",
  line: "#3d3731",
  line2: "#544c44",
  accent: "#e58250",
  onAccent: "#1f1c19",
  sans: "system-ui, -apple-system, sans-serif",
};

/** Reads the page's active Pebble or custom theme CSS variables for Mermaid diagrams. */
export function readMermaidTheme(): MermaidTheme {
  const dark = currentMode() === "dark";
  const fb = dark ? FALLBACK_DARK : FALLBACK_LIGHT;
  const cs = typeof document !== "undefined" && typeof getComputedStyle === "function" ? getComputedStyle(document.documentElement) : null;
  const v = (name: string, fallback: string) => cs?.getPropertyValue(name).trim() || fallback;

  const bg = v("--bg", fb.bg);
  const surface = v("--surface", fb.surface);
  const sunken = v("--sunken", fb.sunken);
  const ink = v("--ink", fb.ink);
  const inkSoft = v("--ink-soft", fb.inkSoft);
  const inkMuted = v("--ink-muted", fb.inkMuted);
  const line = v("--line", fb.line);
  const line2 = v("--line-2", fb.line2);
  const accent = v("--accent", fb.accent);
  const onAccent = v("--on-accent", fb.onAccent);
  const sans = v("--sans", fb.sans);

  const key = [dark ? "d" : "l", bg, surface, sunken, ink, line, line2, accent].join("|");
  return {
    dark,
    key,
    themeVariables: {
      darkMode: dark,
      background: "transparent",
      fontFamily: sans,
      fontSize: "14px",
      primaryColor: surface,
      primaryTextColor: ink,
      primaryBorderColor: line2,
      secondaryColor: sunken,
      secondaryTextColor: ink,
      secondaryBorderColor: line,
      tertiaryColor: bg,
      tertiaryTextColor: inkSoft,
      tertiaryBorderColor: line,
      lineColor: inkSoft,
      textColor: ink,
      mainBkg: surface,
      nodeBorder: line2,
      clusterBkg: sunken,
      clusterBorder: line2,
      titleColor: ink,
      edgeLabelBackground: surface,
      actorBkg: surface,
      actorBorder: line2,
      actorTextColor: ink,
      actorLineColor: line2,
      signalColor: inkSoft,
      signalTextColor: ink,
      labelBoxBkgColor: sunken,
      labelBoxBorderColor: line,
      labelTextColor: ink,
      noteBkgColor: sunken,
      noteTextColor: ink,
      noteBorderColor: line2,
      activationBkgColor: sunken,
      activationBorderColor: accent,
      sectionBkgColor: sunken,
      altSectionBkgColor: surface,
      fillType0: surface,
      fillType1: sunken,
      fillType2: bg,
      cScale0: surface,
      cScaleLabel0: ink,
      cScale1: sunken,
      cScaleLabel1: ink,
      cScale2: accent,
      cScaleLabel2: onAccent,
      mutedTextColor: inkMuted,
    },
  };
}

/** Subscribes to light/dark paper toggles and custom theme stylesheet updates. */
export function onMermaidThemeChange(cb: (theme: MermaidTheme) => void): () => void {
  if (typeof document === "undefined") return () => {};
  let prev = readMermaidTheme().key;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const next = readMermaidTheme();
      if (next.key !== prev) {
        prev = next.key;
        cb(next);
      }
    }, 30);
  };
  const moDoc = typeof MutationObserver !== "undefined" ? new MutationObserver(check) : undefined;
  moDoc?.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style", "class"] });
  const moHead = typeof MutationObserver !== "undefined" ? new MutationObserver(check) : undefined;
  moHead?.observe(document.head, { childList: true, subtree: true, characterData: true });
  const mq = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : undefined;
  mq?.addEventListener?.("change", check);
  return () => {
    clearTimeout(timer);
    moDoc?.disconnect();
    moHead?.disconnect();
    mq?.removeEventListener?.("change", check);
  };
}

// ---------- serialized render queue + bounded SVG cache ----------

const CACHE_MAX = 64;
const renderCache = new Map<string, string>();
let renderSeq = 0;
let lastThemeKey = "";
let queue: Promise<unknown> = Promise.resolve();

export class MermaidLoadError extends Error {
  readonly kind = "load" as const;
  constructor(message: string) {
    super(message);
    this.name = "MermaidLoadError";
  }
}

export class MermaidSyntaxError extends Error {
  readonly kind = "syntax" as const;
  constructor(message: string) {
    super(message);
    this.name = "MermaidSyntaxError";
  }
}

/** Extracts a concise, plain diagnostic message from a Mermaid parse/render failure. */
export function formatMermaidError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "Unknown error");
  return msg
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(" — ")
    .slice(0, 240);
}

/**
 * Renders one Mermaid diagram with strict security and second-pass SVG sanitization.
 * Serialized because mermaid.initialize() mutates global diagram config.
 */
export function renderMermaid(source: string, theme: MermaidTheme = readMermaidTheme()): Promise<string> {
  const cacheKey = `${theme.key}\u0000${source}`;
  const cached = renderCache.get(cacheKey);
  if (cached !== undefined) return Promise.resolve(cached);

  const job = queue.then(async () => {
    const again = renderCache.get(cacheKey);
    if (again !== undefined) return again;
    let api: MermaidApi;
    try {
      api = await loadMermaid();
    } catch (err) {
      throw new MermaidLoadError(formatMermaidError(err));
    }
    if (lastThemeKey !== theme.key) {
      api.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: "base",
        darkMode: theme.dark,
        themeVariables: theme.themeVariables,
        flowchart: { useMaxWidth: true, htmlLabels: true },
        sequence: { useMaxWidth: true },
      });
      lastThemeKey = theme.key;
    }
    const id = `ducter-mmd-${++renderSeq}`;
    try {
      const res = await api.render(id, source);
      const safe = sanitizeMermaidSvg(res.svg);
      if (renderCache.size >= CACHE_MAX) renderCache.delete(renderCache.keys().next().value!);
      renderCache.set(cacheKey, safe);
      return safe;
    } catch (err) {
      throw new MermaidSyntaxError(formatMermaidError(err));
    } finally {
      if (typeof document !== "undefined") document.getElementById(`d${id}`)?.remove();
    }
  });
  queue = job.catch(() => {});
  return job;
}
