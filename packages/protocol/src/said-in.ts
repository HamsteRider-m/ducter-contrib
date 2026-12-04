// D-PENDING (the hello in the viewer's language): words the home's own code writes into the Log
// (the partner's first words, the answer to a look, the line the first time the home can think)
// are written once, in every language that has a table, beside the text as said. Each client
// shows the one for its own interface language, so a zh client and an en client on one home each
// read their own, and a person who switches the interface reads the switch at once. The Log is
// never rewritten for it; `text` stays the words as said, in the language the home knew then, and
// is what the partner reads back.
import type { Bodies, FirstStart } from "./index.ts";
import { fallbackChain, UI_LANGS, type LangTag } from "./lang.ts";

/** One language's rendering of a code-written message: its words, and its first words' starts. */
export interface SaidIn {
  text: string;
  starts?: FirstStart[];
  blindLine?: string;
}

/** The same words in every language with a table (D292: zh and en today; the engine doesn't care). */
export function inTables(render: (lang: LangTag) => SaidIn): Record<LangTag, SaidIn> {
  return Object.fromEntries(UI_LANGS.map((l) => [l, render(l)]));
}

/**
 * The message as a viewer in `locale` reads it: the rendering on the locale's fallback chain, else
 * the words as said. A message the model wrote has no renderings and comes back unchanged.
 */
export function shownIn(ai: Bodies["ai_msg"], locale: LangTag | undefined): Bodies["ai_msg"] {
  const by = ai.inLang;
  if (!by) return ai;
  let v: SaidIn | undefined;
  for (const c of fallbackChain(locale)) if ((v = by[c])) break;
  if (!v) return ai;
  const first = ai.first ? { ...ai.first, ...(v.starts ? { starts: v.starts } : {}), ...(v.blindLine ? { blindLine: v.blindLine } : {}) } : undefined;
  return { ...ai, text: v.text, ...(first ? { first } : {}) };
}
