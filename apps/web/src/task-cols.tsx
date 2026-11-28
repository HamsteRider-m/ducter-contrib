// D685 (D677 (2), research/249 §root cause 2): an opened task can stand beside up to two
// others. Each column is a whole opened task: D679's head (its title, PR chip and one verb), D680's
// transcript, its own composer with its own draft. The task rail stays at the left.
//
// The focused column carries the keyboard and the raised clay ledge (D296's knob); the others sit
// flat. ⌃Tab / ⌃⇧Tab move focus, ⌘L goes to the focused column's composer, and each column's ×
// closes the column alone (never its task). A column slides in from the right (D290's Across;
// instant under Reduce Motion), and a soft line from the palette separates them, never tabs.
import { useEffect, useState } from "preact/hooks";
import { A } from "./app.ts";
import { ChipButton } from "./controls.tsx";
import { attention, title } from "./store.ts";
import { Avatar, TaskView } from "./views.tsx";
import { TaskHeadActs } from "./task-head.tsx";
import { TaskMenu } from "./task-menu.tsx";
import { Rail } from "./board.tsx";
import { Workbench } from "./workbench.tsx";
import { shortTitle } from "./transcript.tsx";
import { cutAtWord } from "@ducter/protocol";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** The window's width, kept current: the columns' rules sit at 1040 and 1500, not on a media
 *  query the app already has, so the page re-renders as the window crosses them. */
export function useColumnWidth(): number {
  const read = () => (typeof innerWidth === "number" ? innerWidth : 1400);
  const [w, setW] = useState(read);
  useEffect(() => {
    const on = () => setW(read());
    addEventListener("resize", on);
    on();
    return () => removeEventListener("resize", on);
  }, []);
  return w;
}

const Close = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
  </svg>
);

/** One column: its head, the transcript, the composer, and (the focused one's) workbench sheet. */
function TaskCol({ id, focused, hidden, bench }: { id: string; focused: boolean; hidden: number; bench: boolean }) {
  const task = A.S.tasks.get(id);
  const a = task ? attention(task) : "idle";
  if (!task) return <div class="task-col" data-col={id} />;
  const name = cutAtWord(shortTitle(title(task)), 60) || t("task.unknown");
  return (
    <section class={`task-col${focused ? " focus" : ""}`} data-col={id} data-look={A.lookOf(task.card?.persona)} aria-label={name} onFocusIn={() => !focused && A.focusColumn(id)}>
      <header class="col-head">
        {/* D296's knob: the focused column's head sits raised on its clay ledge; the others lie flat. */}
        <div class="ch-line">
          <span class="ch-face">
            <Avatar size={22} state={a === "done" ? "done" : a === "needs_you" ? "needsyou" : a === "working" ? "working" : "idle"} still={a === "dropped" || a === "superseded"} who={A.nameOf(task.card?.persona)} wear={A.wearOf(task.card?.persona) ?? {}} />
          </span>
          <button class="ch-title" title={title(task)} aria-current={focused ? "true" : undefined} onClick={() => A.focusColumn(id)}>
            {name}
          </button>
          {focused && hidden > 0 && (
            <ChipButton label={hidden === 1 ? t("cols.more.one") : t("cols.more", hidden)} about={t("cols.more.about")} on={A.besideTabs} onClick={() => ((A.besideTabs = !A.besideTabs), A.changed())} />
          )}
          <TaskMenu task={task} state={name} column />
          <button class="ch-x" aria-label={t("cols.close")} title={t("cols.close")} onClick={() => A.closeColumn(id)}>
            <Close />
          </button>
        </div>
        <div class="ch-acts">
          <TaskHeadActs task={task} />
        </div>
      </header>
      {focused && A.besideTabs && hidden > 0 && <ColumnTabs />}
      <TaskView id={id} column />
      {focused && bench && <Workbench key={id} task={task} sheet over />}
    </section>
  );
}

/** 「旁边还有 n 个」 opens the folded columns as a row of tabs at this width; picking one brings
 *  it into the row and gives it the keyboard. */
function ColumnTabs() {
  return (
    <div class="col-tabs" role="tablist" aria-label={t("cols.tabs")}>
      {A.beside.map((id) => {
        const x = A.S.tasks.get(id);
        if (!x) return null;
        const on = A.route.name === "task" && A.route.id === id;
        return (
          <button key={id} class={`col-tab${on ? " on" : ""}`} role="tab" aria-selected={on} title={title(x)} onClick={() => A.focusColumn(id)}>
            {cutAtWord(shortTitle(title(x)), 28) || t("task.unknown")}
          </button>
        );
      })}
    </div>
  );
}

/** The opened tasks side by side, On hand's rail at the left where the window has room. */
export function TaskColumns({ ids, hidden, focused, rail, bench }: { ids: string[]; hidden: number; focused: string; rail: boolean; bench: boolean }) {
  const row = (
    <div class="task-cols-row" data-cols={ids.length}>
      {ids.map((id, i) => (
        <TaskCol key={id} id={id} focused={id === focused} hidden={id === focused ? hidden : 0} bench={bench && id === focused && i >= 0} />
      ))}
    </div>
  );
  if (!rail) return <div class="task-cols full">{row}</div>;
  return (
    <div class="with-rail task-cols full">
      <Rail />
      <div class="beside-rail cols-pane">{row}</div>
    </div>
  );
}