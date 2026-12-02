// D777 (issue #365): the person's words when no AI agent can take a task: what stands in
// each agent's way, and the agents only their Use it for tasks switch keeps out, named once as the
// one thing to do. Core says the facts (`Refusal`); this table says them in the person's language
// (D292), so a refused task's line in the conversation reads in theirs. The partner's own tool error
// stays core's English text (candidates.ts), which is never shown as is.
import { HARNESSES, HARNESS_IDS } from "./harnesses.ts";
import { fill, words, type LangTag } from "./lang.ts";
import type { CandidateBlock } from "./loadout.ts";

/** One refused task, as facts. */
export interface Refusal {
  /** The computer the person named, when it was the one that couldn't (devicePinProblem). */
  pin?: string;
  /** The task reads web pages. */
  web?: true;
  /** Nobody to ask about: no agent installed, or none signed in (there, with a pin). */
  empty?: "installed" | "signed_in";
  /** What stops each agent (the off-only ones left out), with its computers when that matters. */
  why: { agent: string; block?: CandidateBlock; devices?: string[] }[];
  /** The signed-in agents that only their Use it for tasks switch keeps from it. */
  off: string[];
}

/** Where the switch is, kept on one line (word joiners inside the Chinese words, no-break spaces around ›). */
const ZH_PATH = "设\u2060置\u00a0›\u00a0伙\u2060伴";
const ZH_SWITCH = "「用\u2060它\u2060做\u2060事」";
const EN_PATH = "Settings\u00a0›\u00a0Partner";

type Why = Record<CandidateBlock | "other", string>;

const list = (names: string[], sep: string, last: string) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(sep)}${last}${names[names.length - 1]}`);
const DRAW_AGENTS = HARNESS_IDS.filter((id) => HARNESSES[id].draws).map((id) => HARNESSES[id].name);

const TABLE: { en: Words; zh: Words } = {
  zh: {
    head: "现在没有 AI agent 能接{what}",
    pinHead: "{device} 接不了{what}",
    what: "这件事",
    quoted: "「{title}」",
    colon: "{head}：{rest}",
    listed: "{head}：{items}。{back}",
    items: "；",
    item: "{agent} {why}",
    on: "{agent}（{devices}）",
    and: " 和 ",
    sep: "、",
    or: " 或 ",
    titled: "{line}",
    installed: "还没装 AI agent。",
    signedIn: "还没有登录的 AI agent。",
    pinSignedIn: "{device} 上还没有登录的 AI agent。",
    offWeb: `{list} 可以做网页上的事，在 ${ZH_PATH} 里把${ZH_SWITCH}打开就行。`,
    offAny: `{list} 能接，在 ${ZH_PATH} 里把${ZH_SWITCH}打开就行。`,
    aloneWeb: `{list} 可以做网页上的事，但${ZH_SWITCH}关着；在 ${ZH_PATH} 里打开就行。`,
    aloneAny: `{list} 能接，但${ZH_SWITCH}关着；在 ${ZH_PATH} 里打开就行。`,
    why: {
      not_installed: "没装在那台设备上",
      signed_out: "还没登录",
      refuses_root: "不肯以 root 身份运行，而那台电脑上的 Ducter 是用 root 跑的",
      off: `的${ZH_SWITCH}关着`,
      reserve: "的额度只剩留给我回你消息的那部分",
      no_model: "还没选模型",
      offline: "所在的设备连不上",
      ruled_out: "你说过这类事不用它",
      direct_only: "只在你开口时做事，这次是我自己开始的",
      no_browser: "所在的电脑都不能上网",
      no_chrome: "要用你的 Chrome，它所在的电脑上没有",
      no_app: "要用 Mac 上的应用，它不在 Mac 上",
      elsewhere: "要用的文件夹在另一台电脑上",
      no_draw: DRAW_AGENTS.length ? `不会画图（只有 ${list(DRAW_AGENTS, "、", " 和 ")} 会）` : "不会画图",
      no_web: "在 Ducter 里不做网页上的事",
      no_phone: "要用手机，还没设置好",
      other: "在那里做不了这件事要的",
    },
  },
  en: {
    head: "No AI agent can take {what} right now",
    pinHead: "{device} can't take {what}",
    what: "this task",
    quoted: "this task",
    colon: "{head}: {rest}",
    listed: "{head} ({items}). {back}",
    items: "; ",
    item: "{agent}: {why}",
    on: "{agent} on {devices}",
    and: " and ",
    sep: ", ",
    or: " or ",
    titled: "{title}: {line}",
    installed: "no AI agent is installed yet.",
    signedIn: "no AI agent is signed in yet.",
    pinSignedIn: "{device} can't take this task: no AI agent is signed in there yet.",
    offWeb: `{list} can work on web pages: turn Use it for tasks back on for {or} in ${EN_PATH}.`,
    offAny: `{list} could take it: turn Use it for tasks back on for {or} in ${EN_PATH}.`,
    aloneWeb: `Use it for tasks is off for {list}, which can work on web pages; turn it back on in ${EN_PATH}.`,
    aloneAny: `Use it for tasks is off for {list}, which could take it; turn it back on in ${EN_PATH}.`,
    why: {
      not_installed: "it isn't installed on that device",
      signed_out: "it isn't signed in",
      refuses_root: "it won't run as root, and Ducter runs as root on that computer",
      off: "Use it for tasks is off for it",
      reserve: "only the part of its limit kept for my answers is left",
      no_model: "no model is picked for it yet",
      offline: "its device can't be reached",
      ruled_out: "you said not to use it for this kind of work",
      direct_only: "it works only when you ask, and this run is one I started myself",
      no_browser: "no computer it's on can browse the web",
      no_chrome: "it needs your Chrome, and no computer it's on has it",
      no_app: "it needs a Mac app, and it isn't on a Mac",
      elsewhere: "the folder is on another computer",
      no_draw: DRAW_AGENTS.length ? `it can't make pictures (only ${list(DRAW_AGENTS, ", ", " and ")} can)` : "it can't make pictures",
      no_web: "it doesn't work on web pages in Ducter",
      no_phone: "it needs a phone, and none is set up yet",
      other: "it can't do what this task needs there",
    },
  },
};

interface Words {
  head: string;
  pinHead: string;
  what: string;
  quoted: string;
  colon: string;
  listed: string;
  items: string;
  item: string;
  on: string;
  and: string;
  sep: string;
  or: string;
  titled: string;
  installed: string;
  signedIn: string;
  pinSignedIn: string;
  offWeb: string;
  offAny: string;
  aloneWeb: string;
  aloneAny: string;
  why: Why;
}

/** The person's one line for a refused task, in their language. */
export function refusalLine(lang: LangTag | undefined, r: Refusal, title?: string): string {
  const w = words(TABLE, lang);
  const what = title ? fill(w.quoted, { title }) : w.what;
  const head = r.pin ? fill(w.pinHead, { device: r.pin, what }) : fill(w.head, { what });
  if (r.empty) return r.pin && r.empty === "signed_in" ? fill(w.pinSignedIn, { device: r.pin }) : fill(w.colon, { head, rest: r.empty === "installed" ? w.installed : w.signedIn });
  const names = { list: list(r.off, w.sep, w.and), or: list(r.off, w.sep, w.or) };
  if (!r.why.length) return fill(w.colon, { head, rest: fill(r.web ? w.aloneWeb : w.aloneAny, names) });
  // A full-width bracket needs no space after it (Codex（Workstation）还没登录).
  const items = r.why.map((x) => fill(w.item, { agent: x.devices?.length ? fill(w.on, { agent: x.agent, devices: x.devices.join(w.sep) }) : x.agent, why: w.why[x.block ?? "other"] }).replace("） ", "）")).join(w.items);
  const back = r.off.length ? fill(r.web ? w.offWeb : w.offAny, names) : "";
  return fill(w.listed, { head, items, back }).trim();
}

/** A refused task's line in the conversation: its title, then the refusal. */
export function refusalTitled(lang: LangTag | undefined, title: string, r: Refusal): string {
  const w = words(TABLE, lang);
  return fill(w.titled, { title, line: refusalLine(lang, r, title) });
}
