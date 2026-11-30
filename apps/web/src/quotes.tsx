// #307 (D737, HamsteRider-m): 引用 / Quote (design/remarks.md). Select words in any message of
// the conversation and one quiet pill offers 引用 / Quote (on a phone, the Select text sheet's bar
// does). The part becomes a numbered chip in the composer, Point's shared chip (point-chips.tsx),
// with a one-line note under the chips: Enter saves it and gives the reading back, ⌘/Ctrl+Enter
// saves and sends, Esc closes it (the chip stays), never while an IME composes. Up to 8; × removes
// one, Clear all. A selection across two messages is one chip per message. The sent bubble shows
// the same chips without ×; a tap brings the message they came from back into view.
import { QUOTE_NOTE_MAX, quoteLabel, type QuoteRef } from "@ducter/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { A, type QuoteDraft } from "./app.ts";
import { Field } from "./controls.tsx";
import { PointChips, type ChipWords } from "./point-chips.tsx";
import { targetOf } from "./reply.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
const lang = (): "zh" | "en" => (String(A.L.lang).startsWith("zh") ? "zh" : "en");
const WORDS: ChipWords = { list: "quote.chips", remove: "quote.remove", clear: "quote.clear", clearAbout: "quote.clear.about" };

/** The drawn quote mark (two open commas), on the 16 grid at the chevron's stroke. Never a text glyph. */
export function QuoteGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg class="quote-glyph" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6.6 4.4c-2 .7-3.3 2.4-3.3 4.6v2.6h3V8.7h-2" />
      <path d="M12.7 4.4c-2 .7-3.3 2.4-3.3 4.6v2.6h3V8.7h-2" />
    </svg>
  );
}

/** What is never quoted as words: the copy and reply pebbles, an imprint, a picture or file card, chips. */
const SKIP = ".code-copy, .hover-reply, .imprint, .media, .quote-chips, .sent-quotes";
const BLOCK = "p, li, pre, div, h1, h2, h3, h4, h5, h6, tr, td, th, blockquote";

/** One message's share of a selection: its words (a code block's with their lines), whether all from code. */
function wordsIn(el: HTMLElement, range: Range): { text: string; code: boolean } {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let out = "";
  let lastBlock: Element | null = null;
  let code = true;
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    if (!range.intersectsNode(n) || n.parentElement?.closest(SKIP)) continue;
    const from = n === range.startContainer ? range.startOffset : 0;
    const to = n === range.endContainer ? range.endOffset : n.data.length;
    const piece = n.data.slice(from, to);
    if (!piece) continue;
    const block = n.parentElement?.closest(BLOCK) ?? null;
    if (out && block !== lastBlock) out += "\n";
    lastBlock = block;
    if (!n.parentElement?.closest("pre")) code = code && !piece.trim();
    out += piece;
  }
  return { text: out, code: code && !!out.trim() };
}

/**
 * The parts a selection makes: one per message it touches (the innermost [data-reply] that can be
 * replied to), in the conversation's order, each with its message and its words.
 */
export function partsOf(range: Range, root: HTMLElement): Omit<QuoteDraft, "id" | "note">[] {
  const hits = [...root.querySelectorAll<HTMLElement>("[data-reply]")].filter((el) => range.intersectsNode(el));
  const inner = hits.filter((el) => !hits.some((o) => o !== el && el.contains(o)));
  const out: Omit<QuoteDraft, "id" | "note">[] = [];
  for (const el of inner) {
    const r = targetOf(el.dataset.reply);
    if (!r || r.subject) continue; // #329: a task card is replied to whole, never quoted as words
    const { text, code } = wordsIn(el, range);
    const part = code ? text.replace(/^\s*\n|\s+$/g, "") : text.replace(/\s+/g, " ").trim();
    if (!part) continue;
    out.push({ seq: r.seq, ...(r.findId ? { findId: r.findId } : {}), from: r.from, part, ...(code ? { code: true } : {}) });
  }
  return out;
}

/** A wide screen with a mouse: words selected in the conversation get one quiet pill, 引用 / Quote. */
export function QuotePill({ scroller }: { scroller: { current: HTMLElement | null } }) {
  const [at, setAt] = useState<{ x: number; y: number; parts: Omit<QuoteDraft, "id" | "note">[] } | undefined>();
  const pill = useRef<HTMLButtonElement>(null);
  const last = useRef("");
  useEffect(() => {
    const check = () => {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      const root = scroller.current;
      if (!sel || !text || sel.rangeCount === 0 || !root) return void (!text && ((last.current = ""), setAt(undefined)));
      if (text === last.current) return;
      const range = sel.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return void setAt(undefined);
      const parts = partsOf(range, root);
      if (!parts.length) return void setAt(undefined);
      const r = range.getBoundingClientRect();
      last.current = text;
      // Above the words; under them when the conversation's top edge is too close (never over the header).
      const top = root.getBoundingClientRect().top;
      setAt({ x: Math.min(Math.max(r.left + r.width / 2, 60), window.innerWidth - 60), y: r.top - 44 >= top + 4 ? r.top - 44 : r.bottom + 8, parts });
    };
    const gone = () => !window.getSelection()?.toString().trim() && ((last.current = ""), setAt(undefined));
    // Tab from a keyboard selection reaches the pill (then Enter or Space quotes).
    const tab = (ev: KeyboardEvent) => {
      const f = document.activeElement;
      if (ev.key === "Tab" && !ev.shiftKey && pill.current && f !== pill.current && !(f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement)) ev.preventDefault(), pill.current.focus();
    };
    document.addEventListener("mouseup", check);
    document.addEventListener("keyup", check);
    document.addEventListener("selectionchange", gone);
    document.addEventListener("keydown", tab);
    return () => {
      document.removeEventListener("mouseup", check);
      document.removeEventListener("keyup", check);
      document.removeEventListener("selectionchange", gone);
      document.removeEventListener("keydown", tab);
    };
  }, []);
  if (!at) return null;
  return (
    <button
      ref={pill}
      type="button"
      class="quote-pill"
      style={{ left: `${at.x}px`, top: `${Math.max(8, at.y)}px` }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        A.addQuotes(at.parts);
        window.getSelection()?.removeAllRanges();
        last.current = "";
        setAt(undefined);
      }}
    >
      <QuoteGlyph />
      <span>{t("quote.action")}</span>
    </button>
  );
}

/** The quotes in the conversation's composer: Point's chips, then the open one's note. */
export function QuoteChips({ onSend }: { onSend: () => void }) {
  // The open note takes the keyboard each time one opens (a new quote, or a chip tapped).
  useEffect(() => {
    if (A.quoteNote) requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".quote-note .field")?.focus());
  }, [A.quoteNote]);
  const qs = A.quotes;
  if (!qs.length) return null;
  const open = qs.find((q) => q.id === A.quoteNote);
  const done = () => {
    A.openQuoteNote(undefined);
    (document.activeElement as HTMLElement | null)?.blur?.();
  };
  return (
    <div class="quote-chips">
      <PointChips
        items={qs.map((q) => ({ id: q.id, label: quoteLabel(q.part, lang()), title: q.part, ...(q.note.trim() ? { note: q.note.trim() } : {}), ...(q.code ? { mono: true } : {}) }))}
        words={WORDS}
        open={A.quoteNote}
        onOpen={(id) => A.openQuoteNote(A.quoteNote === id ? undefined : id)}
        onRemove={(id) => A.removeQuote(id)}
        onClear={A.quotes.length > 1 ? () => A.removeQuote() : undefined}
      />
      {open && (
        <div class="quote-note" key={open.id}>
          <b class="point-n" aria-hidden="true">
            {qs.indexOf(open) + 1}
          </b>
          <Field
            value={open.note}
            label={t("quote.note.place")}
            placeholder={t("quote.note.place")}
            maxLength={QUOTE_NOTE_MAX}
            autoFocus
            onInput={(v) => A.noteQuote(open.id, v)}
            onKeyDown={(ev) => {
              if (ev.isComposing || ev.keyCode === 229) return; // D704: an IME's Enter and Esc are its own
              if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) return void (ev.preventDefault(), A.openQuoteNote(undefined), onSend());
              if (ev.key === "Enter" || ev.key === "Escape") return void (ev.preventDefault(), ev.stopPropagation(), done());
            }}
          />
        </div>
      )}
    </div>
  );
}

/** A sent message's quotes: the same chips without ×; a tap finds the message each came from. */
export function SentQuotes({ quotes }: { quotes: QuoteRef[] | undefined }) {
  if (!quotes?.length) return null;
  return (
    <PointChips
      cls="sent-quotes"
      items={quotes.map((q) => ({ id: q.id || String(q.n), label: quoteLabel(q.quote, lang()), title: q.quote, ...(q.note ? { note: q.note } : {}), ...(q.code ? { mono: true } : {}) }))}
      words={WORDS}
      onOpen={(id) => {
        const q = quotes.find((x) => (x.id || String(x.n)) === id);
        if (q) A.jumpTo(q.seq);
      }}
    />
  );
}
