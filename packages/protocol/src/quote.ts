// D-PENDING (#307, HamsteRider-m): 引用 / Quote (design/remarks.md). Select words in any message of
// the conversation, one quiet 引用 / Quote, and the part becomes a numbered chip in the composer
// with an optional one-line note; several parts from several messages go with the next send in
// one turn. The client names each part (the message's seq, a find in it, the words); the home
// checks the words against the message as it reads now and logs a QuoteRef inside the user_msg;
// the partner reads them in one <ducter-refs> fence after the person's words.
//
// What is shared by the home and every client lives here: the caps, the cleaning of what a client
// sent, the cut (by code points, at a word, never splitting a surrogate pair), and the chip's label.
import type { MediaRef } from "./media.ts";
import type { ReplyRef } from "./index.ts";

/** At most this many quotes ride with one send. */
export const QUOTES_MAX = 8;
/** A quote's words, in code points. */
export const QUOTE_MAX = 600;
/** The person's note on a quote, in code points. */
export const QUOTE_NOTE_MAX = 280;
/** A quote's own id (the client's), in characters. */
export const QUOTE_ID_MAX = 24;
/** A chip's label, in code points (the quotation marks included). */
export const QUOTE_LABEL_MAX = 42;

/** A client's half of one quote: the message (and a find in it), the words picked, the note. */
export interface QuoteWant {
  id: string;
  seq: number;
  findId?: string;
  /** The words as the person selected them; a code block's keep their lines. */
  part: string;
  note?: string;
}

/** One quote as the home logged it (inside the user_msg): ReplyRef's anchor, never an answer. */
export interface QuoteRef extends Omit<ReplyRef, "answers" | "ask" | "part"> {
  /** Its number, 1..8, in the order the person made them. */
  n: number;
  /** The client's id for it (its chip). */
  id: string;
  note?: string;
  /** The words are in that message as it reads now; false: it reads differently now (the quote keeps what the person saw). */
  found: boolean;
  /** The words came from a code block: kept verbatim, lines and all. */
  code?: boolean;
  /** It quotes a question still open then: the quote never answers it (its card does, or a whole-message Reply). */
  open?: boolean;
  media?: MediaRef[];
}

const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const CJK = /[぀-ヿ㐀-鿿가-힯]/;

/**
 * At most n code points, cut at a word (anywhere in CJK), an ellipsis when cut. Prose comes out on
 * one line; a code quote (keepLines) keeps its lines and indentation, only its ends trimmed.
 */
export function clipPart(s: string, n = QUOTE_MAX, keepLines = false): { text: string; clipped: boolean } {
  const t = keepLines ? String(s ?? "").replace(/\r\n?/g, "\n").replace(/^\s*\n|\s+$/g, "") : flat(String(s ?? ""));
  const cs = [...t];
  if (cs.length <= n) return { text: t, clipped: false };
  let cut = cs.slice(0, n - 1).join("");
  const sp = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("\n"));
  if (sp > cut.length * 0.6 && !CJK.test(cut.slice(sp - 1, sp + 2))) cut = cut.slice(0, sp);
  return { text: cut.replace(/[\s,.;:，。；：、]+$/, "") + "…", clipped: true };
}

/** What a client sent as quotes, cleaned one by one: at most QUOTES_MAX, ids unique, words and notes cut. */
export function cleanQuotes(v: unknown): QuoteWant[] {
  if (!Array.isArray(v)) return [];
  const out: QuoteWant[] = [];
  for (const r of v) {
    if (out.length >= QUOTES_MAX) break;
    if (!r || typeof r !== "object") continue;
    const { id, seq, findId, part, note } = r as Record<string, unknown>;
    const cid = String(id ?? "").replace(/[\p{Cc}]/gu, "").trim().slice(0, QUOTE_ID_MAX);
    const s = Math.floor(Number(seq));
    if (!cid || out.some((o) => o.id === cid) || !Number.isFinite(s) || s <= 0) continue;
    const p = clipPart(String(part ?? ""), QUOTE_MAX, true).text;
    if (!flat(p)) continue;
    const nt = clipPart(String(note ?? ""), QUOTE_NOTE_MAX).text;
    const fid = typeof findId === "string" ? findId.slice(0, 80) : "";
    out.push({ id: cid, seq: s, ...(fid ? { findId: fid } : {}), part: p, ...(nt ? { note: nt } : {}) });
  }
  return out;
}

/** Each language's own quotation marks. */
const MARKS: Record<"zh" | "en", [string, string]> = { zh: ["「", "」"], en: ["“", "”"] };

/** A chip's label: the quote in the language's own marks (「…」 in zh, “…” in en), one line, cut. */
export function quoteLabel(s: string, lang: "zh" | "en"): string {
  const words = clipPart(flat(s), QUOTE_LABEL_MAX - 2).text;
  const [open, close] = MARKS[lang];
  return `${open}${words}${close}`;
}
