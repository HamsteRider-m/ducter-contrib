// D-PENDING: landing on a row in Settings, the one way any link opens a pane for one row — an
// Overview need, a way over from another pane (去设置, 在导入里看), a found setting (D663's jump). Kept
// apart from setfind.ts's index so a pane can link without importing the whole index. SetLanding
// (setfind-view.tsx) does the landing; the Mac's twin is landOn in views/setfind.go.
import type { SettingsPage } from "./app.ts";
import { A } from "./app.ts";

type Page = Exclude<SettingsPage, "">;

const ZW = /[​⁠­]/g;
/** Words as compared: NFKC, lower case, no zero-width joins, a printf verb as a gap. */
export const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(ZW, "").replace(/%(\[\d+\])?[sd]/g, " ").trim();

/** Where a jump is landing: the pane, the words its row draws, and its group's heading. */
export type Landing = { id: string; page: Page; own: string[]; near?: string; at: number };

export const SFState: { land?: Landing } = {};

/**
 * Opens `page` landed on the row whose title is one of `titles` as the pane draws it: scrolled to the
 * centre, the find's tint, the focus on its control. `near` is the group heading landed on when the
 * row isn't drawn. No titles: the pane's top, as a plain open.
 */
export function landOn(page: Page, titles: string[], near?: string, id = "") {
  const own = titles.map(norm).filter(Boolean);
  SFState.land = own.length || near ? { id, page, own, ...(near ? { near: norm(near) } : {}), at: Date.now() } : undefined;
  A.openSettings(page);
}
