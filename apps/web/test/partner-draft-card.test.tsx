// D808 (#374, D800 (6)): a partner drawn by another, on its one card in the conversation:
// the question, the figure in its six states (a pose it has no frame for is its idle wearing that
// state's mark), what it looks after and how it talks, then 加进来 / Add it and 先不要 / Not now.
// At PARTNERS_MAX it says so and offers no Add. Drawn by the real view (Preact into a small DOM,
// the harness of ask-files-254 and keep-ask-379).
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


// Everything setUp changes on the shared app, put back as it was so files after this one start clean.
let kept: Record<string, unknown> | undefined;
// Every tree this file drew: unmounted before the globals go back, so no timer of a card left mounted
// renders later against a document that is gone (a render that throws inside preact's queue stops
// every later file's state updates from drawing).
const drawn: unknown[] = [];
const KEEP = ["L", "base", "partners", "send", "sheet", "meet", "drawnAdd", "partnersOpen", "customFigures", "draftFigures"] as const;

afterAll(async () => {
  const { render } = await import("preact");
  for (const root of drawn.splice(0)) render(null, root as never);
  await new Promise((r) => setTimeout(r, 20));
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  if (kept) for (const k of KEEP) (A as unknown as Record<string, unknown>)[k] = kept[k];
  A.S = new Store();
  A.conn = undefined;
  A.onRepaint = undefined;
  A.route = { name: "conv" };
  mem.clear();
  Object.assign(g, had);
});


const OWL = { slug: "draft-0123456789abcdef", name: "Owl", air: "安安静静的", tint: "none" as const, poses: ["idle", "working", "done"] as ("idle" | "working" | "done")[], format: "png" as const };
const card = (over: Record<string, unknown> = {}) =>
  ({
    decisionId: "dp1",
    question: "小鸮 做好了，要加进来吗？",
    goLabel: "加进来",
    holdLabel: "先不要",
    defaultOption: "hold",
    reversible: false,
    seq: 1,
    partnerDraft: { taskId: "t_draw", name: "小鸮", about: "研究资料和论文", style: "安静，条理清楚，先说结论", figure: OWL },
    ...over,
  }) as never;

async function setUp(lang: "zh" | "en" = "zh", partners = 2) {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const { strings } = await import("../src/i18n.ts");
  const a = A as unknown as Record<string, unknown>;
  kept ??= Object.fromEntries(KEEP.map((k) => [k, a[k] instanceof Map ? new Map(a[k] as Map<unknown, unknown>) : a[k]]));
  A.S = new Store();
  A.L = strings(lang);
  A.base = "http://127.0.0.1/";
  A.route = { name: "conv" };
  A.partners = Array.from({ length: partners }, (_, i) => ({ id: i ? `p${i}` : "default", name: i ? `伙伴${i}` : "Ducter", look: "sand" })) as never;
  const sent: unknown[] = [];
  A.send = ((f: unknown) => (sent.push(f), true)) as never;
  return { A, sent };
}

const draw = async (d: unknown) => {
  const { Ask } = await import("../src/views.tsx");
  const { render, h } = await import("preact");
  const conv = new El("div");
  render(h(Ask, { d: d as never }), conv as never);
  drawn.push(conv);
  await new Promise((r) => setTimeout(r, 10));
  return conv;
};
const cls = (e: El) => e.attrs.class ?? "";

test("the card: the question, the figure in its six states, its facts, Add it and Not now", async () => {
  const { A, sent } = await setUp();
  const conv = await draw(card());
  const all = conv.all();
  expect(all.find((e) => cls(e) === "q")!.textContent).toBe("小鸮做好了，要加进来吗？");
  // Six faces, each drawn from the draft's own frames; a pose it has no frame for is its idle wearing the state's mark.
  const faces = all.filter((e) => cls(e).startsWith("avatar"));
  expect(faces.length).toBe(6);
  expect(faces.every((f) => f.attrs["data-figure"] === OWL.slug)).toBe(true);
  const imgs = all.filter((e) => e.localName === "img").map((e) => e.attrs.src ?? "");
  expect(imgs.some((s) => s === `app/art/custom-fig/${OWL.slug}/working.png`)).toBe(true);
  expect(imgs.every((s) => !s.includes("waiting.png"))).toBe(true);
  const marks = all.filter((e) => cls(e).startsWith("pose-mark")).map((e) => e.attrs["data-mark"]);
  expect(marks.sort()).toEqual(["needsyou", "waiting"]);
  expect(faces.find((f) => cls(f).includes("stand-faded"))).toBeTruthy(); // napping: faded idle
  expect(conv.textContent).toContain("管：研究资料和论文");
  expect(conv.textContent).toContain("它怎么说话：安静，条理清楚，先说结论");
  // The draft is drawn, never offered among the person's own figures.
  expect(A.draftFigures.has(OWL.slug)).toBe(true);
  expect(A.customFigures.has(OWL.slug)).toBe(false);
  const btns = all.filter((e) => e.localName === "button");
  expect(btns.map((b) => b.textContent)).toEqual(["加进来", "先不要"]);
  expect(cls(btns[0]!)).toContain("primary");
  // Add it: the person's Go, and the walk into its own conversation when it arrives.

  A.addDrawn("dp1", "小鸮");
  expect(sent).toContainEqual({ t: "decide", decisionId: "dp1", option: "go" });
  expect(A.drawnAdd?.name).toBe("小鸮");
});

test("at the cap it says so and offers no Add; Not now is still there", async () => {
  await setUp("en", 8);
  const conv = await draw(card({ question: "小鸮 is ready. Add it?" }));
  expect(conv.textContent).toContain("小鸮 is ready. Add it?");
  expect(conv.textContent).toContain("You already have 8 partners, the most a home can have.");
  const btns = conv.all().filter((e) => e.localName === "button");
  expect(btns.map((b) => b.textContent)).toEqual(["Not now"]);
});

test("answered: Add it says it came, Not now that the draft stays, a newer drawing points below", async () => {
  await setUp();
  expect((await draw(card({ resolved: { decisionId: "dp1", option: "go", by: "user" } }))).textContent).toContain("小鸮来了。");
  expect((await draw(card({ resolved: { decisionId: "dp1", option: "hold", by: "user" } }))).textContent).toContain("草稿留在画它的任务里");
  const ended = await draw(card({ resolved: { decisionId: "dp1", option: "hold", by: "ended" } }));
  expect(ended.textContent).toContain("画了新的一版");
  expect(ended.all().filter((e) => e.localName === "button").length).toBe(0);
});
