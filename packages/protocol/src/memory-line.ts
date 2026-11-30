// D304, D709: the words of the quiet memory lines, shared by every surface that is not a client
// with the memory card: the chat apps (core/src/channels/hub.ts) and `ducter say` / `ducter tail`
// (packages/cli/src/talk.ts). The apps' own strings live in their i18n; these are the glossary's
// words (design/product-model.md) and must read the same:
//   记下了「{title}」 / Noted “{title}”
//   想起了你 {date} 说的 / Remembered from what you said on {date}
//   … and the tool / you / past-conversation forms.
// A line never carries a memory's text, only its title (记下了) or where it came from (想起了).
import { fill, words, type LangTag } from "./lang.ts";

export interface RecallLine {
  by: "said" | "tool" | "you";
  from?: string;
  thread?: true;
  date?: string;
}

const WORD_TABLE = {
  zh: {
    noted: "记下了「{title}」",
    recall: {
      said: "想起了你 {date} 说的",
      saidAny: "想起了你说过的",
      tool: "想起了 {date} {tool} 记下的",
      toolAny: "想起了 {tool} 记下的",
      you: "想起了 {date} 你记下的",
      youAny: "想起了你记下的",
      thread: "想起了你 {date} 和 {tool} 聊的",
      threadAny: "想起了你和 {tool} 聊过的",
    },
  },
  en: {
    noted: "Noted “{title}”",
    recall: {
      said: "Remembered from what you said on {date}",
      saidAny: "Remembered from what you said",
      tool: "Remembered from what {tool} saved on {date}",
      toolAny: "Remembered from what {tool} saved",
      you: "Remembered from what you saved on {date}",
      youAny: "Remembered from what you saved",
      thread: "Remembered your talk with {tool} on {date}",
      threadAny: "Remembered your talk with {tool}",
    },
  },
} as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A calendar day as the apps say it: "11 月 10 日" / "Nov 10", the year only when it isn't this one. */
export function memoryDay(lang: LangTag, ymd: string | undefined, now = Date.now()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? "");
  if (!m) return "";
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const sameYear = new Date(now).getFullYear() === year;
  if (words(WORD_TABLE, lang) === WORD_TABLE.zh) return `${sameYear ? "" : `${year} 年 `}${month} 月 ${day} 日`;
  return `${MONTHS[month - 1] ?? String(month)} ${day}${sameYear ? "" : ` ${year}`}`;
}

/** One 记下了 / Noted line: the title only, never the memory's text. */
export function notedLine(lang: LangTag, title: string): string {
  return fill(words(WORD_TABLE, lang).noted, { title });
}

/** One 想起了 / Remembered line: who it is from and the day, never the memory's title or text. */
export function recallLineWords(line: RecallLine, lang: LangTag, now = Date.now()): string {
  const t = words(WORD_TABLE, lang).recall;
  const date = memoryDay(lang, line.date, now);
  if (line.thread && line.from) return date ? fill(t.thread, { tool: line.from, date }) : fill(t.threadAny, { tool: line.from });
  let by = line.by;
  if (by !== "said" && by !== "tool") by = "you";
  if (by === "tool" && !line.from) by = "you";
  if (by === "tool") return date ? fill(t.tool, { tool: line.from!, date }) : fill(t.toolAny, { tool: line.from! });
  return date ? fill(t[by], { date }) : fill(t[`${by}Any`], {});
}

/**
 * D709: a line as a link where the surface can open one. The label is the whole line; `]`, `[`
 * and `\` are escaped so a title can never break the Markdown link. A surface with no link support
 * gets the plain words (the caller decides).
 */
export function memoryLineLink(text: string, url: string | undefined): string {
  if (!url) return text;
  const label = text.replace(/\\/g, "\\\\").replace(/\[/g, "\\[").replace(/\]/g, "\\]");
  return `[${label}](${url.replace(/[()\s]/g, encodeURIComponent)})`;
}
