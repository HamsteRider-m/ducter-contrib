// D568, D546: every place on the web that draws a partner's face shows that partner. The author
// on a phone (390) saw 小新's conversation headed by Ducter's orange figure: the bar hid the shown
// partner's own face when more than one partner was there, and the only face left was the switcher's
// stack of the others. This draws the real surfaces for 小新 (sage, bun) and reads every figure back:
// the header, the first words' sender mark, the thinking row, the switcher, Notifications and its
// morning note, and 任务's head and task marks. Each has to be 小新's own figure and clay, at the
// size the Mac uses, never the default partner's sand pebble.
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import type { ServerFrame } from "@ducter/protocol";

// ---- a small DOM, just enough for Preact to draw into ----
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
const had = { document: g.document, matchMedia: g.matchMedia, requestAnimationFrame: g.requestAnimationFrame, addEventListener: g.addEventListener, removeEventListener: g.removeEventListener, location: g.location, history: g.history, localStorage: g.localStorage, innerWidth: g.innerWidth, innerHeight: g.innerHeight, ducterFold: g.ducterFold, viewport: g.viewport };
let viewportWidth = 390;
const media = (q: string) => {
  if (q.includes("any-pointer: coarse")) return false;
  const min = /min-width:\s*(\d+)px/.exec(q);
  const max = /max-width:\s*(\d+)px/.exec(q);
  return min ? viewportWidth >= Number(min[1]) : max ? viewportWidth <= Number(max[1]) : false;
};
g.window ??= g;
g.self ??= g;
g.document ??= doc;
g.matchMedia = (q: string) => ({ matches: media(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
g.requestAnimationFrame ??= (f: () => void) => setTimeout(f, 0);
g.cancelAnimationFrame ??= (h: number) => clearTimeout(h);
g.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
g.IntersectionObserver ??= g.ResizeObserver;
g.MutationObserver ??= class { observe() {} disconnect() {} takeRecords() { return []; } };
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.getComputedStyle ??= () => ({ getPropertyValue: () => "", fontSize: "16px", lineHeight: "24px", paddingTop: "0px", paddingBottom: "0px", display: "flex", visibility: "visible" });
g.scrollTo ??= () => {};
g.location = { hash: "", pathname: "/app", href: "http://127.0.0.1/app", search: "" };
g.history = { length: 2, state: null, replaceState() {}, pushState() {}, back() {} };
const mem = new Map<string, string>();
g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };

beforeEach(() => {
  viewportWidth = 390;
  g.innerWidth = 390;
  g.innerHeight = 844;
  mem.clear();
});

afterAll(async () => {
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  A.S = new Store();
  A.partners = undefined;
  A.partnerShown = "default";
  A.conn = undefined;
  A.route = { name: "conv" };
  A.settings = undefined;
  A.connections = undefined;
  A.me = undefined;
  A.push = "unsupported";
  Object.assign(g, had);
});

const now = new Date().toISOString();
const partners = [
  { id: "default", name: "Ducter", look: "sand", asks: 0 },
  { id: "p2", name: "小新", look: "sage", figure: "bun", asks: 1 },
];
const xin = partners[1]!;

async function rig(width = 390) {
  viewportWidth = width;
  g.innerWidth = width;
  const { A } = await import("../src/app.ts");
  const { Store } = await import("../src/store.ts");
  const { strings } = await import("../src/i18n.ts");
  A.S = new Store();
  A.L = strings("zh");
  A.send = (() => true) as never;
  (A as unknown as { api: unknown }).api = { call: async () => ({}), base: "http://127.0.0.1/" };
  A.partners = undefined;
  A.partnerShown = "p2";
  A.receive({ t: "welcome", persona: "p2", personaName: xin.name, headSeq: 3 } as ServerFrame);
  A.receive({ t: "partners", partners, shown: "p2" } as unknown as ServerFrame);
  A.settings = { name: "Ducter", language: "zh", memory: true, notify: true, quiet: null, defaultAfterMin: 30, proactive: "three", proactiveBy: "three", brain: { harness: "codex", model: "gpt-6.2-astra" } } as never;
  A.connections = [{}] as never;
  A.push = "on";
  A.route = { name: "conv" };
  A.S.first = { visit: "first" } as never;
  A.S.activity = { step: "thinking", since: now, stepSince: now } as never;
  A.receive({
    t: "events",
    events: [
      { seq: 1, ts: now, persona: "p2", stream: "channel", origin: "user", kind: "user_msg", body: { text: "帮我盯着 LLM 记忆研究。" } },
      { seq: 2, ts: now, persona: "p2", stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "好，我每天看一遍。", first: { starts: [] } } },
      { seq: 3, ts: now, persona: "p2", stream: "channel", origin: "user", kind: "user_msg", body: { text: "有新东西就整理给我。" } },
    ],
  } as unknown as ServerFrame);
  return A;
}

async function draw(Comp: () => unknown) {
  const { render, h } = await import("preact");
  const root = new El("div");
  render(h(Comp as never, {}), root as never);
  await new Promise((r) => setTimeout(r, 10));
  return { root, done: () => render(null, root as never) };
}

const cls = (e: El) => (e.attrs.class ?? "").split(" ").filter(Boolean);
const has = (e: El, name: string) => cls(e).includes(name);
const own = (e: El) => {
  expect({ who: e.attrs["data-who"], look: e.attrs["data-look"], figure: e.attrs["data-figure"] }).toEqual({ who: xin.name, look: xin.look, figure: xin.figure });
  for (const img of e.all().filter((x) => x.localName === "img")) expect(img.attrs.src).toContain("art/fig/bun_");
};
const size = (e: El) => Number.parseFloat(String(e.style.width));

describe("D568: a second partner's own face on every surface", () => {
  test("the phone's header draws 小新 at the Mac's 44, and the first words' mark and thinking row are its own", async () => {
    await rig(390);
    const { Conversation } = await import("../src/views.tsx");
    const { root, done } = await draw(Conversation);
    const stack = root.all().find((e) => has(e, "pb-faces"));
    const head = stack?.all().find((e) => has(e, "pb-face"));
    expect(head, "the 390 header has no face at all").toBeDefined();
    own(head!);
    expect(has(head!, "shown")).toBe(true);
    const first = root.all().find((e) => has(e, "first-face"))?.all().find((e) => has(e, "avatar"));
    expect(first, "the first words' sender mark").toBeDefined();
    own(first!);
    expect(size(first!)).toBe(128);
    const thinking = root.all().find((e) => has(e, "presence"))?.all().find((e) => has(e, "avatar"));
    expect(thinking, "the thinking row").toBeDefined();
    own(thinking!);
    expect(size(thinking!)).toBe(32);
    done();
  });

  test("words 小新 passed on, and another partner's ask, wear 小新", async () => {
    await rig(1180);
    const { OtherAsk, PassedFrom } = await import("../src/partners.tsx");
    const passed = await draw(() => PassedFrom({ from: "p2" }));
    const passedFace = passed.root.all().find((e) => has(e, "stone"))!;
    own(passedFace);
    passed.done();
    const ask = await draw(() => OtherAsk({ a: { persona: "p2", question: "帮我看看这个", decisionId: "d1" } as never }));
    const askFace = ask.root.all().find((e) => has(e, "stone"))!;
    own(askFace);
    ask.done();
  });

  test("the switcher has each partner in its own clay and figure", async () => {
    await rig(1180);
    const { PartnerList } = await import("../src/partners.tsx");
    const { root, done } = await draw(() => PartnerList({ at: "side" }));
    const rows = root.all().filter((e) => has(e, "pl-row"));
    expect(rows.length).toBe(2);
    for (const r of rows) {
      const p = partners.find((x) => x.name === r.all().find((e) => has(e, "pl-name"))?.textContent)!;
      expect(r.attrs["data-look"]).toBe(p.look);
      const face = r.all().find((e) => has(e, "stone"))!;
      expect(face.attrs["data-who"]).toBe(p.name);
      expect(face.attrs["data-look"]).toBe(p.look);
      expect(face.attrs["data-figure"]).toBe(p.figure ?? "pebble");
    }
    done();
  });

  test("the notification ask in the conversation is 小新's too, at 48", async () => {
    const A = await rig(390);
    A.push = "off";
    A.me = { via: "local", personaName: xin.name, push: { supported: true, publicKey: "pk" } } as never;
    A.receive({
      t: "on_hand",
      onHand: {
        tasks: [{ taskId: "t1", persona: "p2", title: "小新的任务", project: "", place: { kind: "none" }, harness: "claude-code", attention: "working", residency: "hot", openedAt: now, updatedAt: now }],
        counts: { needs_you: 0, working: 1, waiting: 0, done_today: 0 },
        waiters: [],
      },
    } as unknown as ServerFrame);
    const { Conversation } = await import("../src/views.tsx");
    const { root, done } = await draw(Conversation);
    const ask = root.all().find((e) => has(e, "notify-ask"));
    expect(ask, "the notification ask").toBeDefined();
    const face = ask!.all().find((e) => has(e, "avatar"))!;
    own(face);
    expect(size(face)).toBe(48);
    done();
  });

  test("Notifications and its morning note preview are 小新's, at 44 and 32", async () => {
    await rig(390);
    const { NotifyPreview } = await import("../src/settings-delight.tsx");
    const { root, done } = await draw(NotifyPreview);
    const notes = root.all().filter((e) => has(e, "pv-note"));
    expect(notes.length).toBe(2);
    const [notice, morning] = notes;
    for (const [note, at] of [[notice!, 44], [morning!, 32]] as const) {
      expect(note.textContent).toContain(xin.name);
      const face = note.all().find((e) => has(e, "avatar"))!;
      own(face);
      expect(size(face)).toBe(at);
    }
    done();
  });

  test("任务's head speaks as 小新 and every task mark is its owner's", async () => {
    await rig(1180);
    const { A } = await import("../src/app.ts");
    A.receive({
      t: "on_hand",
      onHand: {
        tasks: [
          { taskId: "t1", persona: "default", title: "Ducter's task", project: "", place: { kind: "none" }, harness: "claude-code", attention: "working", residency: "hot", openedAt: now, updatedAt: now },
          { taskId: "t2", persona: "p2", title: "小新的任务", project: "", place: { kind: "none" }, harness: "claude-code", attention: "working", residency: "hot", openedAt: now, updatedAt: now },
        ],
        counts: { needs_you: 0, working: 2, waiting: 0, done_today: 0 },
        waiters: [],
      },
    } as unknown as ServerFrame);
    const { OnHand } = await import("../src/views.tsx");
    const { root, done } = await draw(OnHand);
    const head = root.all().find((e) => has(e, "oh-face"))?.all().find((e) => has(e, "avatar"));
    expect(head, "the 任务 overview's own face").toBeDefined();
    own(head!);
    for (const [id, name, look, figure] of [["t1", "Ducter", "sand", "pebble"], ["t2", xin.name, xin.look, xin.figure]] as const) {
      const row = root.all().find((e) => e.attrs["data-row"] === id);
      expect(row, `the ${id} row`).toBeDefined();
      const mark = row!.all().find((e) => has(e, "partner-mark"))?.all().find((e) => has(e, "stone"));
      expect(mark, `the ${id} task's mark`).toBeDefined();
      expect({ who: mark!.attrs["data-who"], look: mark!.attrs["data-look"], figure: mark!.attrs["data-figure"] }).toEqual({ who: name, look, figure });
    }
    done();
  });

  test("the switcher's stack and the phone's back control are uncropped and each face is its own", async () => {
    await rig(390);
    const { PartnersBack } = await import("../src/partners.tsx");
    const { root, done } = await draw(PartnersBack);
    const faces = root.all().filter((e) => has(e, "pb-face"));
    expect(faces.length).toBe(1); // without withShown, the stack is the other partner's
    expect(faces[0]!.attrs["data-who"]).toBe("Ducter");
    expect(faces[0]!.attrs["data-look"]).toBe("sand");
    // On the narrow phone the stack leads with the shown partner's own 44 face.
    const both = await draw(() => PartnersBack({ withShown: true }));
    const withShown = both.root.all().filter((e) => has(e, "pb-face"));
    expect(withShown.length).toBe(2);
    expect(withShown[0]!.attrs["data-who"]).toBe(xin.name);
    expect(withShown[0]!.attrs["data-look"]).toBe(xin.look);
    expect(has(withShown[0]!, "shown")).toBe(true);
    const css = await Bun.file(new URL("../static/app.css", import.meta.url)).text();
    expect(css).toMatch(/\.pb-face\.shown \{[^}]*width:\s*44px/);
    both.done();
    expect(css).toMatch(/\.pb-face img \{[^}]*object-fit:\s*contain/);
    expect(css).toMatch(/\.pb-face img \{[^}]*height:\s*22px/);
    done();
  });
});

// #407: a partner's words not read yet put a quiet dot on its row (beside the name) and on its face in
// the bar; the conversation in view never has one, and the dot never enters any count (D517).
describe("#407: the quiet new dot", () => {
  const withUnread = (unread: string[]) => partners.map((p) => (unread.includes(p.id) ? { ...p, unread: true } : p));
  const dotted = (e: El) => e.all().some((x) => has(x, "new-dot"));

  test("the list: beside the other's name, never on the conversation in view; on a phone's list, on every partner with new words", async () => {
    const A = await rig(1400);
    const before = { all: A.needsCount(), p2: A.needsCount("p2"), def: A.needsCount("default") };
    A.receive({ t: "partners", partners: withUnread(["default", "p2"]), shown: "p2" } as unknown as ServerFrame);
    // Never a count: every number stays what it was.
    expect({ all: A.needsCount(), p2: A.needsCount("p2"), def: A.needsCount("default") }).toEqual(before);
    const { PartnerList } = await import("../src/partners.tsx");
    const side = await draw(() => PartnerList({ at: "side" }));
    const rows = side.root.all().filter((e) => has(e, "pl-row"));
    expect(rows.length).toBe(2);
    const [def, p2] = rows as [El, El];
    const head = def.all().find((e) => has(e, "pl-head"));
    expect(head && dotted(head)).toBe(true); // beside the name
    expect(def.attrs["aria-label"]).toContain("有新消息");
    expect(dotted(p2)).toBe(false); // the one in view
    expect(p2.attrs["aria-label"]).not.toContain("有新消息");
    // The dot never carries a number.
    for (const d of def.all().filter((e) => has(e, "new-dot"))) expect(d.childNodes.length).toBe(0);
    side.done();
    const home = await draw(() => PartnerList({ at: "home" }));
    const homeRows = home.root.all().filter((e) => has(e, "pl-row"));
    expect(homeRows.map(dotted)).toEqual([true, true]); // no conversation in view on the phone's list
    home.done();
  });

  test("the bar: the other's face carries the dot, the shown one's never; read, it goes", async () => {
    const A = await rig(390);
    A.receive({ t: "partners", partners: withUnread(["default", "p2"]), shown: "p2" } as unknown as ServerFrame);
    const { PartnersBack } = await import("../src/partners.tsx");
    const both = await draw(() => PartnersBack({ withShown: true }));
    const slots = both.root.all().filter((e) => has(e, "pb-slot"));
    expect(slots.length).toBe(2);
    expect(dotted(slots[0]!)).toBe(false); // the shown partner's own face
    expect(dotted(slots[1]!)).toBe(true);
    expect(both.root.all().find((e) => has(e, "partners-back"))!.attrs["aria-label"]).toContain("有新消息");
    both.done();
    A.receive({ t: "partners", partners: withUnread([]), shown: "p2" } as unknown as ServerFrame);
    const read = await draw(() => PartnersBack({ withShown: true }));
    expect(read.root.all().some((e) => has(e, "new-dot"))).toBe(false);
    read.done();
  });

  test("a wide row keeps the dot at its trailing edge, the name cut before it (never punctuation after the name)", async () => {
    const css = await Bun.file(new URL("../static/app.css", import.meta.url)).text();
    expect(css).toMatch(/\.pl-head > \.pl-name \{ flex: 1 1 auto; min-width: 0; \}/);
    expect(css).toMatch(/\.pl-head > \.new-dot \{ margin-inline-start: auto; \}/);
    expect(css).toMatch(/\.new-dot \{[^}]*flex: none;/); // never squeezed under the name
  });

  test("the rule itself: unread and not in view", async () => {
    const { partnerNewDot } = await import("@ducter/protocol/src/partners.ts");
    expect(partnerNewDot({ id: "a", unread: true }, "b")).toBe(true);
    expect(partnerNewDot({ id: "a", unread: true }, "a")).toBe(false);
    expect(partnerNewDot({ id: "a", unread: true }, undefined)).toBe(true);
    expect(partnerNewDot({ id: "a" }, undefined)).toBe(false);
  });
});
