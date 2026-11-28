// D684 (#270): the web lend sheet's third kind, rendered for real (Preact into a small DOM).
// A Windows PC asks for PowerShell, names Git for Windows, and never shows the sh Terminal.
import { afterAll, expect, test } from "bun:test";

// ---- a small DOM, just enough for Preact ----
class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  constructor(public nodeType: number) {}
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] ?? null; }
  get nextSibling(): Node_ | null { const p = this.parentNode; return p ? (p.childNodes[p.childNodes.indexOf(this) + 1] ?? null) : null; }
  get previousSibling(): Node_ | null { const p = this.parentNode; return p ? (p.childNodes[p.childNodes.indexOf(this) - 1] ?? null) : null; }
  appendChild(n: Node_) { return this.insertBefore(n, null); }
  append(...ns: Node_[]) { for (const n of ns) this.appendChild(n); }
  insertBefore(n: Node_, ref: Node_ | null) {
    if (n.parentNode) n.parentNode.removeChild(n);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n);
    n.parentNode = this;
    return n;
  }
  removeChild(n: Node_) { const i = this.childNodes.indexOf(n); if (i >= 0) this.childNodes.splice(i, 1); n.parentNode = null; return n; }
  remove() { this.parentNode?.removeChild(this); }
  contains(n: Node_ | null): boolean { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
  addEventListener() {}
  removeEventListener() {}
  get textContent(): string { return this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(v: string) { this.childNodes = []; if (v) this.appendChild(new Text_(v)); }
}
class Text_ extends Node_ {
  constructor(public data: string) { super(3); }
  override get textContent() { return this.data; }
  get nodeValue() { return this.data; }
  set nodeValue(v: string) { this.data = v; }
}
class El extends Node_ {
  attrs: Record<string, string> = {};
  style: Record<string, unknown> & { setProperty: (k: string, v: string) => void; removeProperty: (k: string) => void };
  dataset: Record<string, string> = {};
  constructor(public localName: string) {
    super(1);
    const st: Record<string, unknown> = {};
    st.setProperty = (k: string, v: string) => void (st[k] = v);
    st.removeProperty = (k: string) => void delete st[k];
    this.style = st as never;
  }
  get nodeName() { return this.localName.toUpperCase(); }
  get children(): El[] { return this.childNodes.filter((c): c is El => c instanceof El); }
  scrollWidth = 0; clientWidth = 0; scrollHeight = 0; clientHeight = 0; offsetWidth = 0; offsetHeight = 0; scrollTop = 0; scrollLeft = 0;
  get tagName() { return this.nodeName; }
  setAttribute(k: string, v: string) { this.attrs[k] = String(v); }
  getAttribute(k: string) { return this.attrs[k] ?? null; }
  removeAttribute(k: string) { delete this.attrs[k]; }
  hasAttribute(k: string) { return k in this.attrs; }
  getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  focus() {}
  blur() {}
  scrollTo() {}
  scrollIntoView() {}
  animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }
  closest() { return null; }
  matches() { return false; }
  get classList() { return { add() {}, remove() {}, toggle() {}, contains: () => false }; }
  all(): El[] {
    const out: El[] = [];
    const go = (n: Node_) => { for (const c of n.childNodes) if (c instanceof El) { out.push(c); go(c); } };
    go(this);
    return out;
  }
}
const doc = {
  createElement: (n: string) => new El(n),
  createElementNS: (_: string, n: string) => new El(n),
  createTextNode: (s: string) => new Text_(s),
  documentElement: new El("html"),
  body: new El("body"),
  head: new El("head"),
  addEventListener() {}, removeEventListener() {},
  activeElement: null,
  querySelector: () => null, querySelectorAll: () => [],
  visibilityState: "visible", hasFocus: () => true,
};
const g = globalThis as Record<string, unknown>;
const had = { document: g.document, matchMedia: g.matchMedia, requestAnimationFrame: g.requestAnimationFrame };
g.document ??= doc;
g.matchMedia ??= (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
g.requestAnimationFrame ??= (f: () => void) => setTimeout(f, 0);
g.cancelAnimationFrame ??= (h: number) => clearTimeout(h);
g.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
g.IntersectionObserver ??= g.ResizeObserver;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};

afterAll(() => Object.assign(g, had));

type Lang = "zh" | "en";

async function rig(lang: Lang) {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const { strings } = await import("../src/i18n.ts");
  A.S = new Store();
  A.L = strings(lang);
  A.lend = {
    kind: "windows",
    awaiting: false,
    frame: {
      t: "lend",
      code: "K7QM-4XPA",
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      state: "waiting",
      address: "https://hel.example.com",
      line: "curl -fsSL https://ducter.ai/install.sh | sh -s -- worker https://hel.example.com --code K7QM-4XPA",
      check: "curl -sS -m 10 https://hel.example.com/health",
      lineWindows: "& ([scriptblock]::Create((irm https://ducter.ai/install.ps1))) worker https://hel.example.com --code K7QM-4XPA",
      checkWindows: "curl.exe -sS -m 10 https://hel.example.com/health",
    },
  };
  A.devices = [];
  return A;
}

const text = (root: El) => root.textContent;

for (const lang of ["zh", "en"] as const) {
  test(`${lang}: a Windows PC gets PowerShell, Git for Windows, and no Terminal`, async () => {
    await rig(lang);
    const { LendSheet } = await import("../src/lend.tsx");
    const { render, h } = await import("preact");
    const root = new El("div");
    render(h(LendSheet as never), root as never);
    await new Promise((r) => setTimeout(r, 4));
    const t = text(root);
    expect(t).toContain(lang === "zh" ? "加一台 Windows 电脑" : "Add a Windows PC");
    expect(t).toContain(lang === "zh" ? "粘到它的 PowerShell 里" : "Paste it in its PowerShell");
    expect(t).toContain("Git for Windows");
    expect(t).toContain("([scriptblock]::Create((irm https://ducter.ai/install.ps1)))");
    expect(t).not.toContain(lang === "zh" ? "粘到它的「终端」里" : "Paste it in its Terminal");
    expect(t).not.toContain("curl -fsSL https://ducter.ai/install.sh");
    render(null, root as never);
  });
}

test("when it is here with no agent, the person's own Windows lines are shown", async () => {
  const A = await rig("en");
  A.lend = { kind: "windows", frame: { t: "lend", code: "K7QM-4XPA", expiresAt: new Date(Date.now() + 600_000).toISOString(), state: "here", device: "w1", name: "thinkpad" }, awaiting: false };
  A.devices = [{ id: "w1", name: "thinkpad", kind: "worker", home: false, state: "awake", platform: "win32-x64", harnesses: [], abilities: [] }] as never;
  const { LendSheet } = await import("../src/lend.tsx");
  const { render, h } = await import("preact");
  const root = new El("div");
  render(h(LendSheet as never), root as never);
  await new Promise((r) => setTimeout(r, 4));
  const t = text(root);
  expect(t).toContain("No AI agent is on that PC yet");
  expect(t).toContain("irm https://claude.ai/install.ps1 | iex");
  expect(t).toContain("npm install -g @openai/codex");
  render(null, root as never);
});

test("the picker offers three kinds and Windows is one of them", async () => {
  const A = await rig("en");
  A.lend = { kind: undefined };
  const { LendSheet } = await import("../src/lend.tsx");
  const { render, h } = await import("preact");
  const root = new El("div");
  render(h(LendSheet as never), root as never);
  await new Promise((r) => setTimeout(r, 4));
  const t = text(root);
  for (const w of ["A Mac", "A Linux server", "A Windows PC"]) expect(t).toContain(w);
  render(null, root as never);
});
