// D684 (#270): the web client's drawn shortcut hints in the viewer's own convention.
// On an Apple device a shortcut is drawn with its glyphs (⌘K); everywhere else it is words
// (Ctrl+K, Alt for ⌥, Enter, Backspace). Two keys collide off a Mac and are not just relabelled:
//   ⌃1–⌃9 (the nth task) becomes Alt+1–9, because Ctrl+1/2 are the app's own levels and the
//   browser's tab switch; ⌥⌘1–8 (partners) becomes Ctrl+Shift+1–8, because Ctrl+Alt+digit is
//   AltGr on many European layouts and types a character. The handlers use the same split.
const apple = (): boolean => {
  if (typeof navigator === "undefined") return true;
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = `${n.userAgentData?.platform ?? ""} ${navigator.platform ?? ""} ${navigator.userAgent ?? ""}`;
  // An iPad with a keyboard reports MacIntel + touches; it is Apple, so ⌘ holds.
  if (/iphone|ipad|ipod/i.test(p)) return true;
  if (/mac/i.test(p)) return true;
  return navigator.platform === "MacIntel" && (navigator.maxTouchPoints ?? 0) > 1;
};

/** Whether this viewer uses Apple's keys (⌘, ⌥), decided once per page. */
export const IS_APPLE: boolean = apple();

const SPECIAL: Record<string, string> = {
  "⌃1–⌃9": "Alt+1–9",
  "⌥⌘1–⌥⌘8": "Ctrl+Shift+1–8",
  "⌃N ⌃P": "Alt+N Alt+P",
};

/** One token of a shortcut ("⇧⌘enter", "⌘,", "⌃1–⌃9") in the platform's own words. */
export function keyToken(token: string, isApple = IS_APPLE): string {
  if (isApple) return token;
  const special = SPECIAL[token];
  if (special) return special;
  let ctrl = false;
  let alt = false;
  let shift = false;
  let base = "";
  for (const ch of token) {
    if (ch === "⌘" || ch === "⌃") ctrl = true;
    else if (ch === "⌥") alt = true;
    else if (ch === "⇧") shift = true;
    else base += ch;
  }
  base =
    base === "enter" || base === "Return" || base === "\u21A9" || base === "⏎" ? "Enter"
    : base === "\u232B" || base === "Backspace" ? "Backspace"
    : base === "esc" ? "Esc"
    : base;
  const mods = [ctrl ? "Ctrl" : "", alt ? "Alt" : "", shift ? "Shift" : ""].filter(Boolean);
  return [...mods, base].join("+") || token;
}

/** A whole hint ("⌘⇧[ ⌘⇧]", "⌘K") in this platform's words; Apple's is unchanged. */
export function keyHint(hint: string, isApple = IS_APPLE): string {
  if (isApple) return hint;
  const special = SPECIAL[hint];
  if (special) return special;
  return hint.split(" ").map((k) => keyToken(k, false)).join(" ");
}

const TOKEN = /[⌘⌥⌃⇧]+(?:⏎|\u21A9|\u232B|enter|Return|[A-Za-z0-9,./[\]]+)/g;

/**
 * A sentence with drawn keys in it ("⌘⇧D 随时切换。"): its keys are said in this platform's words
 * and the rest of the sentence is untouched. Used once, when a translation is read.
 */
export function keyWords(text: string, isApple = IS_APPLE): string {
  if (isApple || !/[⌘⌥⌃⇧\u232B⏎\u21A9]/.test(text)) return text;
  let out = text
    .replaceAll("⌘ 退格", "⌘\u232B")
    .replaceAll("⌘ Delete", "⌘\u232B")
    .replaceAll("⌘ 回车", "⌘⏎")
    .replaceAll("⌘ Return", "⌘⏎");
  out = out.replace(TOKEN, (m) => keyToken(m, false));
  // A lone glyph left in prose ("⌘-click"): its word, never a stray symbol off a Mac.
  return out.replaceAll("⌘", "Ctrl+").replaceAll("⌥", "Alt+").replaceAll("⌃", "Ctrl+").replaceAll("⇧", "Shift+").replaceAll("\u232B", "Backspace").replaceAll("⏎", "Enter");
}
