// What a task reads of a page (D151): visible text in reading order, with a number on each thing
// it can act on ([3] button "Sign in"). Runs inside the page, in an isolated world of Ducter's
// (page.ts): the page's own scripts can't see it or change what it calls. Never returns the value
// of a password or one-time-code field, and marks those fields so the tools refuse to type into
// them: signing in is always the user's, in the live view.
//
// D-PENDING: nothing is written into the page. Each thing it can act on is handed back as an
// element (globalThis.__ducterEls in Ducter's world) and the home binds its number to the
// browser's own node id (page.ts); the lines carry a placeholder the page's text can't hold.
// Same-origin frames and open shadow roots are read in place.

// In-page globals, typed loosely: this file has no DOM lib (the functions run in the page).
declare const document: any, location: any, getComputedStyle: any, CSS: any, Node: any, innerWidth: number, innerHeight: number, performance: any, MutationObserver: any;

/** The placeholder for element i in a line ("[\u0001i\u0001]"); page text never holds \u0001 (clean strips it). */
export const MARK = "\u0001";

function clean(s: string): string {
  return String(s ?? "").replace(/\u0001/g, "").replace(/\s+/g, " ").trim();
}

function tagOf(el: any): string {
  return String(el?.tagName ?? "").toLowerCase();
}

/** A password or one-time-code field (by tag, so it holds in a frame's document too). */
function secretField(el: any): boolean {
  if (tagOf(el) !== "input") return false;
  const ac = String(el.autocomplete || "").toLowerCase();
  return el.type === "password" || ac.includes("one-time-code") || ac.includes("current-password") || ac.includes("new-password") || /otp|2fa|totp|passcode/i.test(el.name + " " + el.id);
}

/** D191: a card's number or code: filled only from a saved card, after the user's Go. */
function cardField(el: any): "number" | "code" | "" {
  if (tagOf(el) !== "input") return "";
  const ac = String(el.autocomplete || "").toLowerCase();
  const n = `${el.name} ${el.id}`;
  if (ac.includes("cc-number") || /card.?num|cc.?num|cardnumber|pan\b/i.test(n)) return "number";
  if (ac.includes("cc-csc") || /cvc|cvv|csc|security.?code/i.test(n)) return "code";
  return "";
}

/** What a person reads as the thing's name: its aria-label or title, a field's label, else its text. */
function labelOf(el: any): string {
  const aria = el.getAttribute("aria-label") || el.getAttribute("title") || "";
  if (aria) return clean(aria);
  const tag = tagOf(el);
  if (tag === "input" || tag === "textarea" || tag === "select") {
    const root = el.getRootNode ? el.getRootNode() : document;
    const byFor = el.id && root.querySelector && root.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    const l = (byFor && byFor.innerText) || (el.closest("label") && el.closest("label").innerText) || el.placeholder || el.name || "";
    return clean(l);
  }
  return clean(el.innerText || el.textContent || "").slice(0, 120);
}

/** What this element is, for telling a re-render that reused the node for something else (D-PENDING). */
function sigOf(el: any): string {
  return [tagOf(el), el.type || "", el.name || "", el.id || "", el.getAttribute("role") || "", el.autocomplete || "", labelOf(el).slice(0, 60)].join("|");
}

/** The element's box in the top page's viewport (a frame's elements are offset by their frames). */
function topRect(el: any): { left: number; top: number; width: number; height: number } {
  const r = el.getBoundingClientRect();
  let left = r.left;
  let top = r.top;
  let w = el.ownerDocument && el.ownerDocument.defaultView;
  for (let i = 0; i < 10 && w && w.frameElement; i++) {
    const fe = w.frameElement;
    const fr = fe.getBoundingClientRect();
    left += fr.left + fe.clientLeft;
    top += fr.top + fe.clientTop;
    w = w.parent;
  }
  return { left, top, width: r.width, height: r.height };
}

const HELPERS = [clean, tagOf, secretField, cardField, labelOf, sigOf, topRect].map((f) => f.toString()).join("\n");

/** Serialised into the page; returns { title, url, lines, sigs, count, more, below }. */
function readPage(maxLines: number, viewport: boolean) {
  const INTERACTIVE = 'a[href], button, input:not([type="hidden"]), textarea, select, [role="button"], [role="link"], [role="checkbox"], [role="tab"], [role="menuitem"], [contenteditable="true"], summary';
  // A 0×0 control whose ::before/::after is laid over its row is still the thing to click
  // (the "stretched click area": Stripe Checkout's payment-method rows, Bootstrap's stretched-link).
  const stretched = (el: any): boolean =>
    ["::before", "::after"].some((p) => {
      const c = getComputedStyle(el, p);
      return c.content !== "none" && (c.position === "absolute" || c.position === "fixed") && parseFloat(c.width) > 0 && parseFloat(c.height) > 0;
    });
  const visible = (el: any): boolean => {
    const r = el.getBoundingClientRect?.();
    if (!r || (r.width === 0 && r.height === 0 && !(el.matches?.(INTERACTIVE) && stretched(el)))) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0;
  };
  // A container is walked unless it is hidden; a 0×0 one only when it lets its children show.
  const shown = (el: any): boolean => {
    if (visible(el)) return true;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0 || cs.overflow !== "visible") return false;
    const r = el.getBoundingClientRect();
    return r.width === 0 && r.height === 0;
  };
  // D-PENDING: the compact read after an action keeps only what is on screen, and counts the rest.
  const onScreen = (el: any): boolean => {
    if (!viewport) return true;
    const r = topRect(el);
    return r.top < innerHeight && r.top + Math.max(r.height, 1) > 0 && r.left < innerWidth && r.left + Math.max(r.width, 1) > 0;
  };
  const els: any[] = [];
  const sigs: string[] = [];
  const lines: string[] = [];
  let below = 0;
  const seen = new Set<any>();
  const push = (line: string, el: any): boolean => {
    if (!onScreen(el) || lines.length >= maxLines) return (viewport && below++, false);
    lines.push(line);
    return true;
  };
  const kids = (node: any): any[] => {
    // An open shadow root is what shows; a <slot> shows what is slotted into it (or its fallback).
    if (node.shadowRoot) return Array.from(node.shadowRoot.childNodes as ArrayLike<any>);
    if (tagOf(node) === "slot" && node.assignedNodes) {
      const a = node.assignedNodes({ flatten: true });
      if (a.length) return Array.from(a as ArrayLike<any>);
    }
    return Array.from(node.childNodes as ArrayLike<any>);
  };
  const walk = (node: any) => {
    if (lines.length >= maxLines && !viewport) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const t = clean(node.textContent || "");
      const parent = node.parentElement;
      if (t && parent && !parent.closest(INTERACTIVE) && visible(parent)) push(t, parent);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as any;
    const tag = tagOf(el);
    if (["script", "style", "noscript", "template", "svg", "head"].includes(tag)) return;
    if (el.matches(INTERACTIVE) && !seen.has(el)) {
      seen.add(el);
      if (!visible(el)) return;
      let kind = el.getAttribute("role") || tag;
      let extra = "";
      if (tag === "input") {
        kind = el.type === "submit" || el.type === "button" ? "button" : `${el.type || "text"} field`;
        const card = cardField(el);
        if (el.getAttribute("data-ducter-filled")) {
          // D191: filled from saved: the value never comes back.
          if (secretField(el)) kind = el.type === "password" ? "password field" : "one-time-code field";
          else if (card) kind = card === "number" ? "card number field" : "card code field";
          extra = " (filled from saved; hidden)";
        } else if (secretField(el)) {
          kind = el.type === "password" ? "password field" : "one-time-code field";
          extra = " (the user's to fill: ask them to sign in, or browser_fill from a saved sign-in)";
        } else if (card) {
          kind = card === "number" ? "card number field" : "card code field";
          extra = " (only from a saved card: browser_ask_to_pay, then browser_fill)";
        } else if (el.type === "checkbox" || el.type === "radio") extra = el.checked ? " (checked)" : " (not checked)";
        else if (el.value) extra = ` = "${clean(el.value).slice(0, 80)}"`;
      } else if (tag === "textarea") {
        kind = "text area";
        if (el.value) extra = ` = "${clean(el.value).slice(0, 80)}"`;
      } else if (tag === "select") {
        kind = "select";
        extra = ` = "${clean(el.selectedOptions[0]?.text ?? "")}"`;
      } else if (tag === "a") {
        kind = "link";
        const href = el.href;
        if (href && !String(href).startsWith("javascript:")) extra = ` -> ${String(href).slice(0, 200)}`;
      }
      const text = tag === "input" && (el.type === "submit" || el.type === "button") ? clean(el.value) : labelOf(el);
      const i = els.length;
      if (push(`[${MARK_}${i}${MARK_}] ${kind}${text ? ` "${text}"` : ""}${extra}`, el)) els.push(el), sigs.push(sigOf(el));
      return;
    }
    if (!shown(el) && el !== el.ownerDocument.body) return;
    // A frame from this page's own site is read in place; another site's is named, not read.
    if (tag === "iframe" || tag === "frame") {
      let doc: any = null;
      try {
        doc = el.contentDocument;
      } catch {
        doc = null;
      }
      if (doc && doc.body) walk(doc.body);
      else {
        let host = "";
        try {
          host = new URL(el.src, location.href).hostname;
        } catch {
          host = "";
        }
        if (host) push(`(a frame from ${host}: its inside can't be read yet)`, el);
      }
      return;
    }
    const block = /^(p|div|li|h[1-6]|tr|section|article|header|footer|br|dt|dd|td|th)$/.test(tag);
    if (/^h[1-6]$/.test(tag)) {
      const t = clean(el.innerText || "");
      if (t && !el.querySelector(INTERACTIVE) && !el.shadowRoot) {
        push(`${"#".repeat(Number(tag[1]))} ${t}`, el);
        return;
      }
    }
    for (const c of kids(el)) walk(c);
    if (block && lines.length && lines[lines.length - 1] !== "") lines.push("");
  };
  if (document.body) walk(document.body);
  const out: string[] = [];
  for (const l of lines) if (!(l === "" && out[out.length - 1] === "")) out.push(l);
  (globalThis as any).__ducterEls = els;
  return { title: document.title, url: location.href, lines: out, sigs, count: els.length, more: lines.length >= maxLines, below };
}

/** The expression for Runtime.evaluate (returnByValue), in Ducter's world. */
export function readExpression(maxLines = 600, viewport = false): string {
  return `(() => { const MARK_ = ${JSON.stringify(MARK)};\n${HELPERS}\nreturn (${readPage.toString()})(${maxLines}, ${viewport}); })()`;
}
declare const MARK_: string;

/**
 * D-PENDING: where the element is and whether a press there would reach it (Runtime.callFunctionOn,
 * `this` = the element). Scrolled into view first when it isn't; then: shown, enabled, and the
 * topmost thing at its middle (through open shadow roots and same-origin frames), else what covers
 * it. With the facts the guards judge: secret, card, filled, the pay facts (D446).
 */
function locateEl(this: any, scroll: boolean) {
  const el = this;
  if (!el || !el.isConnected) return { gone: true };
  const INTERACTIVE = 'a[href], button, input, textarea, select, [role="button"], [role="link"], [role="checkbox"], [role="tab"], [role="menuitem"], [contenteditable="true"], summary';
  const box = () => {
    let r = topRect(el);
    // A 0×0 control with a stretched click area (reader): the middle of what its pseudo-element covers.
    if (r.width === 0 && r.height === 0 && el.offsetParent) r = topRect(el.offsetParent);
    return r;
  };
  let r = box();
  const inView = (q: typeof r) => q.top + q.height / 2 >= 0 && q.top + q.height / 2 <= innerHeight && q.left + q.width / 2 >= 0 && q.left + q.width / 2 <= innerWidth;
  if (scroll && !inView(r)) {
    el.scrollIntoView({ block: "center", inline: "center" });
    r = box();
  }
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const cs = getComputedStyle(el);
  const sized = r.width > 0 || r.height > 0;
  const visible = sized && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0 && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || (el.getBoundingClientRect().width === 0 && el.matches(INTERACTIVE)));
  const enabled = !(el.matches(":disabled") || el.closest('[aria-disabled="true"]'));
  const tag = tagOf(el);
  const field = tag === "input" || tag === "textarea" || el.isContentEditable;
  // What is topmost at (x, y), through shadow roots and same-origin frames.
  let hit: any = null;
  if (visible && inView(r)) {
    let doc: any = document;
    let lx = x;
    let ly = y;
    hit = doc.elementFromPoint(lx, ly);
    for (let i = 0; i < 20 && hit; i++) {
      if (hit.shadowRoot) {
        const inner = hit.shadowRoot.elementFromPoint(lx, ly);
        if (inner && inner !== hit) {
          hit = inner;
          continue;
        }
      }
      const ht = tagOf(hit);
      if (ht === "iframe" || ht === "frame") {
        let d: any = null;
        try {
          d = hit.contentDocument;
        } catch {
          d = null;
        }
        if (d) {
          const fr = hit.getBoundingClientRect();
          lx -= fr.left + hit.clientLeft;
          ly -= fr.top + hit.clientTop;
          const inner = d.elementFromPoint(lx, ly);
          if (inner) {
            doc = d;
            hit = inner;
            continue;
          }
        }
      }
      break;
    }
  }
  const within = (n: any) => {
    for (let k = n; k; k = k.parentNode || k.host) if (k === el) return true;
    return false;
  };
  const lab = hit && hit.closest ? hit.closest("label") : null;
  const reaches = !!hit && (within(hit) || (!!lab && lab.control === el));
  let covered: { what: string; text: string } | undefined;
  if (hit && !reaches) {
    // Name the layer on top (a banner, a dialog, an overlay), not just the leaf under the point.
    let layer = hit;
    for (let k = hit; k && k.nodeType === 1; k = k.parentElement || (k.parentNode && k.parentNode.host)) {
      const p = getComputedStyle(k).position;
      if (p === "fixed" || p === "sticky" || tagOf(k) === "dialog" || k.getAttribute("role") === "dialog" || k.getAttribute("aria-modal") === "true") {
        layer = k;
        break;
      }
    }
    covered = { what: layer.getAttribute("role") || tagOf(layer), text: clean(layer.getAttribute("aria-label") || layer.innerText || layer.textContent || "").slice(0, 100) };
  }
  // D190: what the watcher's line names (a field's label or placeholder, never its value).
  const fieldName = field ? (el.labels && el.labels[0] ? el.labels[0].innerText : "") || el.getAttribute("aria-label") || el.placeholder || "" : "";
  const label = clean(field ? fieldName : el.getAttribute("aria-label") || el.innerText || el.value || el.title || el.alt || "").slice(0, 40);
  return {
    sig: sigOf(el),
    x,
    y,
    vw: innerWidth,
    vh: innerHeight,
    visible,
    enabled,
    readOnly: !!el.readOnly,
    reaches,
    ...(covered ? { covered } : {}),
    secret: secretField(el),
    field,
    card: !!cardField(el),
    filled: !!el.getAttribute("data-ducter-filled"),
    tag,
    type: el.type || "",
    label,
    pay: PAY(el),
  };
}
declare const PAY: (el: any) => unknown;

/** The function for Runtime.callFunctionOn on an element: its facts (locateEl), scrolled into view when `scroll`. */
export function locateFunction(): string {
  return `function (scroll) { const PAY = ${PAY_FACTS};\n${HELPERS}\nreturn (${locateEl.toString()}).call(this, scroll); }`;
}

/** Just what this element is now (sigOf), and whether it is still on the page. */
export const SIG_FUNCTION = `function () { ${HELPERS}\nreturn this && this.isConnected ? sigOf(this) : null; }`;

/** Focus a field and select what is in it (so typing replaces it); `this` = the field. */
export const FOCUS_FUNCTION = `function (clear) {
  const el = this;
  el.focus();
  if (clear) {
    const tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea") el.select();
    else if (el.isContentEditable) el.ownerDocument.getSelection().selectAllChildren(el);
  }
  return true;
}`;

/** What a field says now (read back after typing). */
export const VALUE_FUNCTION = `function () { return this.isContentEditable ? this.innerText : String(this.value ?? ""); }`;

/**
 * D-PENDING: how long the page has been quiet: no DOM change (a MutationObserver kept in Ducter's
 * world) and no request finishing, in ms; and its readyState.
 */
export const QUIET_EXPRESSION = `(() => {
  const g = globalThis;
  if (!g.__ducterMut || g.__ducterMut.doc !== document) {
    const m = { doc: document, last: performance.now() };
    new MutationObserver(() => (m.last = performance.now())).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    g.__ducterMut = m;
  }
  let net = 0;
  for (const e of performance.getEntriesByType("resource")) net = Math.max(net, e.responseEnd || 0);
  return { quiet: performance.now() - Math.max(g.__ducterMut.last, net), ready: document.readyState };
})()`;

/**
 * D446: what tells a press would pay beyond the control's own words, read in the page (source of a
 * function of an element): every name it has (aria-label, aria-labelledby, title, value, an icon's
 * label or an image's alt inside it), whether it submits a form, that form's action (or the
 * button's own formaction), and whether the form holds a card's number or code. tools.ts paysAt
 * judges them; an icon-only pay button has no words but has these.
 */
export const PAY_FACTS = `(el) => {
  const t = (s) => ((s == null ? "" : s) + "").replace(/\\s+/g, " ").trim().slice(0, 80);
  const words = [];
  const add = (s) => { s = t(s); if (s && !words.includes(s) && words.length < 12) words.push(s); };
  const attr = (x, k) => (x && x.getAttribute ? x.getAttribute(k) : "");
  add(attr(el, "aria-label")); add(el.innerText); add(el.value); add(attr(el, "title")); add(attr(el, "alt"));
  for (const id of (attr(el, "aria-labelledby") || "").split(/\\s+/)) { const x = id && document.getElementById(id); if (x) add(x.innerText || x.textContent); }
  if (el.querySelectorAll) for (const x of el.querySelectorAll("[aria-label], [title], img[alt], svg title")) { add(attr(x, "aria-label")); add(attr(x, "title")); add(attr(x, "alt")); if (x.tagName.toLowerCase() === "title") add(x.textContent); }
  const tag = el.tagName.toLowerCase();
  const submit = (tag === "button" && (!attr(el, "type") || (el.type || "").toLowerCase() === "submit")) || (tag === "input" && /^(submit|image)$/i.test(el.type || ""));
  const f = submit ? el.form : null;
  const action = f ? t(attr(el, "formaction") || attr(f, "action") || "") : "";
  const cardForm = !!(f && [...f.querySelectorAll("input")].some((i) => { const ac = (i.autocomplete || "").toLowerCase(); return ac.includes("cc-number") || ac.includes("cc-csc") || /card.?num|cc.?num|cardnumber|cvc|cvv|csc|security.?code/i.test(i.name + " " + i.id); }));
  return { words, submit, action, cardForm };
}`;

/** Narrow a read to lines near the words asked for (a few lines either side). */
export function narrow(lines: string[], query: string | undefined, around = 3): string[] {
  const words = (query ?? "").toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return lines;
  const keep = new Set<number>();
  lines.forEach((l, i) => {
    const low = l.toLowerCase();
    if (words.some((w) => low.includes(w))) for (let j = Math.max(0, i - around); j <= Math.min(lines.length - 1, i + around); j++) keep.add(j);
  });
  if (!keep.size) return [`(nothing on the page matches "${query}"; read again without a query)`];
  const out: string[] = [];
  let last = -2;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (i > last + 1 && out.length) out.push("…");
    out.push(lines[i]!);
    last = i;
  }
  return out;
}
