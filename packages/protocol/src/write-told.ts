// D774 (#353): the words around a connection write done without asking. One line at the end of
// the turn says what went (each in the card words the partner wrote for it, its goLabel), once more
// the first time a go is used (D413's first-use line), and a go a burst or two errors stopped. A
// fallback card after a failure says so first. A table per language (D292); code writes them, never
// the model, so it is exactly one line.
import { fill, words, type LangTag } from "./lang.ts";

const TOLD = {
  zh: {
    one: "按你说的，没问就做了：{list}。",
    many: "按你说的，没问就做了这 {n} 个：{list}。",
    more: "等 {n} 个",
    sep: "、",
    join: "",
    first: "以后这类都直接做，做完告诉你一声；都在「替你做过的」里，想收回说一声。",
    burst: "一下子做了太多次「{what}」，我先停下，下一次先问你。",
    errors: "「{what}」连着出错两次，我先停下，下一次先问你。",
    lost: "上次没问就做的那一下，{connection} 没回话，可能已经做了。先看一眼再定：",
    failed: "上次没问就做没成。",
    retry: "上一次没成，这次改过了。",
  },
  en: {
    one: "Done without asking, as you said: {list}.",
    many: "Done {n} without asking, as you said: {list}.",
    more: "and {n} more",
    sep: ", ",
    join: " ",
    first: "From now on this kind goes without asking and I'll tell you after; it's all in Done for you, and you can take it back any time.",
    burst: "That was a lot of “{what}” at once, so I've stopped doing it without asking; the next one asks you first.",
    errors: "“{what}” failed twice in a row, so I've stopped doing it without asking; the next one asks you first.",
    lost: "Last time, done without asking, {connection} didn't answer, so it may have gone through. Check first: ",
    failed: "Doing it without asking didn't work last time. ",
    retry: "The last try didn't go through; this one is corrected. ",
  },
};

const SHOWN = 3;

/** The one line at the end of a turn, or nothing when nothing went and nothing stopped. */
export function toldLine(lang: LangTag | undefined, v: { done: string[]; first?: boolean; stopped?: { why: "burst" | "errors"; what: string } }): string | undefined {
  const w = words(TOLD, lang);
  const parts: string[] = [];
  if (v.done.length) {
    const shown = v.done.slice(0, SHOWN);
    const list = shown.join(w.sep) + (v.done.length > SHOWN ? `${w.sep}${fill(w.more, { n: v.done.length - SHOWN })}` : "");
    parts.push(fill(v.done.length === 1 ? w.one : w.many, { n: v.done.length, list }));
    if (v.first) parts.push(w.first);
  }
  if (v.stopped) parts.push(fill(w[v.stopped.why], { what: v.stopped.what }));
  return parts.length ? parts.join(w.join) : undefined;
}

/** #388: the first words of a card that asks again, corrected, after its write failed on Go. */
export function retryWords(lang: LangTag | undefined): string {
  return words(TOLD, lang).retry;
}

/** The fallback card's first words when a kept go held back after a failure (never retried by Ducter). */
export function heldWords(lang: LangTag | undefined, why: "failed" | "lost", connection: string): string {
  const w = words(TOLD, lang);
  return why === "lost" ? fill(w.lost, { connection }) : w.failed;
}
