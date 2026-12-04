// D-PENDING: the conversation's summaries in the person's Nowledge Mem, opt-in. Settings › 记忆's
// switch (off by default) with its line, the partner's word after a change, and the one offer under
// the first 想起了 from another AI tool: 打开 / Turn on and 不用了 / No thanks, never a dialog.
// The Mac draws the same (views/memtalk_test.go).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { ClientFrame, LogEvent, ServerFrame } from "@ducter/protocol";

// ---- a small DOM, just enough for Preact to draw into and for a tap to land ----
class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  listeners = new Map<string, ((e: unknown) => void)[]>();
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
  addEventListener(type: string, fn: (e: unknown) => void) {
    const key = type.toLowerCase();
    const list = this.listeners.get(key) ?? [];
    list.push(fn);
    this.listeners.set(key, list);
  }
  removeEventListener(type: string, fn: (e: unknown) => void) {
    const key = type.toLowerCase();
    this.listeners.set(key, (this.listeners.get(key) ?? []).filter((f) => f !== fn));
  }
  dispatchEvent(e: { type: string }) {
    const key = e.type.toLowerCase();
    const ev = { ...e, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} };
    for (const fn of this.listeners.get(key) ?? []) fn.call(this, ev);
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
  scrollWidth = 0;
  clientWidth = 0;
  scrollHeight = 0;
  clientHeight = 0;
  offsetWidth = 0;
  offsetHeight = 0;
  scrollTop = 0;
  scrollLeft = 0;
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
g.document = doc;
g.matchMedia = (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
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

let A: Awaited<typeof import("../src/app.ts")>["A"];
let Store: Awaited<typeof import("../src/store.ts")>["Store"];
let strings: Awaited<typeof import("../src/i18n.ts")>["strings"];
let MemTalkOffer: Awaited<typeof import("../src/recall.tsx")>["MemTalkOffer"];
let MemTalkRow: Awaited<typeof import("../src/memory.tsx")>["MemTalkRow"];
let memTalkWords: Awaited<typeof import("../src/i18n-memtalk.ts")>["memTalkWords"];
let render: typeof import("preact").render;
let h: typeof import("preact").h;
const before = { S: undefined as unknown, L: undefined as unknown, send: undefined as unknown, settings: undefined as unknown };

beforeAll(async () => {
  ({ A } = await import("../src/app.ts"));
  ({ Store } = await import("../src/store.ts"));
  ({ strings } = await import("../src/i18n.ts"));
  ({ MemTalkOffer } = await import("../src/recall.tsx"));
  ({ MemTalkRow } = await import("../src/memory.tsx"));
  ({ memTalkWords } = await import("../src/i18n-memtalk.ts"));
  ({ render, h } = await import("preact"));
  Object.assign(before, { S: A.S, L: A.L, send: A.send, settings: A.settings });
});

afterAll(() => {
  A.S = before.S as never;
  A.L = before.L as never;
  A.send = before.send as never;
  A.settings = before.settings as never;
  g.document = had.document;
  g.matchMedia = had.matchMedia;
  g.requestAnimationFrame = had.requestAnimationFrame;
  g.addEventListener = had.addEventListener;
  g.removeEventListener = had.removeEventListener;
  g.location = had.location;
  g.history = had.history;
  g.localStorage = had.localStorage;
});

const ev = (seq: number, kind: string, body: unknown, origin = "partner"): LogEvent => ({ seq, ts: new Date(Date.parse("2026-12-04T09:00:00Z") + seq * 1000).toISOString(), persona: "default", stream: "channel", origin, kind, body }) as LogEvent;

/** The conversation: a question, the answer, and its 想起了 line from Claude Code (seq 3, under 2). */
function setup(lang: "zh" | "en", settings: Record<string, unknown>) {
  const sent: ClientFrame[] = [];
  A.S = new Store();
  A.L = strings(lang);
  A.send = ((f: ClientFrame) => (sent.push(f), true)) as never;
  A.settings = { name: "Pebble", memory: true, ...settings } as never;
  for (const e of [
    ev(1, "user_msg", { text: "Cutting a HawDB release today; anything first?" }, "user"),
    ev(2, "ai_msg", { text: "Bump Cargo.toml and add the CHANGELOG entry in the same commit." }),
    ev(3, "memory_recalled", { memoryId: "m_cc", title: "HawDB release: bump Cargo.toml and CHANGELOG.md together", by: "tool", from: "Claude Code", aboutSeq: 2, replyTo: 1 }),
  ])
    A.S.applyEvent(ev(e.seq, e.kind, e.body, e.origin) as never);
  return { sent };
}

async function draw(node: ReturnType<typeof h>) {
  const root = new El("div");
  render(node, root as never);
  await new Promise((r) => setTimeout(r, 0));
  return { root, done: () => render(null, root as never) };
}
const button = (root: El, label: string) => root.all().find((e) => e.localName === "button" && e.textContent.includes(label));
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("the one offer under the first 想起了 from another AI tool", () => {
  test("waiting under that line: the sentence, 打开 and 不用了; under another line, nothing", async () => {
    setup("zh", { memTalkOffer: 3 });
    const { root, done } = await draw(h(MemTalkOffer, { seq: 2 }));
    expect(root.textContent).toContain(memTalkWords.zh["memtalk.offer"]!);
    expect(button(root, "打开")).toBeDefined();
    expect(button(root, "不用了")).toBeDefined();
    done();
    const other = await draw(h(MemTalkOffer, { seq: 1 }));
    expect(other.root.textContent).toBe("");
    other.done();
  });

  // Before any 打开 on this device (the done line is this device's own, after its tap).
  test("no offer waiting (never placed, declined, or the switch already on): nothing", async () => {
    for (const s of [{}, { memTalk: true }]) {
      setup("zh", s);
      const { root, done } = await draw(h(MemTalkOffer, { seq: 2 }));
      expect(root.textContent).toBe("");
      done();
    }
  });

  test("打开 turns the switch on and says, once, where to turn it off", async () => {
    const { sent } = setup("en", { memTalkOffer: 3 });
    const { root, done } = await draw(h(MemTalkOffer, { seq: 2 }));
    button(root, "Turn on")!.dispatchEvent({ type: "Click" });
    await tick();
    expect(sent).toContainEqual({ t: "settings_set", patch: { memTalk: true } });
    // The home answers: on, and the offer settled.
    A.settings = { ...A.settings!, memTalk: true, memTalkOffer: undefined } as never;
    render(h(MemTalkOffer, { seq: 2 }), root as never);
    await tick();
    expect(root.textContent).toBe(memTalkWords.en["memtalk.offer.done"]!);
    done();
  });

  test("不用了 settles it for good: the line goes, and the home is told", async () => {
    const { sent } = setup("zh", { memTalkOffer: 3 });
    const { root, done } = await draw(h(MemTalkOffer, { seq: 2 }));
    button(root, "不用了")!.dispatchEvent({ type: "Click" });
    await tick();
    expect(sent).toContainEqual({ t: "settings_set", patch: { memTalkDecline: true } });
    render(h(MemTalkOffer, { seq: 2 }), root as never);
    await tick();
    expect(root.textContent).toBe("");
    done();
  });
});

describe("Settings › 记忆's switch", () => {
  test("off by default, with its line saying what goes and where", async () => {
    setup("zh", {});
    const { root, done } = await draw(h(MemTalkRow, {}));
    expect(root.textContent).toContain("让你别的 AI 也能找到我们聊过的");
    expect(root.textContent.replace(/[\u2060\u200b]/g, "")).toContain("聊天记录本身不存");
    const sw = root.all().find((e) => e.attrs.role === "switch") as El & { checked?: boolean };
    expect(sw.attrs.checked).toBeUndefined();
    done();
  });

  test("turning it off sends the patch and the partner's word says what stays in Mem and how to remove it", async () => {
    const { sent } = setup("en", { memTalk: true });
    const { root, done } = await draw(h(MemTalkRow, {}));
    const sw = root.all().find((e) => e.attrs.role === "switch") as El & { checked?: boolean };
    expect(sw.attrs.checked).toBe("true");
    sw.checked = false;
    sw.dispatchEvent({ type: "Change" });
    await tick();
    expect(sent).toContainEqual({ t: "settings_set", patch: { memTalk: false } });
    const { saidNow, saidClear } = await import("../src/set-grid.tsx");
    expect(saidNow("memtalk")).toBe(memTalkWords.en["said.memtalk.off"]!);
    done();
    saidClear();
  });

  test("zh and en carry the same keys", () => {
    expect(Object.keys(memTalkWords.zh).sort()).toEqual(Object.keys(memTalkWords.en).sort());
  });
});
