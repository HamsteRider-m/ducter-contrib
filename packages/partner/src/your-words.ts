// The person's own words across a fresh session (D733, D-PENDING). A fresh seed (a re-cut, a cold
// start, a harness switch) is the one moment the partner can lose what the person said: the warm
// transcript holds every line until then. Code copies those lines into <your_words>; the model
// only reads them. Nothing here is model-written.
//
// Also here, behind a setting (D-PENDING, off by default): the trimmed window, where the
// partner's and the agents' long lines are cut to their first line with a pointer, so the same
// verbatim budget holds more of the person's words.
import type { Bodies, EventKind, LogEvent } from "../../protocol/src/index.ts";
import type { LogStore } from "../../protocol/src/internal.ts";
import { estTokens } from "./spine/digest.ts";
import { SPINE_KINDS } from "./spine/segment.ts";

/** D733: half the seed's window budget (24K), for the person's own words; harness-facts `windows.partner.yourWords`. */
export const YOUR_WORDS_CAP = 16_000;
/** D-PENDING: one line of the block is cut here, with a pointer to the whole line. */
export const YOUR_WORDS_LINE_CHARS = 600;

export interface WordLine {
  seq: number;
  text: string;
}

/**
 * Every user message of the conversation before `beforeSeq`, oldest first, redacted. Forwarded
 * thread text, Bridge messages (another kind) and media without words are not the person's own
 * words. `protect` names the lines that never yield (pins, lines a rule was kept from).
 */
export function earlierUserWords(
  log: Pick<LogStore, "read">,
  beforeSeq: number,
  o: { skip?: ReadonlySet<number>; redact: (t: string) => string; protect?: (seq: number) => boolean },
): { lines: WordLine[]; protect: Set<number> } {
  const lines: WordLine[] = [];
  const protect = new Set<number>();
  let from = 1;
  for (;;) {
    const page = log.read({ stream: "channel", fromSeq: from, kinds: ["user_msg"], limit: 500 });
    if (!page.length) break;
    for (const e of page) {
      if (e.seq >= beforeSeq) return { lines, protect };
      if (o.skip?.has(e.seq)) continue;
      const b = e.body as Bodies["user_msg"];
      if (b.forwarded || !b.text?.trim()) continue;
      if (o.protect?.(e.seq)) protect.add(e.seq);
      lines.push({ seq: e.seq, text: o.redact(b.text) });
    }
    const last = page[page.length - 1]!.seq;
    if (last < from || page.length < 500) break;
    from = last + 1;
  }
  return { lines, protect };
}

/** One line as the block shows it: whole up to 600 characters, else cut with a pointer to the rest. */
export function wordLine(l: WordLine, maxChars = YOUR_WORDS_LINE_CHARS): string {
  const chars = [...l.text];
  const text = chars.length > maxChars ? `${chars.slice(0, maxChars).join("")} …[${chars.length - maxChars} more characters: log_read #${l.seq}]` : l.text;
  return `#${l.seq} ${text}`;
}

/**
 * Which lines stay under the cap. Past it the oldest unprotected lines yield first, and they yield
 * in steps of a quarter of the cap, counted from the first line: the yielded prefix is a function
 * of the lines alone, so between steps the block only grows at its end (the seed's head stays the
 * same bytes from one cut to the next). A protected line never yields, even when the protected
 * lines alone pass the cap.
 */
export function keptWords(lines: WordLine[], protectedSeqs: ReadonlySet<number>, capTokens = YOUR_WORDS_CAP, maxChars = YOUR_WORDS_LINE_CHARS): WordLine[] {
  const size = (l: WordLine) => estTokens(wordLine(l, maxChars)) + 1;
  const total = lines.reduce((n, l) => n + size(l), 0);
  if (total <= capTokens) return lines;
  const step = Math.max(1, Math.floor(capTokens / 4));
  const due = Math.ceil((total - capTokens) / step) * step; // how much must yield, in whole steps
  const gone = new Set<number>();
  let freed = 0;
  for (const l of lines) {
    if (freed >= due) break;
    if (protectedSeqs.has(l.seq)) continue;
    gone.add(l.seq);
    freed += size(l);
  }
  return lines.filter((l) => !gone.has(l.seq));
}

/** The `<your_words>` block, or "" when no line is left. */
export function renderYourWords(lines: WordLine[], protectedSeqs: ReadonlySet<number>, capTokens = YOUR_WORDS_CAP, maxChars = YOUR_WORDS_LINE_CHARS): string {
  if (!lines.length || capTokens <= 0) return "";
  const kept = keptWords(lines, protectedSeqs, capTokens, maxChars);
  if (!kept.length) return "";
  const safe = (t: string) => t.replace(/<\/your_words/gi, "‹/your_words").replace(/<your_words/gi, "‹your_words");
  return `<your_words>\nThe person's own words from earlier in this conversation, copied exactly, oldest first; a very long one is cut where it says so. #n names a line of the conversation: log_read (stream "channel", fromSeq n) shows it whole, log_search finds anything else.\n\n${kept.map((l) => safe(wordLine(l, maxChars))).join("\n")}\n</your_words>`;
}

// ---------- the trimmed window (D-PENDING, an experiment behind a setting) ----------

/** The kinds whose long lines the trimmed window cuts: the partner's replies and the agents' reports. */
const TRIMMED: ReadonlySet<EventKind> = new Set<EventKind>(["ai_msg", "report"]);
/** A line at most this many tokens (about two short sentences) stays whole; a longer one keeps its first sentence, at most TRIM_KEEP characters. */
export const TRIM_OVER = 50;
export const TRIM_KEEP = 160;

/** A history line as the trimmed window shows it (the person's own lines are never trimmed). */
export function trimLine(e: LogEvent, line: string): string {
  if (!TRIMMED.has(e.kind) || estTokens(line) <= TRIM_OVER) return line;
  const first = line.split("\n")[0]!;
  const sentence = /^.*?[。！？!?]|^.*?\.(?=\s|$)/.exec(first)?.[0] ?? first;
  const head = [...sentence].length > TRIM_KEEP ? [...sentence].slice(0, TRIM_KEEP).join("") : sentence;
  return head.length >= line.length ? line : `${head} …[cut; log_read #${e.seq} for the rest]`;
}

/**
 * The trimmed window: the same token budget as the window it replaces, filled further back with
 * trimmed lines, so it holds more of the person's own words. It starts on a user message, like the
 * window. `line` renders an event as history (null: not shown).
 */
export function fillTrimmed(log: Pick<LogStore, "read">, window: LogEvent[], line: (e: LogEvent) => string | null, kinds: readonly EventKind[] = SPINE_KINDS): LogEvent[] {
  if (!window.length) return window;
  const full = (e: LogEvent) => {
    const l = line(e);
    return l === null ? 0 : estTokens(`#${e.seq} ${l}`);
  };
  const cut = (e: LogEvent) => {
    const l = line(e);
    return l === null ? 0 : estTokens(`#${e.seq} ${trimLine(e, l)}`);
  };
  const budget = window.reduce((n, e) => n + full(e), 0);
  let used = window.reduce((n, e) => n + cut(e), 0);
  const before = log.read({ stream: "channel", kinds: [...kinds], beforeSeq: window[0]!.seq, limit: 2000 }).sort((a, b) => a.seq - b.seq);
  const extra: LogEvent[] = [];
  for (let i = before.length - 1; i >= 0; i--) {
    const t = cut(before[i]!);
    if (used + t > budget) break;
    used += t;
    extra.unshift(before[i]!);
  }
  while (extra.length && extra[0]!.kind !== "user_msg") extra.shift();
  return [...extra, ...window];
}
