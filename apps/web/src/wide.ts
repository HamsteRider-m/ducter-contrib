// Wide layouts (D176, D184). The client is one page at every size: a phone, an iPad in any
// multitasking size, a foldable opening and closing, a browser window being dragged. The layout
// follows the width the page has now (never the device or the orientation), and changes in
// place: what is typed, the route and the open sheet stay.
//
// Wide, the two panes are the default: the conversation, and On hand (or the task opened from it)
// beside it. On hand, and an opened task, can each take the whole screen as the Mac app shows
// them, and come back beside the conversation in one move (D184).
import { useEffect, useState } from "preact/hooks";
import { A, type Route } from "./app.ts";
import { canFill, currentSplit, markSplit, onFoldChange, WIDE, type Split } from "./fold.ts";
import { escPause } from "./esc.ts";

/** Two panes from WIDE (fold.ts): an iPad held across (1133–1366), a 13" iPad upright (1024–1032),
 *  a wide window. Under it, one column: a phone, Split View's thirds and halves, an 11" iPad
 *  upright, a foldable's inner display without a fold in view. A fold in view splits the panes at
 *  the fold instead, at any width (D182, fold.ts). Keep in step with `.panes` in static/app.css. */
export { WIDE };

const query = () => (typeof matchMedia === "function" ? matchMedia(WIDE) : undefined);

/** Two panes: wide enough, or a foldable's fold in view (D182, fold.ts). */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => !!query()?.matches);
  const split = useSplit();
  useEffect(() => {
    const q = query();
    if (!q) return;
    const on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return wide || !!split;
}

/** A phone's width (under 700, where sheets rise from the bottom and the header holds only the
 *  screen's own actions; D484). Follows the width as it changes. */
export const PHONE = "(max-width: 699px)";
/** D548: a narrow phone (the bar keeps one line: the others, the name over one count, one button
 *  for the places). */
export const NARROW = "(max-width: 560px)";
export const phoneNow = () => typeof matchMedia === "function" && matchMedia(PHONE).matches;
export function usePhone(): boolean {
  const [phone, setPhone] = useState(phoneNow);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const q = matchMedia(PHONE);
    const on = () => setPhone(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return phone;
}

/** How the panes split at a fold right now, kept on the page for CSS (data-split, --fold-*). */
export function useSplit(): Split | undefined {
  const [split, setSplit] = useState(currentSplit);
  useEffect(() => {
    const on = () => {
      const s = currentSplit();
      markSplit(s);
      setSplit((p) => (p?.kind === s?.kind && p?.a === s?.a && p?.gap === s?.gap && p?.flat === s?.flat ? p : s));
    };
    on();
    return onFoldChange(on);
  }, []);
  return split;
}

/** D184: the level shown takes the whole screen (On hand, or an opened task, as the Mac shows
 *  them) instead of standing beside the conversation. Only wide, and only where canFill allows;
 *  elsewhere a whole-screen route is drawn as it would be without it. */
export function useFill(): boolean {
  const wide = useWide();
  const split = useSplit();
  const r = A.route;
  return r.name !== "conv" && !!r.full && canFill(r.name, wide, split);
}

/** Whether a level could take the whole screen here (the side pane's expand button). */
export function useCanFill(level: "onhand" | "task"): boolean {
  return canFill(level, useWide(), useSplit());
}

/** Where Esc goes from a route: up one level (an opened task → On hand → the conversation), as on
 *  the Mac. A whole-screen task goes up to the whole-screen On hand; from there, the two panes. */
export function upFrom(r: Route): Route | undefined {
  if (r.name === "task") return r.full ? { name: "onhand", full: true } : { name: "onhand" };
  if (r.name === "onhand") return { name: "conv" };
  return;
}

/** Esc goes up one level. Sheets and the live view take their own Esc; a field being typed in
 *  keeps it. */
export function escUp(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented || layerUp()) return;
  // D210: on a task at work, Esc (in its composer too) asks to pause it; a second Esc pauses.
  if (A.route.name === "task" && escPause(A.route.id)) return void e.preventDefault();
  const el = document.activeElement;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return;
  // D535: a drill-in inside On hand (a Keep's page) goes up to the overview first.
  if (A.route.name === "onhand" && A.upInPlace?.()) return void e.preventDefault();
  // D722: the subject lens leaves first; Esc never takes the conversation away under it.
  if (A.route.name === "conv" && A.lens) return void (e.preventDefault(), A.lensSet(undefined));
  const up = upFrom(A.route);
  if (up) A.go(up);
}

/** D573: something over the place that takes its own Esc: a sheet, the live view, the picture
 *  viewer, the file viewer, or an open menu (the clay menu, a message's long-press menu). One Esc
 *  closes it alone; the place under it never moves on the same key. */
export function layerUp(): boolean {
  if (A.sheet || A.live || A.viewer || A.fileView || A.fileLink || A.agentView) return true;
  // Reads menu.tsx's open menu (it builds none).
  return typeof document !== "undefined" && !!document.querySelector?.("[role=menu]");
}

/** D573: Back, the one step a phone's Back gesture (and a browser's Back inside the page) takes:
 *  the layer on top closes (by its own Esc), else the place goes up one level. False at the top,
 *  where Back leaves Ducter as every app does. */
export function backOne(): boolean {
  if (layerUp()) {
    const at = (typeof document !== "undefined" && (document.activeElement as HTMLElement | null)) || undefined;
    const ev = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    (at ?? globalThis).dispatchEvent(ev);
    return true;
  }
  if (A.route.name === "onhand" && A.upInPlace?.()) return true;
  const up = upFrom(A.route);
  if (!up) return false;
  A.go(up);
  return true;
}

/** D573: the tab says what waits for the person, as a mail tab says unread: 「(3) Ducter」. */
export function tabTitle(needs: number, name = "Ducter"): string {
  return needs > 0 ? `(${needs}) ${name}` : name;
}

/** D216, D244: room for On hand's rail beside a task at the whole screen: the rail
 *  (clamp(300px, 22vw, 340px)), then the task with at least ~800 of its own, so an 11" iPad held
 *  across (1180–1194) has it. Keep in step with `.with-rail` in static/app.css. */
export const ROOMY = "(min-width: 1120px)";
/** D754 (Batch A): from 1000 the web Settings is a place with the Mac's rail (settings-page,
 *  app.css), not a phone sheet over a dimmed app; below it keeps the sheet. */
export const SETTINGS_PAGE = "(min-width: 1000px)";
/** All three (rail, task, workbench) from here, as on the Mac; under it an open workbench takes the
 *  rail's place (Lody's two-slot rule), never a sheet. */
export const ROOMY_BENCH = "(min-width: 1560px)";
export function useRoomy(query: string): boolean {
  const q = () => (typeof matchMedia === "function" ? matchMedia(query) : undefined);
  const [on, setOn] = useState(() => !!q()?.matches);
  useEffect(() => {
    const m = q();
    if (!m) return;
    const f = () => setOn(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [query]);
  return on;
}

/** D216: ⌘O (Ctrl+O elsewhere) opens the switcher; D391: ⌘K too, the switcher grown into
 *  找什么都行 / Find anything (it supersedes ⌘K for the composer on the web). */
export function openKey(e: KeyboardEvent) {
  const k = e.key.toLowerCase();
  if ((k !== "o" && k !== "k") || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
  e.preventDefault();
  A.command("switch");
}
