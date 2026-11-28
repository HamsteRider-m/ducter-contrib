// D684 (#270): a drawn shortcut is said in the viewer's own convention, and the two keys that
// collide off a Mac are not only relabelled: the handlers use Alt+1–9 and Ctrl+Shift+1–4 there.
import { expect, test } from "bun:test";
import { keyHint, keyToken, keyWords } from "../src/keys-label.ts";
import { nthKeyOn } from "../src/onhand.tsx";
import { partnerKeyOn } from "../src/partners.tsx";

test("Apple keeps its glyphs; elsewhere they are words in Windows' order", () => {
  expect(keyHint("⌘K", true)).toBe("⌘K");
  expect(keyHint("⌘K", false)).toBe("Ctrl+K");
  expect(keyHint("⇧⌘enter", false)).toBe("Ctrl+Shift+Enter");
  expect(keyHint("⌥⌘B", false)).toBe("Ctrl+Alt+B");
  expect(keyHint("⌘⇧[ ⌘⇧]", false)).toBe("Ctrl+Shift+[ Ctrl+Shift+]");
  expect(keyHint("⌘,", false)).toBe("Ctrl+,");
  expect(keyToken("⌫", false)).toBe("Backspace");
});

test("the two collisions: Alt+1–9 and Ctrl+Shift+1–4 off a Mac", () => {
  expect(keyHint("⌃1–⌃9", false)).toBe("Alt+1–9");
  expect(keyHint("⌥⌘1–⌥⌘4", false)).toBe("Ctrl+Shift+1–4");
  expect(keyHint("⌃N ⌃P", false)).toBe("Alt+N Alt+P");
});

test("a sentence's keys change, the rest of the sentence does not", () => {
  expect(keyWords("紧凑：⌘⇧D 随时切换。", false)).toBe("紧凑：Ctrl+Shift+D 随时切换。");
  expect(keyWords("⇧⌘⏎ 开始并新建下一个", false)).toBe("Ctrl+Shift+Enter 开始并新建下一个");
  expect(keyWords("⌘ 退格", false)).toBe("Ctrl+Backspace");
  expect(keyWords("⌘ Delete", false)).toBe("Ctrl+Backspace");
  expect(keyWords("⌘ 回车", false)).toBe("Ctrl+Enter");
  expect(keyWords("紧凑：⌘⇧D 随时切换。", true)).toBe("紧凑：⌘⇧D 随时切换。");
});

test("the key that opens the nth task is ⌃1–9 on a Mac and Alt+1–9 elsewhere", () => {
  const e = (o: Partial<Record<"ctrlKey" | "altKey" | "metaKey" | "shiftKey", boolean>>) => ({ ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, ...o });
  expect(nthKeyOn(e({ ctrlKey: true }), true)).toBe(true);
  expect(nthKeyOn(e({ ctrlKey: true }), false)).toBe(false);
  expect(nthKeyOn(e({ altKey: true }), false)).toBe(true);
  expect(nthKeyOn(e({ altKey: true }), true)).toBe(false);
  expect(nthKeyOn(e({ altKey: true, shiftKey: true }), false)).toBe(false);
});

test("the key for a partner is ⌥⌘1–4 on a Mac and Ctrl+Shift+1–4 elsewhere", () => {
  const e = (o: Partial<Record<"ctrlKey" | "altKey" | "metaKey" | "shiftKey", boolean>>) => ({ ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, ...o });
  expect(partnerKeyOn(e({ metaKey: true, altKey: true }), true)).toBe(true);
  expect(partnerKeyOn(e({ ctrlKey: true, altKey: true }), false)).toBe(false); // AltGr: never
  expect(partnerKeyOn(e({ ctrlKey: true, shiftKey: true }), false)).toBe(true);
  expect(partnerKeyOn(e({ ctrlKey: true, shiftKey: true }), true)).toBe(false);
});
