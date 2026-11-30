// D236: 回复 / Reply to one message (design/conversation.md "Replies", research/72).
// The look is the imprint: the message replied to, as a small copy of its own bubble (its voice's
// colour, its tail) pressed into the reply like a pebble into clay. It sits in the composer while
// the reply is written, inside the sent bubble after, and a tap brings the original back and finds
// it (its own tint deepens once). Gestures: swipe right on the phone (a drawn reply mark eases in
// and settles at the arming point, with a light tap), hover Reply on a wide screen, long press or
// right click for Reply / Copy. A selected part of any message is quoted instead (#307, quotes.tsx).
import { clipQuote, isImage, plainWords, type MediaRef, type ReplyRef } from "@ducter/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { A, type Replying } from "./app.ts";
import { copyAndSay, copyMessage } from "./conv-copy.ts";
import { CopyButton } from "./copy-button.tsx";
import { when } from "./format.ts";
import { COPY_GLYPH, readingWords } from "./markdown.ts";
import { haptic } from "./native.ts";
import type { Entry } from "./store.ts";
import { Menu as DMenu, MenuItem } from "./menu.tsx";
import { Btn } from "./controls.tsx";
import { readingNow, SpeakerGlyph, toggleRead } from "./voice.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** Shown in the imprint: at most two lines' worth (core keeps up to 200 characters). */
const SHOWN = 120;

/** D256: Ducter's reply mark: the one drawn chevron (D213's open angle, round ends) pointing back,
 *  on a single line that sweeps back from below. A 16-unit grid at a 1.8 stroke, like the chevron.
 *  Never a text arrow (iOS turns those into emoji). */
export const REPLY_PATHS = '<path d="M6.4 3 3 6.4l3.4 3.4"/><path d="M3.4 6.4c5.6 0 9.4 1.8 9.4 6.6"/>';
export function ReplyGlyph({ size = 16 }: { size?: number }) {
  return <svg class="reply-glyph" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" dangerouslySetInnerHTML={{ __html: REPLY_PATHS }} />;
}

/** A drawn ×, for putting a reply away. */
function Cross() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <path d="M3 3l8 8M11 3l-8 8" />
    </svg>
  );
}

/** Who said the quoted words, in the literal words of the label. */
export const whoOf = (from: "you" | "partner") => (from === "you" ? t("reply.you") : A.S.personaName || "Ducter");
/** What the composer replies to (D434): another's line is 回复 {name}; the person's own is 接着说 / Add to this, never 回复你. */
export const replyLabel = (from: "you" | "partner") => (from === "you" ? t("reply.own") : t("reply.to", whoOf(from)));

/** The imprint: who, then the quote, in a small copy of that voice's bubble pressed into this one. */
export function Imprint({ from, quote, pics, part, seq, onTap, still }: { from: "you" | "partner"; quote: string; pics?: number; part?: boolean; seq?: number; onTap?: () => void; still?: boolean }) {
  const words = clipQuote(quote, SHOWN).text;
  const body = (
    <>
      <span class="who">{whoOf(from)}</span>
      <span class="q">
        {part ? `“${words}”` : words}
        {!words && pics ? t("reply.pics", pics) : ""}
      </span>
    </>
  );
  if (still || seq === undefined) return <span class={`imprint from-${from}`}>{body}</span>;
  return (
    <button
      type="button"
      class={`imprint from-${from}`}
      aria-label={t("reply.jump", whoOf(from))}
      onClick={(ev) => {
        ev.stopPropagation();
        onTap ? onTap() : A.jumpTo(seq);
      }}
    >
      {body}
    </button>
  );
}

/** A sent reply's imprint, from what core logged with it. */
export function SentImprint({ r }: { r: ReplyRef }) {
  return <Imprint from={r.from} quote={r.quote} pics={r.media?.length} part={r.part} seq={r.seq} />;
}

// ---------- what can be replied to ----------

const targets = new Map<string, Replying>();

/** #307: what a [data-reply] key names (the message a quote comes from). */
export const targetOf = (key: string | undefined): Replying | undefined => (key ? targets.get(key) : undefined);

/** Registers a message as one the user can reply to; the key goes on its element as data-reply. */
export function replyKey(r: Replying | undefined): string | undefined {
  if (!r) return undefined;
  const k = `${r.seq}${r.findId ? `/${r.findId}` : ""}${r.ask !== undefined ? `/a${r.ask}` : ""}`;
  targets.set(k, r);
  return k;
}

/** D259: a message's words, or the names of its files when it has none; its pictures counted. */
function quoteOf(text: string, media: MediaRef[] | undefined): { quote: string; pics?: number } {
  const pics = (media ?? []).filter(isImage).length;
  const words = plainWords(text) || (media ?? []).filter((m) => !isImage(m)).map((m) => m.name ?? "").filter(Boolean).join("、");
  return { quote: words, ...(pics ? { pics } : {}) };
}

/** What replying to this row of the conversation names. */
export function replyOf(e: Entry): Replying | undefined {
  if (e.user) return { seq: e.firstSeq, from: "you", ...quoteOf(e.user.text, e.user.media) };
  if (e.ai && (e.ai.text.trim() || e.ai.media?.length)) return { seq: e.firstSeq, from: "partner", ...quoteOf(e.ai.text, e.ai.media) };
  if (e.job?.ack) return { seq: e.firstSeq, from: "partner", quote: e.job.ack.text };
  if (e.decision) {
    const d = A.S.decisions.get(e.decision.decisionId);
    return { seq: e.firstSeq, from: "partner", quote: plainWords(d?.said || e.decision.question) };
  }
  return undefined;
}

/** D430: one line under the person's message: its words, pressed in as a part of what they said. */
export function replyOfLine(seq: number, ask: number, words: string): Replying {
  return { seq, ask, from: "you", quote: words, part: words };
}

/** The reply's own word: 回复这一条 / Reply to this one on a line, else 回复 / Reply. */
const replyWord = (r: Replying | undefined) => t(r?.ask !== undefined ? "asks.reply" : "reply.action");

/** One find of a note (D165): the note's latest revision holds every find. */
export function replyOfFind(seq: number, findId: string, text: string): Replying {
  return { seq, findId, from: "partner", quote: text };
}

// ---------- the composer's imprint ----------

export function ComposerReply() {
  const r = A.replying;
  if (!r) return null;
  return (
    <div class="replying" key={`${r.seq}/${r.findId ?? ""}/${r.part ?? ""}`} role="group" aria-label={replyLabel(r.from)}>
      <ReplyGlyph size={18} />
      <Imprint from={r.from} quote={r.part ?? r.quote} pics={r.pics} part={!!r.part} seq={r.seq} />
      <button type="button" class="btn text icon x" aria-label={t("reply.cancel")} onClick={() => A.cancelReply()}>
        <Cross />
      </button>
    </div>
  );
}

// ---------- gestures ----------

/** The swipe's numbers, which match iMessage and WhatsApp by feel. */
const START = 14; // px right before it is a swipe
const GIVE_UP = 10; // px up, down or left before it is a scroll instead
const ARM = 56; // px: past this, letting go replies
const EDGE = 28; // px from the left edge: the system's back gesture
const HOLD_MS = 480; // long press

interface Menu {
  x: number;
  y: number;
  key: string;
  text: string;
  /** D254: when it was said (the menu's quiet first line), and a link pressed on. */
  ts?: string;
  link?: string;
}

/** D254, D492: a message's words as they go to the clipboard: its source as written (the
 *  partner's Markdown), not what the screen drew. */
export function sourceOf(e: Entry | undefined): string | undefined {
  if (!e) return undefined;
  if (e.user) return e.user.text;
  if (e.ai) return e.ai.text;
  if (e.job?.ack) return e.job.ack.text;
  if (e.decision) {
    const d = A.S.decisions.get(e.decision.decisionId);
    return d?.said || e.decision.question;
  }
  return undefined;
}

/** The row a pressed element belongs to, by its data-seq. */
const entryAt = (el: HTMLElement): Entry | undefined => {
  const seq = Number(el.closest<HTMLElement>("[data-seq]")?.dataset.seq);
  return Number.isFinite(seq) ? A.S.channel.find((e) => e.firstSeq === seq) : undefined;
};

/** The whole message a [data-reply] element is: its source when the row has one; else the words
 *  as drawn, paragraphs kept (innerText). */
export function messageText(el: HTMLElement): string {
  const e = el.dataset.reply?.includes("/") ? undefined : entryAt(el);
  const drawn = el.querySelector<HTMLElement>(".bubble, .words, .ask-words") ?? el;
  return (sourceOf(e) ?? drawn.innerText ?? drawn.textContent ?? "").trim();
}

/** D254: on a touch screen a long press opens Ducter's menu, not the system's selection. */
export const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/**
 * Swipe right, long press and right click on any [data-reply] in the conversation, through one
 * listener on the scroller (rows keep their own layout; nothing is wrapped).
 */
export function useReplyGestures(scroller: { current: HTMLElement | null }): Menu | undefined {
  const [menu, setMenu] = useState<Menu | undefined>();
  closeMenu = () => setMenu(undefined);
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    let s: { el: HTMLElement; key: string; x0: number; y0: number; id: number; on: boolean; armed: boolean; glyph?: HTMLElement; hold?: ReturnType<typeof setTimeout>; link?: string } | undefined;
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
    // D254: the click that ends a long press never opens the link or the card under it.
    let heldAt = 0;
    const swallow = (ev: MouseEvent) => Date.now() - heldAt < 800 && (ev.preventDefault(), ev.stopPropagation());
    const reset = () => {
      if (!s) return;
      clearTimeout(s.hold);
      const { el, glyph } = s;
      el.style.transition = still() ? "none" : "transform var(--t-back) var(--spring)";
      el.style.transform = "";
      el.classList.remove("swiping");
      if (glyph) {
        glyph.style.transition = still() ? "none" : "opacity var(--t-fast) var(--ease), transform var(--t-fast) var(--ease)";
        glyph.style.opacity = "0";
        setTimeout(() => glyph.remove(), 200);
      }
      s = undefined;
    };
    const menuAt = (el: HTMLElement, x: number, y: number, key: string, link?: string): Menu => ({ x, y, key, text: messageText(el), ts: entryAt(el)?.ev.ts, ...(link ? { link } : {}) });
    const down = (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-reply]");
      if (!el || (ev.target as HTMLElement).closest("button:not(.ask-row), textarea, input, .tray, .imprint")) return; // D430: a line under the person's message opens its task and still takes a long press
      // D254: a link held opens the menu with Copy link; it never swipes.
      const a = (ev.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
      const key = el.dataset.reply!;
      // The whole row moves (a find moves its note); what is replied to is the one under the finger.
      const row = (el.closest(".scroll > *") as HTMLElement | null) ?? el;
      s = { el: row, key, x0: ev.clientX, y0: ev.clientY, id: ev.pointerId, on: false, armed: false, ...(a ? { link: a.href } : {}) };
      if (ev.pointerType !== "mouse") {
        const link = a?.href;
        s.hold = setTimeout(() => {
          if (!s || s.on) return;
          haptic("light");
          heldAt = Date.now();
          setMenu(menuAt(el, ev.clientX, ev.clientY, key, link));
          s = undefined;
        }, HOLD_MS);
      }
    };
    const move = (ev: PointerEvent) => {
      if (!s || ev.pointerId !== s.id || ev.pointerType === "mouse") return;
      const dx = ev.clientX - s.x0;
      const dy = ev.clientY - s.y0;
      if (!s.on) {
        if (Math.abs(dy) > GIVE_UP || dx < -GIVE_UP || s.x0 < EDGE || (s.link && dx > GIVE_UP)) return void (clearTimeout(s.hold), (s = undefined));
        if (dx < START) return;
        clearTimeout(s.hold);
        s.on = true;
        s.el.classList.add("swiping");
        s.el.style.transition = "none";
        const g = document.createElement("span");
        g.className = `swipe-mark${s.el.matches(".user, .user-m, .asked") ? " for-user" : ""}`;
        g.innerHTML = `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${REPLY_PATHS}</svg>`;
        s.el.parentElement?.insertBefore(g, s.el);
        const r = s.el.getBoundingClientRect();
        const pr = s.el.parentElement!.getBoundingClientRect();
        g.style.top = `${r.top - pr.top + s.el.parentElement!.scrollTop + r.height / 2 - 16}px`;
        // The mark shows where the bubble leaves room: the partner's at the screen's edge, the user's just before its own bubble.
        g.style.left = s.el.matches(".user, .user-m, .asked") ? `${r.left - pr.left - 40}px` : `${r.left - pr.left + 6}px`;
        s.glyph = g;
      }
      ev.preventDefault();
      const d = dx - START;
      const off = d < ARM ? d : ARM + (d - ARM) * 0.28; // past the arming point it gives, like clay
      s.el.style.transform = `translateX(${Math.min(off, 96)}px)`;
      const p = Math.max(0, Math.min(1, d / ARM));
      if (s.glyph) {
        s.glyph.style.opacity = String(p);
        s.glyph.style.transform = `scale(${0.6 + 0.4 * p})`;
      }
      if (!s.armed && d >= ARM) {
        s.armed = true;
        s.glyph?.classList.add("armed");
        haptic("light");
      } else if (s.armed && d < ARM - 8) {
        s.armed = false;
        s.glyph?.classList.remove("armed");
      }
    };
    const up = (ev: PointerEvent) => {
      if (!s || ev.pointerId !== s.id) return;
      if (s.link && !s.on) return void (clearTimeout(s.hold), (s = undefined)); // a tap on a link opens it
      const go = s.armed ? targets.get(s.key) : undefined;
      reset();
      if (go) A.startReply(go);
    };
    const context = (ev: MouseEvent) => {
      const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-reply]");
      if (!el || (ev.target as HTMLElement).closest("textarea, input")) return;
      // With a mouse, a link and a selection keep the browser's own menu (Copy Link, Copy, Look Up).
      if (!coarse() && ((ev.target as HTMLElement).closest("a") || window.getSelection()?.toString().trim())) return;
      ev.preventDefault();
      if (coarse()) return; // a touch screen's long press (above) opens it, once
      setMenu(menuAt(el, ev.clientX, ev.clientY, el.dataset.reply!));
    };
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointermove", move, { passive: false });
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", reset);
    root.addEventListener("contextmenu", context);
    root.addEventListener("click", swallow, true);
    return () => {
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", reset);
      root.removeEventListener("contextmenu", context);
      root.removeEventListener("click", swallow, true);
    };
  }, [scroller.current]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(undefined);
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    const h = setTimeout(() => window.addEventListener("pointerdown", close, { once: true }), 0);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(h);
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", key);
    };
  }, [menu]);
  return menu;
}

/** D254: the words a message gets in 选择文字 / Select text, while that sheet is open, and its key (#307: what 引用 quotes). */
let selecting: { text: string; key: string } | undefined;
/** Puts the open menu away (set by useReplyGestures, which holds it). */
let closeMenu = () => {};

/** Long press / right click: when it was said, then Reply, Copy (the whole message, as written),
 *  Copy link on a link, and on a touch screen Select text (the words in a sheet, to pick a part). */
export function ReplyMenu({ menu }: { menu?: Menu }) {
  if (!menu) return null;
  const r = targets.get(menu.key);
  const items = 1 + (r ? 1 : 0) + (r?.from === "partner" ? 1 : 0) + (menu.link ? 1 : 0) + (coarse() ? 1 : 0);
  const x = Math.min(menu.x, window.innerWidth - 196);
  const y = Math.min(menu.y + 8, window.innerHeight - 24 - items * 44 - (menu.ts ? 28 : 0));
  const said = (ok: boolean) => A.toast(t(ok ? "conv.copied" : "conv.copy.failed"));
  return (
    <DMenu class="reply-menu" style={{ left: `${Math.max(12, x)}px`, top: `${Math.max(12, y)}px` }} onPointerDown={(e) => e.stopPropagation()}>
      {menu.ts && (
        <div class="menu-when" role="presentation">
          {when(A.L, menu.ts)}
        </div>
      )}
      {r && (
        <MenuItem onClick={() => (closeMenu(), A.startReply(r), A.changed())}>
          <ReplyGlyph size={18} />
          <span>{replyWord(r)}</span>
        </MenuItem>
      )}
      <MenuItem onClick={() => (closeMenu(), void copyMessage(menu.text, said))}>
        <span class="menu-glyph" dangerouslySetInnerHTML={{ __html: COPY_GLYPH }} />
        <span>{t("reply.copy")}</span>
      </MenuItem>
      {/* D305: 朗读 / Read aloud, a partner's words in their own language. */}
      {r?.from === "partner" && (
        <MenuItem onClick={() => (closeMenu(), toggleRead(r.seq, menu.text))}>
          <SpeakerGlyph size={18} on={readingNow(r.seq)} />
          <span>{t(readingNow(r.seq) ? "voice.read.stop" : "voice.read")}</span>
        </MenuItem>
      )}
      {menu.link && (
        <MenuItem onClick={() => (closeMenu(), void copyAndSay(menu.link!, said))}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
            <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
          </svg>
          <span>{t("conv.copy.link")}</span>
        </MenuItem>
      )}
      {coarse() && (
        <MenuItem onClick={() => (closeMenu(), (selecting = { text: readingWords(menu.text), key: menu.key }), A.changed())}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 6h14M5 12h9M5 18h11" />
            <path d="M18 14v7" />
          </svg>
          <span>{t("conv.select")}</span>
        </MenuItem>
      )}
    </DMenu>
  );
}

/** 选择文字 / Select text (D254): the message's words on a sheet where the system's own selection
 *  works, to copy a part; Copy all and Done under them. #307: while words are picked, 引用 / Quote
 *  comes first in the bar: the part goes to the composer as a chip, its note open. */
export function SelectText() {
  const open = selecting !== undefined;
  const [picked, setPicked] = useState("");
  const words = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && ((selecting = undefined), A.changed());
    // The bar follows the system's selection inside the words (none: the bar as it was).
    // A tap on 引用 may collapse the selection first: the words picked stay a moment for the tap.
    let later: ReturnType<typeof setTimeout> | undefined;
    const sel = () => {
      const s = window.getSelection();
      const inside = !!s && s.rangeCount > 0 && !!words.current?.contains(s.getRangeAt(0).commonAncestorContainer);
      const now = inside ? (s!.toString() ?? "").trim() : "";
      clearTimeout(later);
      if (now) setPicked(now);
      else later = setTimeout(() => setPicked(""), 400);
    };
    window.addEventListener("keydown", key);
    document.addEventListener("selectionchange", sel);
    return () => {
      clearTimeout(later);
      window.removeEventListener("keydown", key);
      document.removeEventListener("selectionchange", sel);
      setPicked("");
    };
  }, [open]);
  if (selecting === undefined) return null;
  const { text, key } = selecting;
  const close = () => ((selecting = undefined), A.changed());
  const r = targetOf(key);
  return (
    <div class="select-text" role="dialog" aria-modal="true" aria-label={t("conv.select")}>
      <div class="scrim" onClick={close} />
      <div class="select-card">
        <div class="select-words" ref={words}>
          {text}
        </div>
        <div class="btns">
          {picked && r && (
            <Btn kind="primary" class="select-quote" label={t("quote.action")} onClick={() => {
                A.addQuotes([{ seq: r.seq, ...(r.findId ? { findId: r.findId } : {}), from: r.from, part: picked }]);
                window.getSelection()?.removeAllRanges();
                close();
              }}
            />
          )}
          <button type="button" class={`btn ${picked && r ? "secondary" : "primary"}`} onClick={close}>
            {t("conv.select.done")}
          </button>
          <button type="button" class="btn secondary" onClick={() => void copyAndSay(text, (ok) => (A.toast(t(ok ? "conv.copied" : "conv.copy.failed")), ok && close()))}>
            {t("conv.select.all")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** D256: the reply pebble. With a mouse, while the pointer is over something that can be replied
 *  to, one small clay pebble rests in the gutter beside it (left of the person's, right of the
 *  partner's, outside a note's card beside a find), its ledge on the bottom line. D495: the mark
 *  alone, never a word on it; its name is its aria-label and the browser's own delayed tooltip. D492: 拷贝 / Copy rests over it, the whole message (not for
 *  pictures alone); on a partner's message 朗读 / Read aloud over that. Touch has the swipe and
 *  the long-press menu instead. */
export function HoverReply({ k, copy = true }: { k?: string; copy?: boolean }) {
  if (!k) return null;
  const r = targets.get(k);
  return (
    <>
    {r?.from === "partner" && !r.findId && <HoverRead seq={r.seq} k={k} />}
    {/* D492: 拷贝 / Copy, the whole message, the pebble over the reply's. */}
    {copy && <CopyButton cls="hover-reply hover-copy" text={(b) => {
      const el = b.closest<HTMLElement>("[data-reply]");
      return el ? messageText(el) : undefined;
    }} />}
    <button
      type="button"
      class="hover-reply"
      aria-label={replyWord(r)}
      title={replyWord(r)}
      onClick={(ev) => {
        ev.stopPropagation();
        const r = targets.get(k);
        if (r) A.startReply(r);
      }}
    >
      <ReplyGlyph />
    </button>
    </>
  );
}

/** D305: a second pebble over the reply's, on a partner's message: 朗读 / Read aloud (or its stop). */
function HoverRead({ seq }: { seq: number; k: string }) {
  const text = A.S.channel.find((e) => e.firstSeq === seq)?.ai?.text;
  if (!text) return null;
  const on = readingNow(seq);
  const label = t(on ? "voice.read.stop" : "voice.read");
  return (
    <button
      type="button"
      class={`hover-reply hover-read${on ? " on" : ""}`}
      aria-label={label}
      title={label}
      onClick={(ev) => {
        ev.stopPropagation();
        toggleRead(seq, text);
      }}
    >
      <SpeakerGlyph size={16} on={on} />
    </button>
  );
}
