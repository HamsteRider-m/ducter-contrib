// #379 (D-PENDING): a Keep's round-done ask in the conversation is never answered blind: the Keep's
// title links its page, one line says what the round did, and Details holds its report, evidence
// and task. Drawn by the real view (Preact into a small DOM, the harness of ask-files-254).
import { afterAll, expect, test } from "bun:test";

class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  constructor(public nodeType: number) {}
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling(): Node_ | null {
    const p = this.parentNode;
    if (!p) return null;
    return p.childNodes[p.childNodes.indexOf(this) + 1] ?? null;
  }
  get previousSibling(): Node_ | null {
    const p = this.parentNode;
    if (!p) return null;
    return p.childNodes[p.childNodes.indexOf(this) - 1] ?? null;
  }
  appendChild(n: Node_) {
    return this.insertBefore(n, null);
  }
  append(...ns: Node_[]) {
    for (const n of ns) this.appendChild(n);
  }
  insertBefore(n: Node_, ref: Node_ | null) {
    if (n.parentNode) n.parentNode.removeChild(n);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (i < 0) this.childNodes.push(n);
    else this.childNodes.splice(i, 0, n);
    n.parentNode = this;
    return n;
  }
  removeChild(n: Node_) {
    const i = this.childNodes.indexOf(n);
    if (i >= 0) this.childNodes.splice(i, 1);
    n.parentNode = null;
    return n;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  contains(n: Node_ | null): boolean {
    for (let x = n; x; x = x.parentNode) if (x === this) return true;
    return false;
  }
  addEventListener() {}
  removeEventListener() {}
  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join("");
  }
  set textContent(v: string) {
    this.childNodes = [];
    if (v) this.appendChild(new Text_(v));
  }
}
class Text_ extends Node_ {
  constructor(public data: string) {
    super(3);
  }
  override get textContent() {
    return this.data;
  }
  get nodeValue() {
    return this.data;
  }
  set nodeValue(v: string) {
    this.data = v;
  }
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
  get nodeName() {
    return this.localName.toUpperCase();
  }
  get children(): El[] {
    return this.childNodes.filter((c): c is El => c instanceof El);
  }
  scrollWidth = 0;
  clientWidth = 0;
  scrollHeight = 0;
  clientHeight = 0;
  offsetWidth = 0;
  offsetHeight = 0;
  scrollTop = 0;
  scrollLeft = 0;
  get tagName() {
    return this.nodeName;
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = String(v);
  }
  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k: string) {
    delete this.attrs[k];
  }
  hasAttribute(k: string) {
    return k in this.attrs;
  }
  getBoundingClientRect() {
    return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  getContext() {
    return { measureText: () => ({ width: 0 }), font: "" } as never;
  }
  focus() {}
  blur() {}
  scrollTo() {}
  scrollIntoView() {}
  animate() {
    return { finished: Promise.resolve(), cancel() {}, onfinish: null };
  }
  closest() {
    return null;
  }
  matches() {
    return false;
  }
  get classList() {
    return { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  /** Every element under this one, depth first. */
  all(): El[] {
    const out: El[] = [];
    const go = (n: Node_) => {
      for (const c of n.childNodes)
        if (c instanceof El) {
          out.push(c);
          go(c);
        }
    };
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
  addEventListener() {},
  removeEventListener() {},
  activeElement: null,
  querySelector: () => null,
  querySelectorAll: () => [],
  getElementById: () => null,
  visibilityState: "visible",
  hasFocus: () => true,
};
const g = globalThis as Record<string, unknown>;
const had = { document: g.document, matchMedia: g.matchMedia, requestAnimationFrame: g.requestAnimationFrame, addEventListener: g.addEventListener, removeEventListener: g.removeEventListener, location: g.location, history: g.history, localStorage: g.localStorage };
let viewportWidth = 1180;
const media = (q: string) => {
  const min = /min-width:\s*(\d+)px/.exec(q);
  const max = /max-width:\s*(\d+)px/.exec(q);
  return min ? viewportWidth >= Number(min[1]) : max ? viewportWidth <= Number(max[1]) : false;
};
g.document ??= doc;
g.matchMedia = (q: string) => ({ matches: media(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
g.requestAnimationFrame ??= (f: () => void) => setTimeout(f, 0);
g.cancelAnimationFrame ??= (h: number) => clearTimeout(h);
g.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
g.IntersectionObserver ??= g.ResizeObserver;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.getComputedStyle ??= () => ({ getPropertyValue: () => "", fontSize: "16px", lineHeight: "24px", paddingTop: "0px", paddingBottom: "0px", display: "flex", visibility: "visible" });
g.scrollTo ??= () => {};
g.location = { hash: "", pathname: "/app", href: "http://127.0.0.1/app", search: "" };
g.history = { length: 2, state: null, replaceState() {}, pushState() {}, back() {} };
const mem = new Map<string, string>();
g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };


afterAll(async () => {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  A.S = new Store();
  A.conn = undefined;
  A.onRepaint = undefined;
  A.route = { name: "conv" };
  mem.clear();
  Object.assign(g, had);
});

const ROUND_REPORT = "Ducter: #11230 已合并到 main，CI 全绿（42 项检查通过）。不用再看了。";
const keepAsk = (round?: Record<string, unknown>) =>
  ({
    decisionId: "dk1",
    question: "「看着 #11230 直到合并」这一轮说做完了。结束它吗？",
    goLabel: "结束",
    holdLabel: "再看 6 轮",
    defaultOption: "go",
    reversible: true,
    defaultAt: new Date(Date.now() + 24 * 3_600_000).toISOString(),
    seq: 1,
    keep: { id: "kp_1", title: "看着 #11230 直到合并", ask: "stall", ...(round ? { round } : {}) },
  }) as never;

async function setUp() {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const { strings } = await import("../src/i18n.ts");
  A.S = new Store();
  A.L = strings("zh");
  A.base = "http://127.0.0.1/";
  A.send = (() => true) as never;
  A.route = { name: "conv" };
  A.S.tasks.set("t_loop", { id: "t_loop", card: { taskId: "t_loop", title: "看着 #11230 直到合并", persona: "default", attention: "blocked" } } as never);
  return A;
}

test("#379: the round-done ask in the conversation says what the round did, links the Keep, and has Details", async () => {
  const A = await setUp();
  const { Ask } = await import("../src/views.tsx");
  const { render, h } = await import("preact");
  const d = keepAsk({
    line: "#11230 已合并，CI 全绿",
    report: ROUND_REPORT,
    evidence: [{ kind: "url", label: "#11230", ref: "https://github.com/nowledge-co/mem/pull/11230" }],
    taskId: "t_loop",
    done: true,
  });
  const conv = new El("div");
  render(h(Ask, { d }), conv as never);
  await new Promise((r) => setTimeout(r, 10));
  let all = conv.all();
  const cls = (e: El) => e.attrs.class ?? "";
  // The Keep's title above the question is the way to its page (as in Tasks), named for a reader.
  const asker = all.find((e) => e.localName === "button" && cls(e).includes("keep-ask"));
  expect(asker).toBeTruthy();
  expect(asker!.textContent).toContain("看着 #11230 直到合并");
  expect(asker!.attrs["aria-label"]).toBe("打开「看着 #11230 直到合并」");
  // What the round did, one line under the question, before the buttons.
  const line = all.find((e) => cls(e).includes("keep-round-line"));
  expect(line?.textContent).toBe("这一轮：#11230 已合并，CI 全绿");
  const q = all.findIndex((e) => cls(e).includes("ask-words"));
  const at = all.findIndex((e) => cls(e).includes("keep-round-line"));
  const tray = all.findIndex((e) => cls(e).includes("tray"));
  expect(at).toBeGreaterThan(q);
  expect(tray).toBeGreaterThan(at);
  // Details is offered (no task asks, the round is what it shows), closed at first.
  const det = all.find((e) => e.localName === "button" && e.attrs["aria-expanded"] !== undefined && (e.textContent ?? "").includes("详情"));
  expect(det).toBeTruthy();
  expect(conv.textContent).not.toContain(ROUND_REPORT);
  // Open: the round's report as written, its evidence, and its task as the way in.
  A.toggleDetails("ddk1");
  render(h(Ask, { d }), conv as never);
  await new Promise((r) => setTimeout(r, 10));
  all = conv.all();
  expect(conv.textContent).toContain(ROUND_REPORT);
  expect(all.some((e) => cls(e).includes("taskline"))).toBe(true);
  expect(conv.textContent).toContain("#11230");
  // The three choices stand; no Reply on a Keep's own ask (its page is where words about it go).
  expect(conv.textContent).toContain("结束");
  expect(conv.textContent).toContain("再看 6 轮");
  expect(conv.textContent).toContain("改结束条件");
  expect(all.some((e) => e.attrs["data-dk-reply"] !== undefined)).toBe(false);
  A.toggleDetails("ddk1");
  render(null, conv as never);
});

test("#379: a stall ask says the latest round; an older ask with no round draws as before, without Details", async () => {
  await setUp();
  const { Ask, DecisionCard } = await import("../src/views.tsx");
  const { render, h } = await import("preact");
  const conv = new El("div");
  render(h(Ask, { d: keepAsk({ line: "没有新变化。", taskId: "t_loop" }) }), conv as never);
  await new Promise((r) => setTimeout(r, 10));
  expect(conv.all().find((e) => (e.attrs.class ?? "").includes("keep-round-line"))?.textContent).toBe("最近一轮：没有新变化。");
  render(null, conv as never);
  // An ask made before #379 carries no round: no line, no Details, the Keep link still there.
  render(h(Ask, { d: keepAsk() }), conv as never);
  await new Promise((r) => setTimeout(r, 10));
  expect(conv.all().some((e) => (e.attrs.class ?? "").includes("keep-round-line"))).toBe(false);
  expect(conv.textContent).not.toContain("详情");
  expect(conv.all().some((e) => (e.attrs.class ?? "").includes("keep-ask"))).toBe(true);
  render(null, conv as never);
  // In Tasks the same card says the round too.
  const root = new El("div");
  render(h(DecisionCard, { d: keepAsk({ line: "#11230 已合并，CI 全绿", taskId: "t_loop", done: true }) }), root as never);
  await new Promise((r) => setTimeout(r, 10));
  expect(root.all().find((e) => (e.attrs.class ?? "").includes("keep-round-line"))?.textContent).toBe("这一轮：#11230 已合并，CI 全绿");
  render(null, root as never);
});
