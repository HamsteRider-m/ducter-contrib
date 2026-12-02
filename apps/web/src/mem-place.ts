// D-PENDING (D575 (c)): Settings › 记忆 › 文件存到哪 / Where files are kept: where the files Ducter keeps
// in Nowledge Mem go from now on, by Mem's own name, and the way to change it: D575's own question (the
// same words as under a file). A change counts for future saves only; files already kept stay where
// they are, and the one line after a change says so. Mem's Spaces not read: the real state, with
// 再试一次 (a read-only read again), never a dead control. Kept apart from the view so tests read it.
import type { MemFileShared, MemFilesPlace } from "@ducter/protocol";
import type { Strings } from "./i18n.ts";
import { keepClauses } from "./format.ts";
import { memKeepSend } from "./mem-keep-state.ts";

type MemFilePick = "personal" | "shared";
export type PlaceAsk = MemFileShared & { pick?: MemFilePick };
/** The row's line, and what it offers: change (换个地方, then the question), ask (the question, open), retry. */
export type PlaceLook = { line: string; act?: "change" | "ask" | "retry"; ask?: PlaceAsk };

/** D575's sentence: where Mem would put it and who reads it (mem-keep.tsx's sharedWords, in one place). */
export function sharedSentence(L: Strings, s: MemFileShared): string {
  const key = `memfile.shared${s.personal ? "" : ".only"}${s.readers ? "" : ".some"}`;
  return keepClauses(s.readers ? L.t(key, s.label, String(s.readers)) : L.t(key, s.label));
}

export function filesPlaceLook(L: Strings, p: MemFilesPlace): PlaceLook {
  switch (p.state) {
    case "reading":
      return { line: L.t("memfile.place.reading") };
    case "default":
      return { line: L.t("memfile.place.default") };
    case "none":
      return { line: L.t("memfile.place.none"), act: "retry" };
    case "unread":
      return { line: L.t("memfile.place.unread", L.t(`memfile.why.${p.why ?? "unreachable"}`)), act: "retry" };
    case "ask":
      return { line: p.choice ? sharedSentence(L, p.choice) : L.t("memfile.place.none"), act: p.choice ? "ask" : "retry", ...(p.choice ? { ask: p.choice } : {}) };
  }
  const line = keepClauses(
    p.bound && p.label
      ? L.t("memfile.place.bound", p.label)
      : p.mine
        ? p.label
          ? L.t("memfile.place.mine", p.label)
          : L.t("memfile.place.mine.nameless")
        : p.readers
          ? L.t("memfile.place.shared", p.label ?? "", String(p.readers))
          : L.t("memfile.place.shared.some", p.label ?? ""),
  );
  // Another place to switch to only when Mem's target is shared and the person has their own Space.
  return p.choice?.personal ? { line, act: "change", ask: p.choice } : { line };
}

/** The one line after a change: where future files go, and that files already kept stay. */
export function filesPlaceSaid(L: Strings, pick: MemFilePick, s: MemFileShared): string {
  return pick === "personal" ? L.t("said.memplace.mine") : L.t("said.memplace.shared", s.label);
}

/** The person's answer again (future saves only), or no pick: read Mem's Spaces again. */
export function chooseFilesPlace(pick?: MemFilePick) {
  memKeepSend({ t: "mem_files_place", ...(pick ? { pick } : {}) });
}
