// Phone back navigation: tapping ‹ 对话 (Conversation) in the top bar goes straight to the
// conversation instead of calling history.back(). On Android, system Back runs backOne() which
// pushes the parent route (#onhand) onto window.history on top of #task=<id>; a subsequent tap on
// ‹ 对话 used to call history.back() and bounce right back into the task.
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Listener = (e?: unknown) => void;

class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  listeners = new Map<string, Set<Listener>>();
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
  addEventListener(type: string, fn: Listener) {
    const k = type.toLowerCase();
    let set = this.listeners.get(k);
    if (!set) this.listeners.set(k, (set = new Set()));
    set.add(fn);
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type.toLowerCase())?.delete(fn);
  }
  dispatchEvent(ev: { type: string }) {
    for (const fn of this.listeners.get(ev.type.toLowerCase()) ?? []) fn.call(this, ev);
    return true;
  }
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
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 0;
  clientHeight = 0;
  scrollWidth = 0;
  clientWidth = 0;
  offsetWidth = 0;
  offsetHeight = 0;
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
  get tagName() {
    return this.nodeName;
  }
  get children(): El[] {
    return this.childNodes.filter((c): c is El => c instanceof El);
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
  click() {
    this.dispatchEvent({ type: "Click" });
  }
  all(): El[] {
    const out: El[] = [];
    const walk = (n: Node_) => {
      for (const c of n.childNodes)
        if (c instanceof El) {
          out.push(c);
          walk(c);
        }
    };
    walk(this);
    return out;
  }
}

const g = globalThis as Record<string, unknown>;
const had = {
  document: g.document,
  matchMedia: g.matchMedia,
  requestAnimationFrame: g.requestAnimationFrame,
  cancelAnimationFrame: g.cancelAnimationFrame,
  addEventListener: g.addEventListener,
  removeEventListener: g.removeEventListener,
  location: g.location,
  history: g.history,
  localStorage: g.localStorage,
  innerWidth: g.innerWidth,
  innerHeight: g.innerHeight,
  scrollTo: g.scrollTo,
  getComputedStyle: g.getComputedStyle,
  ResizeObserver: g.ResizeObserver,
  IntersectionObserver: g.IntersectionObserver,
  ducterFold: g.ducterFold,
};

let viewportWidth = 390;
const media = (q: string) => {
  if (q.includes("any-pointer: coarse")) return true;
  if (q.includes("prefers-reduced-motion")) return true;
  const min = /min-width:\s*(\d+)px/.exec(q);
  const max = /max-width:\s*(\d+)px/.exec(q);
  return min ? viewportWidth >= Number(min[1]) : max ? viewportWidth <= Number(max[1]) : false;
};

// A real browser history stack so any accidental history.back() visibly jumps to the previous entry.
let entries: { url: string; state: unknown }[] = [{ url: "/app", state: null }];
let at = 0;
let backCalls = 0;
let onPop: (() => void) | undefined;

const hashOf = (url: string) => {
  const i = url.indexOf("#");
  return i >= 0 ? url.slice(i) : "";
};
const loc = {
  pathname: "/app",
  search: "",
  get hash() {
    return hashOf(entries[at]!.url);
  },
  set hash(h: string) {
    entries[at] = { url: `/app${h}`, state: entries[at]!.state };
  },
  get href() {
    return `http://127.0.0.1${entries[at]!.url}`;
  },
};
const hist = {
  get length() {
    return entries.length;
  },
  get state() {
    return entries[at]!.state;
  },
  pushState(state: unknown, _unused: string, url?: string | null) {
    const next = !url ? "/app" : url.startsWith("#") ? `/app${url}` : url;
    entries.splice(at + 1);
    entries.push({ url: next, state });
    at = entries.length - 1;
  },
  replaceState(state: unknown, _unused: string, url?: string | null) {
    const next = !url ? "/app" : url.startsWith("#") ? `/app${url}` : url;
    entries[at] = { url: next, state };
  },
  back() {
    backCalls++;
    if (at > 0) {
      at--;
      onPop?.();
    }
  },
};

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

const mem = new Map<string, string>();
g.document = doc;
g.matchMedia = (q: string) => ({ matches: media(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
g.requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
g.cancelAnimationFrame = (h: number) => clearTimeout(h);
g.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
g.IntersectionObserver = g.ResizeObserver;
g.addEventListener = () => {};
g.removeEventListener = () => {};
g.getComputedStyle = () => ({ getPropertyValue: () => "", fontSize: "16px", lineHeight: "24px", paddingTop: "0px", paddingBottom: "0px", display: "flex", visibility: "visible" });
g.scrollTo = () => {};
g.location = loc;
g.history = hist;
g.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size;
  },
};

const has = (e: El, cls: string) => (e.attrs.class ?? "").split(/\s+/).includes(cls);
const now = new Date().toISOString();

async function rig(width = 390) {
  viewportWidth = width;
  g.innerWidth = width;
  g.innerHeight = 844;
  delete g.ducterFold;
  entries = [{ url: "/app", state: null }];
  at = 0;
  backCalls = 0;

  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const { strings } = await import("../src/i18n.ts");
  const { K } = await import("../src/keep.tsx");
  A.S = new Store();
  A.L = strings("zh");
  A.send = (() => true) as never;
  A.S.welcomed = true;
  A.partners = undefined;
  A.partnersOpen = false;
  A.sheet = null;
  A.viewer = undefined;
  A.fileView = undefined;
  A.fileLink = undefined;
  A.live = undefined;
  K.open = "";
  A.route = { name: "conv" };
  A.receive({
    t: "on_hand",
    onHand: {
      tasks: [
        { taskId: "t1", persona: "default", title: "Task One", project: "demo", place: { kind: "none" }, harness: "claude-code", attention: "working", residency: "hot", openedAt: now, updatedAt: now },
        { taskId: "t2", persona: "default", title: "Task Two", project: "demo", place: { kind: "none" }, harness: "claude-code", attention: "working", residency: "hot", openedAt: now, updatedAt: now },
      ],
      keeps: [{ id: "kp1", title: "Daily Check", persona: "default", life: "on", run: "same", since: now, asks: 0, decisions: [], items: [], rounds: [], wakes: [], taskIds: [] }],
    },
  } as never);
  onPop = () => A.fromHash();
  return { A, K };
}

beforeEach(() => {
  viewportWidth = 390;
  entries = [{ url: "/app", state: null }];
  at = 0;
  backCalls = 0;
});

afterAll(async () => {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const { K } = await import("../src/keep.tsx");
  A.S = new Store();
  A.partners = undefined;
  A.partnersOpen = false;
  A.sheet = null;
  A.viewer = undefined;
  A.fileView = undefined;
  A.fileLink = undefined;
  A.live = undefined;
  A.route = { name: "conv" };
  K.open = "";
  mem.clear();
  for (const [k, v] of Object.entries(had)) v === undefined ? delete g[k] : (g[k] = v);
});

describe("phone ‹ 对话 back navigation", () => {
  test("Tasks ‹ 对话 goes straight to Conversation even after Android Back pushed #onhand over #task", async () => {
    const { A } = await rig(390);
    const { backOne } = await import("../src/wide.ts");
    const { OnHand } = await import("../src/views.tsx");
    const { render } = await import("preact");

    // Reproduce the Android sequence: Conversation -> Tasks -> Task 1 -> Android Back -> Tasks
    // -> Task 2 -> Android Back -> Tasks. Each backOne() pushes #onhand over #task=*.
    A.go({ name: "onhand" });
    A.go({ name: "task", id: "t1" });
    expect(backOne()).toBe(true);
    expect(A.route.name).toBe("onhand");
    A.go({ name: "task", id: "t2" });
    expect(backOne()).toBe(true);
    expect(A.route.name).toBe("onhand");
    expect(entries.map((e) => e.url)).toEqual(["/app", "/app#onhand", "/app#task=t1", "/app#onhand", "/app#task=t2", "/app#onhand"]);

    const root = new El("div");
    render(<OnHand />, root as unknown as Element);
    const back = root.all().find((e) => e.localName === "button" && has(e, "back"));
    expect(back?.textContent).toContain("对话");

    back!.click();
    expect(A.route).toEqual({ name: "conv" });
    expect(loc.hash).toBe("");
    expect(backCalls).toBe(0);
    render(null, root as unknown as Element);
  });

  test("Task detail ‹ 对话 on a phone goes straight to Conversation instead of bouncing to Tasks", async () => {
    const { A } = await rig(390);
    const { TaskView } = await import("../src/views.tsx");
    const { render } = await import("preact");

    A.go({ name: "onhand" });
    A.go({ name: "task", id: "t1" });
    expect(entries.map((e) => e.url)).toEqual(["/app", "/app#onhand", "/app#task=t1"]);

    const root = new El("div");
    render(<TaskView id="t1" />, root as unknown as Element);
    const back = root.all().find((e) => e.localName === "button" && has(e, "back"));
    expect(back?.textContent).toContain("对话");

    back!.click();
    expect(A.route).toEqual({ name: "conv" });
    expect(loc.hash).toBe("");
    expect(backCalls).toBe(0);
    render(null, root as unknown as Element);
  });

  test("Keep page ‹ 任务 still closes the Keep back to Tasks, and wide Task ‹ 任务 still goes to Tasks", async () => {
    const { A, K } = await rig(390);
    const { OnHand, TaskView } = await import("../src/views.tsx");
    const { openKeep } = await import("../src/keep.tsx");
    const { render } = await import("preact");

    A.go({ name: "onhand" });
    openKeep("kp1");
    expect(K.open).toBe("kp1");

    const root = new El("div");
    render(<OnHand />, root as unknown as Element);
    const keepBack = root.all().find((e) => e.localName === "button" && has(e, "back"));
    expect(keepBack?.textContent).toContain("任务");
    keepBack!.click();
    expect(K.open).toBe("");
    expect(A.route.name).toBe("onhand");
    render(null, root as unknown as Element);

    // Wide two-pane layout: TaskView ‹ 任务 still returns to Tasks beside the conversation.
    await rig(1180);
    A.go({ name: "task", id: "t1" });
    render(<TaskView id="t1" />, root as unknown as Element);
    const wideBack = root.all().find((e) => e.localName === "button" && has(e, "back"));
    expect(wideBack?.textContent).toContain("任务");
    wideBack!.click();
    expect(A.route.name).toBe("onhand");
    render(null, root as unknown as Element);
  });

  test("phone edgeSwipe routes through backOne() rather than raw history.back()", () => {
    const main = readFileSync(join(import.meta.dir, "../src/main.tsx"), "utf8");
    const block = main.slice(main.indexOf("edgeSwipe("), main.indexOf("{ inApp: inApp() }"));
    expect(block).toContain("if (backOne()) return;");
    expect(block).not.toContain("history.back()");
  });
});
