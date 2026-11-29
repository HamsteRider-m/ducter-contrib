// #276 part 2: 你的小应用 / Your apps, while it holds none, offers its own composer beside the
// three examples: a real labelled field and the shared send. Sending takes exactly the path an
// idea tap takes — the person's own words in the conversation (no app-ask framing), the shelf
// closed, the conversation shown — and nothing else: no client-side app, no task.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AppIdea } from "@ducter/protocol";

// ---- a small DOM, just enough for Preact to draw into and for a key and a tap to land ----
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
  addEventListener(type: string, fn: (e: unknown) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, fn: (e: unknown) => void) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn));
  }
  // Preact's proxy reads the event's own type to find its handler, so the type is the one the
  // listener was registered with (lowercased for a real DOM's `input`, cased for `onKeyDown`).
  // The event bubbles, as a real one does: the sheet's own Escape handler is on an ancestor.
  dispatchEvent(e: { type: string }) {
    const want = e.type.toLowerCase();
    let stop = false;
    const ev = { ...e, target: this, currentTarget: this, preventDefault() {}, stopPropagation() { stop = true; } };
    for (let n: Node_ | null = this; n && !stop; n = n.parentNode) {
      for (const [type, list] of n.listeners) {
        if (type.toLowerCase() !== want) continue;
        ev.type = type;
        ev.currentTarget = n;
        for (const fn of list) fn.call(n, ev);
      }
    }
    return !stop;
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

type Lang = "zh" | "en";
let A: Awaited<typeof import("../src/app.ts")>["A"];
let Store: Awaited<typeof import("../src/store.ts")>["Store"];
let strings: Awaited<typeof import("../src/i18n.ts")>["strings"];
let AppsShelf: Awaited<typeof import("../src/apps-shelf.tsx")>["AppsShelf"];
let AP: Awaited<typeof import("../src/apps.tsx")>["AP"];
let appWords: Awaited<typeof import("../src/i18n-apps.ts")>["appWords"];
let spoken: Awaited<typeof import("../src/format.ts")>["spoken"];
let render: typeof import("preact").render;
let h: typeof import("preact").h;
// The app's own methods, put back after the file: this test stubs them to watch taps, and a stub
// left behind would break every later file in the same process.
let orig: { send: typeof A.send; go: typeof A.go; changed: typeof A.changed; L: typeof A.L };

beforeAll(async () => {
  ({ A } = await import("../src/app.ts"));
  orig = { send: A.send, go: A.go, changed: A.changed, L: A.L };
  ({ Store } = await import("../src/store.ts"));
  ({ strings } = await import("../src/i18n.ts"));
  ({ AppsShelf } = await import("../src/apps-shelf.tsx"));
  ({ AP } = await import("../src/apps.tsx"));
  ({ appWords } = await import("../src/i18n-apps.ts"));
  ({ spoken } = await import("../src/format.ts"));
  ({ render, h } = await import("preact"));
});

afterAll(() => {
  A.S = new Store();
  A.sheet = null;
  A.route = { name: "conv" };
  A.send = orig.send;
  A.go = orig.go;
  A.changed = orig.changed;
  A.L = orig.L;
  g.document = had.document;
  g.matchMedia = had.matchMedia;
  g.requestAnimationFrame = had.requestAnimationFrame;
  g.addEventListener = had.addEventListener;
  g.removeEventListener = had.removeEventListener;
  g.location = had.location;
  g.history = had.history;
  g.localStorage = had.localStorage;
});

const IDEAS: AppIdea[] = [
  { say: { zh: "做个小应用，记一下这个月的花销", en: "Make me an app for this month's spending" }, why: { zh: "你这个月记过账", en: "You kept a budget this month" }, icon: "coins" },
  { say: { zh: "做个习惯打卡：每天读书、跑步", en: "A habit tracker: reading and a run" }, icon: "check" },
  { say: { zh: "做个小清单，记下这周要买的东西", en: "A little list of what to buy this week" }, icon: "list" },
];

const tick = () => new Promise((r) => setTimeout(r, 10));

function draw(lang: Lang) {
  AP.list = [];
  AP.seen = true;
  AP.ideas = IDEAS;
  A.S = new Store();
  A.L = strings(lang);
  A.sheet = { kind: "apps" };
  A.route = { name: "onhand" };
  const sent: Record<string, unknown>[] = [];
  const went: unknown[] = [];
  let repaints = 0;
  A.send = ((f: Record<string, unknown>) => (sent.push(f), true)) as never;
  A.go = ((r: unknown) => (went.push(r), (A.route = r))) as never;
  A.changed = (() => void repaints++) as never;
  const root = new El("div");
  render(h(AppsShelf, {}), root as never);
  return { root, sent, went, repaints: () => repaints, done: () => render(null, root as never) };
}

const fieldOf = (root: El) => root.all().find((e) => e.localName === "input" && (e.getAttribute("class") ?? "").includes("field"));
const buttonWith = (root: El, words: string) => root.all().find((e) => e.localName === "button" && (e.getAttribute("class") ?? "").includes("btn") && e.textContent.includes(words));
const type = async (input: El, words: string) => {
  input.value = words;
  input.dispatchEvent({ type: "input" });
  await tick();
};
const key = async (input: El, k: string, extra: Record<string, unknown> = {}) => {
  input.dispatchEvent({ type: "keydown", key: k, shiftKey: false, isComposing: false, ...extra });
  await tick();
};

describe("#276 part 2: the empty shelf's own composer", () => {
  test("the empty state draws the field and the send beside the three examples, in order", async () => {
    const { root, done } = draw("zh");
    await tick();
    const input = fieldOf(root);
    expect(input).toBeDefined();
    expect(input!.getAttribute("placeholder")).toBe(appWords.zh["apps.empty.composer"]);
    expect(input!.getAttribute("aria-label")).toBe(spoken(A.L, appWords.zh["apps.empty.composer"], appWords.zh["apps.empty.composer.about"]));
    const send = buttonWith(root, appWords.zh["apps.empty.send"]);
    expect(send).toBeDefined();
    // Nothing to send: plainly disabled, not an error.
    expect(send!.getAttribute("disabled")).not.toBeNull();
    // The hierarchy stays: the heading, the sentence, then the composer, then Try saying and its ideas.
    const all = root.all();
    const at = (s: string) => all.findIndex((e) => e.textContent === s);
    // The heading is the shelf's first heading element (its name in it varies with the partner's).
    const heading = all.findIndex((e: any) => /^h[1-3]$/i.test(String(e.tagName ?? e.localName ?? "")));
    const body = at(appWords.zh["apps.empty.body"]);
    const composer = all.indexOf(input!);
    const trySay = at(appWords.zh["apps.empty.try"]);
    expect(heading).toBeGreaterThanOrEqual(0);
    expect(body).toBeGreaterThan(heading);
    expect(composer).toBeGreaterThan(body);
    expect(trySay).toBeGreaterThan(composer);
    for (const i of IDEAS) expect(root.textContent).toContain(i.say.zh);
    // The whole row is one field and one button, each its own stop; no other control joined them.
    const row = all.find((e) => (e.getAttribute("class") ?? "") === "shelf-composer");
    expect(row).toBeDefined();
    expect(row!.all().filter((e) => e.localName === "input" || e.localName === "button")).toHaveLength(2);
    done();
  });

  test("typing and Enter sends exactly the words as the person's own, closes the shelf, shows the conversation", async () => {
    const { root, sent, went, done } = draw("zh");
    await tick();
    const input = fieldOf(root)!;
    await type(input, "  记一下这个月的花销  ");
    const send = buttonWith(root, appWords.zh["apps.empty.send"])!;
    expect(send.getAttribute("disabled")).toBeNull();
    await key(input, "Enter");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toEqual({ t: "send", text: "记一下这个月的花销", clientId: expect.stringMatching(/^p[0-9a-z]+idea$/) });
    // The same path as asking in the conversation: no app framing, the sheet closed, the conversation shown.
    expect(JSON.stringify(sent[0])).not.toContain("app");
    expect(A.sheet).toBeNull();
    expect(A.route).toEqual({ name: "conv" });
    expect(went).toEqual([{ name: "conv" }]);
    done();
  });

  test("empty or whitespace sends nothing and the shelf stays; Enter and the send are both held", async () => {
    const { root, sent, done } = draw("en");
    await tick();
    const input = fieldOf(root)!;
    await key(input, "Enter");
    expect(sent).toHaveLength(0);
    expect(A.sheet).toEqual({ kind: "apps" });
    // Whitespace only is still nothing: the button keeps its disabled look and says no frame.
    await type(input, "   ");
    expect(sent).toHaveLength(0);
    const send = buttonWith(root, appWords.en["apps.empty.send"])!;
    expect(send.getAttribute("disabled")).not.toBeNull();
    await key(input, "Enter");
    send.dispatchEvent({ type: "click" });
    await tick();
    expect(sent).toHaveLength(0);
    expect(A.sheet).toEqual({ kind: "apps" });
    done();
  });

  test("Shift+Enter and an input method's Enter send nothing", async () => {
    const { root, sent, done } = draw("zh");
    await tick();
    const input = fieldOf(root)!;
    await type(input, "做个习惯打卡");
    await key(input, "Enter", { shiftKey: true });
    expect(sent).toHaveLength(0);
    await key(input, "Enter", { isComposing: true });
    expect(sent).toHaveLength(0);
    await key(input, "Enter");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toBe("做个习惯打卡");
    done();
  });

  test("Escape still closes the shelf from the field", async () => {
    const { root, done } = draw("zh");
    await tick();
    const input = fieldOf(root)!;
    await type(input, "记一下这个月的花销");
    await key(input, "Enter", { key: "Escape" });
    expect(A.sheet).toBeNull();
    done();
  });

  test("zh and en are designed together: the field, its example and the send each speak the page's language", async () => {
    for (const lang of ["zh", "en"] as const) {
      const { root, done } = draw(lang);
      await tick();
      const input = fieldOf(root)!;
      expect(input.getAttribute("placeholder")).toBe(appWords[lang]["apps.empty.composer"]);
      expect(input.getAttribute("aria-label")).toBe(spoken(A.L, appWords[lang]["apps.empty.composer"], appWords[lang]["apps.empty.composer.about"]));
      expect(buttonWith(root, appWords[lang]["apps.empty.send"])).toBeDefined();
      done();
    }
  });
});

describe("#276 part 2: the words and the shared pieces", () => {
  test("the three keys exist in zh and en, and the send reuses the conversation's own word", () => {
    for (const k of ["apps.empty.composer", "apps.empty.composer.about", "apps.empty.send"]) {
      expect(appWords.zh[k]).toBeTruthy();
      expect(appWords.en[k]).toBeTruthy();
    }
    expect(appWords.zh["apps.empty.composer"]).toBe("说说你想要的小应用");
    expect(appWords.en["apps.empty.composer"]).toBe("Describe your own app");
    expect(appWords.zh["apps.empty.composer.about"]).toBe("比如「记一下这个月的花销」");
    expect(appWords.en["apps.empty.composer.about"]).toBe("For example, “keep track of this month's spending”");
    // D161: one send word, reused, never a second.
    expect(appWords.zh["apps.empty.send"]).toBe(strings("zh").t("composer.send"));
    expect(appWords.en["apps.empty.send"]).toBe(strings("en").t("composer.send"));
  });

  test("the composer is the shared Field and Btn, not a hand-drawn input or button", () => {
    const src = readFileSync(join(import.meta.dir, "..", "src", "apps-shelf.tsx"), "utf8");
    expect(src).toContain('import { Btn, Field } from "./controls.tsx";');
    const at = src.indexOf('<div class="shelf-composer">');
    expect(at).toBeGreaterThan(0);
    const row = src.slice(at, src.indexOf("</div>", at));
    expect(row).toContain("<Field");
    expect(row).toContain("<Btn");
    expect(row).toContain('kind="accent"');
    // The rename field is the shelf's only raw input; the composer added none.
    expect(src.match(/<input\b/g) ?? []).toHaveLength(1);
  });

  test("the CSS caps the row at the shelf's content width and lets the field fill it", () => {
    const css = readFileSync(join(import.meta.dir, "..", "static", "app.css"), "utf8");
    const rule = /\.shelf-composer \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("display: flex");
    expect(rule).toContain("max-width: 520px");
    expect(rule).toContain("width: 100%");
    const field = /\.shelf-composer \.field \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(field).toContain("flex: 1 1 0");
    expect(field).toContain("min-width: 0");
    // No new colours, radii, shadows or motion in the row: the shared field and button draw themselves.
    expect(rule).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|border-radius|box-shadow|animation|transition/);
    // Spacing comes from the scale.
    expect(rule).toMatch(/gap: var\(--s\d\)/);
  });
});