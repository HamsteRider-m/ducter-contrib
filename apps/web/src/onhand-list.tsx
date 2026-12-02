// D662 (private research, 2026-11-27 §3.5), D702: 列表 / List, the dense table of the same board. One row per
// task, 40 tall, its one state glyph, its title (up to two lines), project, computer and agent only
// while they differ, age, last step (up to two lines), and one PR fact. The list is a way of
// looking, never a second board: one filter with its count, its head when anything is on, the sort
// and the mode are one saved view, and the same tasks, state and actions stand behind it.
//
// Under eight tasks none of this is offered: the consumer keeps today's calm board.
import { useEffect, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import type { BoardMode, BoardView, TaskFilter, TaskSort } from "@ducter/protocol";
import { BUILTIN_VIEWS, VIEW_NAME_MAX, VIEWS_MAX } from "@ducter/protocol/src/views.ts";
import { prOf, prSaid } from "@ducter/protocol/src/pr-state.ts";
import { sayable } from "@ducter/protocol/src/say.ts";
import { A } from "./app.ts";
import { Btn, Field, SelectionBar, TableRow } from "./controls.tsx";
import { Menu, MenuHead, MenuItem, MenuSep } from "./menu.tsx";
import { ago, harnessName } from "./format.ts";
import { attention, harnessOf, placeOf, reportOf, title, type Task } from "./store.ts";
import { computerName, computers } from "./where.ts";
import { firstSentence } from "./onhand-brief.tsx";
import { shortTitle } from "./transcript.tsx";
import { holderFacts, L, sourceGroups } from "./onhand.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** The list is offered from this many tasks on, and the keys hint comes with it. */
export const LIST_FROM = 8;
const MODE_KEY = "ducter.onhand.mode";
const LONG_MS = 6 * 3600_000;

/** 概览 / Overview unless this device chose 列表 / List. Never the default by itself. */
export function readMode(): BoardMode {
  try {
    return localStorage.getItem(MODE_KEY) === "list" ? "list" : "overview";
  } catch {
    return "overview";
  }
}

export function writeMode(m: BoardMode) {
  try {
    if (m === "list") localStorage.setItem(MODE_KEY, "list");
    else localStorage.removeItem(MODE_KEY);
  } catch {
    /* a private window keeps it for this page only */
  }
}

/** Every task one row each: a card under another holder's PR is not a second row. */
export function listTasks(tasks: Iterable<Task>): Task[] {
  return [...tasks].filter((x) => !!x.card && !x.card.heldUnder && attention(x) !== "superseded" && attention(x) !== "dropped");
}

/** The one truth state, as D661 derives it; a failure is the done tier's (the references' order). */
export function truthState(task: Task): "needs_you" | "stopped" | "working" | "waiting" | "done" {
  const s = task.card?.truth?.state;
  if (s === "needs_you" || s === "stopped" || s === "working" || s === "waiting") return s;
  if (s === "done" || s === "failed") return "done";
  const a = attention(task);
  if (a === "needs_you") return "needs_you";
  if (a === "working" || a === "queued") return "working";
  if (a === "blocked") return "waiting";
  return "done";
}

/** D661/D702: the one needs-you predicate. A stopped wait is its own state, never a need:
 *  the board's line and the filtered line count the same thing. */
export const needsYou = (task: Task): boolean => truthState(task) === "needs_you";

/** A task's state's own time: when it came into the state it is in. */
export function stateSince(task: Task): string {
  return task.card?.truth?.since ?? task.card?.updatedAt ?? task.card?.openedAt ?? "";
}

const ageMs = (task: Task, now = Date.now()) => {
  const at = Date.parse(stateSince(task));
  return Number.isFinite(at) ? Math.max(0, now - at) : 0;
};

/** 跑了很久的 / Running long: working, or in rounds, for more than six hours. */
export function runningLong(task: Task, now = Date.now()): boolean {
  const s = truthState(task);
  if (!(s === "working" || !!task.card?.rounds)) return false;
  return ageMs(task, now) >= LONG_MS;
}

/** An open PR (or one ready to merge) is waiting: the PR cell has something to say. */
export function prWaiting(task: Task): boolean {
  const pr = prOf(task.card?.prs);
  if (pr) {
    const said = prSaid(pr);
    return pr.state === "open" && said.phase !== "merged" && said.phase !== "closed" && said.phase !== "let_go" && said.phase !== "duplicate";
  }
  return !!prNo(task);
}

/** 来自 / From: the to-do source a task came from (its id; D341), the same key the board's 来自
 *  chips use. */
export function sourceOf(task: Task): string {
  const s = task.card?.source as { kind?: string; source?: string } | undefined;
  return s?.source ?? s?.kind ?? "";
}

/** A source's name as the 来自 chips say it (GitHub, the vault's name). */
export function sourceName(id: string): string {
  return sourceGroups().find((g) => g.key === `src:${id}`)?.name ?? id;
}

export function taskMatches(task: Task, f: TaskFilter, now = Date.now()): boolean {
  if (f.state && truthState(task) !== f.state) return false;
  if (f.project && task.card?.projectKey !== f.project) return false;
  const p = placeOf(task);
  if (f.computer && (p.kind === "none" ? "" : (p as { device?: string }).device ?? "local") !== f.computer) return false;
  if (f.agent && (task.card?.harness ?? "") !== f.agent) return false;
  if (f.source && sourceOf(task) !== f.source) return false;
  if (f.long && !runningLong(task, now)) return false;
  if (f.pr && !prWaiting(task)) return false;
  return true;
}

const RANK: Record<string, number> = { needs_you: 0, stopped: 1, working: 2, waiting: 3, done: 4 };

/** The rows the list draws: the filter, Find's words, then the order chosen. */
export function listRows(tasks: Task[], f: TaskFilter, sort: TaskSort, q = "", now = Date.now()): Task[] {
  const low = q.trim().toLowerCase();
  const rows = tasks.filter((x) => taskMatches(x, f, now) && (!low || `${title(x)} ${x.card?.projectName ?? ""} ${harnessName(harnessOf(x))}`.toLowerCase().includes(low)));
  return [...rows].sort((a, b) => {
    if (sort === "urgency") {
      const d = (RANK[truthState(a)] ?? 9) - (RANK[truthState(b)] ?? 9);
      if (d) return d;
      return Date.parse(stateSince(a)) - Date.parse(stateSince(b));
    }
    if (sort === "age") return Date.parse(stateSince(a)) - Date.parse(stateSince(b));
    const at = (x: Task) => Date.parse(x.card?.updatedAt ?? x.card?.openedAt ?? "") || 0;
    return at(b) - at(a);
  });
}

/** A built-in's own name, and a person's saved name. */
export function viewName(v: BoardView): string {
  const k = v.builtin ? `onhand.view.${v.builtin}` : "";
  return (k && A.L.t(k)) || v.name;
}

/** The three built-ins are offered only while they have rows; a person's view always is. */
export function savedViews(tasks: Task[], now = Date.now()): BoardView[] {
  const built = BUILTIN_VIEWS.filter((v) => tasks.some((x) => taskMatches(x, v.filter, now)));
  return [...built, ...A.S.views];
}

export function applyView(v: BoardView) {
  A.applyView?.(v);
}

// ---------- the list's columns ----------

/** The PR number from the facts Ducter holds: a card's PRs, else a merge/PR link it made. */
export function prNo(task: Task): string {
  const p = prOf(task.card?.prs);
  if (p) return p.pr.split("#")[1] ?? "";
  const ref = (task.card?.integrated?.ref ?? task.acted?.ref ?? "") as string;
  return /\/pull\/(\d+)/.exec(ref)?.[1] ?? "";
}

/** The last step in the person's words: the report's gist; before it exists, the task's own words
 *  muted behind 它说 / It said, never Ducter speaking. */
export function lastStep(task: Task): { text: string; said: boolean } {
  const g = task.card?.gist?.text?.trim();
  if (g) return { text: g, said: false };
  const r = reportOf(task);
  const raw = r ? (sayable(r.summary, A.readerLang(task)) ?? "") : "";
  const line = firstSentence(raw);
  return line ? { text: t("onhand.said", line), said: true } : { text: "", said: false };
}

export function ageText(task: Task, now = Date.now()): string {
  return ago(A.L, stateSince(task), now);
}

/** The table's grid at a width: fixed columns and two that share what is left. The list mode takes
 *  the board's whole width (no peek), so 1180 and 1400 both hold every column. */
export function listGrid(width: number): { template: string; compact: boolean } {
  if (width < 700) return { template: "1fr", compact: true };
  return { template: "20px minmax(160px, 2.2fr) 104px 84px 92px 68px minmax(120px, 1.4fr) 112px", compact: false };
}

// ---------- the view, the filters and the keys' foot ----------

/** How many filters are on: the list's own in 列表, and 来自 / From in both ways of looking. */
export function filterCount(f: TaskFilter, source: string, listMode: boolean): number {
  let n = 0;
  if (listMode) for (const k of ["state", "project", "computer", "agent"] as const) if (f[k]) n++;
  if (listMode && f.long) n++;
  if (listMode && f.pr) n++;
  if (source) n++;
  return n;
}

/** The active filters in the person's words, each its own element. */
export function filterFacts(all: Task[], f: TaskFilter, source: string, listMode: boolean): string[] {
  const out: string[] = [];
  if (listMode) {
    if (f.state) out.push(t(`onhand.state.${f.state}`));
    if (f.project) {
      const hit = all.find((x) => x.card?.projectKey === f.project);
      out.push(hit ? projectWords(hit) : f.project);
    }
    if (f.computer) out.push(computerName(f.computer));
    if (f.agent) out.push(harnessName(f.agent));
    if (f.long) out.push(t("onhand.view.running_long"));
    if (f.pr) out.push(t("onhand.view.prs_waiting"));
  }
  if (source) out.push(sourceName(source.replace(/^src:/, "")));
  return out;
}

/** The one Filter control (D702): its words carry how many filters are on, and its menu
 *  holds every dimension the way of looking has. 来自 / From is one dimension, never a row of
 *  chips of its own. */
export function FilterControl(p: { tasks: Task[]; filter: TaskFilter; source: string; listMode: boolean; onFilter: (f: TaskFilter) => void; onSource: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"" | "state" | "project" | "computer" | "agent" | "source">("");
  const n = filterCount(p.filter, p.source, p.listMode);
  const label = n ? t("onhand.filter.n", n) : t("onhand.filter");
  const projects = [...new Map<string, string>(p.tasks.flatMap((x) => (x.card?.projectKey ? [[x.card.projectKey, projectWords(x)] as [string, string]] : []))).entries()];
  const computers = [...new Set(p.tasks.map((x) => {
    const q = placeOf(x);
    return q.kind === "none" ? "" : (q as { device?: string }).device ?? "local";
  }).filter(Boolean))];
  const agents = [...new Set(p.tasks.map((x) => x.card?.harness ?? "").filter(Boolean))];
  const sources = [...new Set(p.tasks.map(sourceOf).filter(Boolean))];
  const raw = p.source.replace(/^src:/, "");
  const close = () => (setOpen(false), setStep(""));
  const set = (k: keyof TaskFilter, v: string) => {
    const nf: TaskFilter = { ...p.filter };
    if (!v) delete nf[k];
    else (nf as Record<string, unknown>)[k] = v;
    p.onFilter(nf);
    close();
  };
  const any = t("onhand.filter.any");
  const rows = [
    { k: "state" as const, label: t("onhand.filter.state"), value: p.filter.state ? t(`onhand.state.${p.filter.state}`) : any, opts: ["needs_you", "stopped", "working", "waiting", "done"].map((v) => ({ v, label: t(`onhand.state.${v}`) })), on: (v: string) => set("state", v) },
    ...(projects.length > 1 || p.filter.project
      ? [{ k: "project" as const, label: t("onhand.filter.project"), value: p.filter.project ? projects.find(([v]) => v === p.filter.project)?.[1] ?? p.filter.project : any, opts: projects.map(([v, label]) => ({ v, label })), on: (v: string) => set("project", v) }]
      : []),
    ...(computers.length > 1 || p.filter.computer
      ? [{ k: "computer" as const, label: t("onhand.filter.computer"), value: p.filter.computer ? computerName(p.filter.computer) : any, opts: computers.map((v) => ({ v, label: computerName(v) })), on: (v: string) => set("computer", v) }]
      : []),
    ...(agents.length > 1 || p.filter.agent
      ? [{ k: "agent" as const, label: t("onhand.filter.agent"), value: p.filter.agent ? harnessName(p.filter.agent) : any, opts: agents.map((v) => ({ v, label: harnessName(v) })), on: (v: string) => set("agent", v) }]
      : []),
    ...(sources.length > 0 || raw
      ? [{ k: "source" as const, label: t("onhand.filter.source"), value: raw ? sourceName(raw) : any, opts: sources.map((v) => ({ v, label: sourceName(v) })), on: (v: string) => (p.onSource(v ? `src:${v}` : ""), close()) }]
      : []),
  ].filter((x) => p.listMode || x.k === "source");
  const here = rows.find((x) => x.k === step);
  return (
    <span class="fchip-wrap">
      <Btn kind={n ? "secondary" : "text"} size="sm" class="filter-open" label={label} about={n ? t("onhand.filter.about.n", n) : t("onhand.filter.about")} menu expanded={open} onClick={() => (setOpen(!open), setStep(""))} />
      {open && (
        <Menu class="pmenu filter-menu" label={t("onhand.filter")} onClose={close}>
          {!here ? (
            <>
              {rows.map((r) => (
                <MenuItem key={r.k} expanded={false} onClick={() => setStep(r.k)}>
                  <span class="frow">
                    <span>{r.label}</span>
                    <span class={`fcur${r.value === any ? " any" : ""}`}>{r.value}</span>
                  </span>
                </MenuItem>
              ))}
              {n > 0 && (
                <>
                  <MenuSep />
                  <MenuItem
                    onClick={() => {
                      p.onFilter({});
                      p.onSource("");
                      close();
                    }}
                  >
                    {t("onhand.filter.clear")}
                  </MenuItem>
                </>
              )}
            </>
          ) : (
            <>
              <MenuHead>{here.label}</MenuHead>
              <MenuItem checked={here.value === any} onClick={() => here.on("")}>
                {any}
              </MenuItem>
              {here.opts.map((o) => (
                <MenuItem key={o.v} checked={here.value === o.label} onClick={() => here.on(o.v)}>
                  {o.label}
                </MenuItem>
              ))}
            </>
          )}
        </Menu>
      )}
    </span>
  );
}

/** The sort, quiet at the toolbar's right end: the current order in two words. */
export function SortControl(p: { sort: TaskSort; onSort: (s: TaskSort) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span class="fchip-wrap">
      <Btn kind="text" size="sm" class="sort-open" label={t(`onhand.sort.short.${p.sort}`)} about={t(`onhand.sort.${p.sort}`)} menu expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <Menu class="pmenu filter-menu" label={t("onhand.sort")} onClose={() => setOpen(false)}>
          {(["urgency", "changed", "age"] as TaskSort[]).map((x) => (
            <MenuItem key={x} checked={p.sort === x} onClick={() => (p.onSort(x), setOpen(false))}>
              {t(`onhand.sort.${x}`)}
            </MenuItem>
          ))}
        </Menu>
      )}
    </span>
  );
}

/** The saved views, a quiet control beside the filter: apply one, or remove the person's own. */
export function ViewsControl(p: { tasks: Task[] }) {
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const views = savedViews(p.tasks);
  const mine = A.S.views;
  if (!views.length) return null;
  const remove = (v: BoardView) => {
    A.viewSave(v, true);
    setOpen(false);
    setRemoving(false);
    A.toast(t("onhand.view.removed", viewName(v)), { label: t("undo.action"), run: () => A.viewSave(v) }, 10_000);
  };
  return (
    <span class="fchip-wrap">
      <Btn kind="text" size="sm" class="filter-chip views-chip" label={t("onhand.views")} menu expanded={open} onClick={() => (setRemoving(false), setOpen(!open))} />
      {open && (
        <Menu class="pmenu filter-menu views-menu" label={t("onhand.views")} onClose={() => (setOpen(false), setRemoving(false))}>
          {removing ? (
            <>
              <MenuHead>{t("onhand.view.remove.head")}</MenuHead>
              {mine.map((v) => (
                <MenuItem key={v.id} danger onClick={() => remove(v)}>
                  {viewName(v)}
                </MenuItem>
              ))}
            </>
          ) : (
            <>
              {views.map((v) => (
                <MenuItem key={v.id} onClick={() => (applyView(v), setOpen(false))}>
                  {viewName(v)}
                </MenuItem>
              ))}
              {mine.length > 0 && (
                <>
                  <MenuSep />
                  <MenuItem class="view-remove" onClick={() => setRemoving(true)}>
                    {t("onhand.view.remove")}
                  </MenuItem>
                </>
              )}
            </>
          )}
        </Menu>
      )}
    </span>
  );
}

/** The filter that is on, unmistakable at the list's head (D702): every active fact, how
 *  many of how many it shows, then Clear and Save as view. Only while a filter is on. */
export function FilterLine(p: { all: Task[]; shown: number; filter: TaskFilter; source: string; listMode: boolean; onFilter: (f: TaskFilter) => void; onSource: (s: string) => void; onSave: (name: string) => void }) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const facts = filterFacts(p.all, p.filter, p.source, p.listMode);
  if (!facts.length) return null;
  const save = () => {
    if (!name.trim()) return;
    p.onSave(name.trim());
    setName("");
    setSaving(false);
  };
  const startSave = () => {
    if (A.S.views.length >= VIEWS_MAX) {
      A.toast(t("onhand.view.full", VIEWS_MAX));
      return;
    }
    setSaving(true);
  };
  return (
    <div class="filter-line" role="status" aria-label={t("onhand.filter")}>
      <b class="fl-lab">{t("onhand.filter")}</b>
      {facts.map((f) => (
        <span key={f} class="fl-fact">
          {f}
        </span>
      ))}
      <b class="fl-count">{t("onhand.filter.count", p.shown, p.all.length)}</b>
      <span class="grow" />
      <Btn kind="text" size="sm" class="filter-clear" label={t("onhand.filter.clear")} onClick={() => (p.onFilter({}), p.onSource(""), setSaving(false))} />
      {p.listMode && !saving && <Btn kind="text" size="sm" class="view-save" label={t("onhand.view.save")} onClick={startSave} />}
      {p.listMode && saving && (
        <span class="view-save-inline">
          <Field value={name} label={t("onhand.view.name")} placeholder={t("onhand.view.name.ph")} maxLength={VIEW_NAME_MAX} autoFocus onInput={setName} onKeyDown={(e) => {
            if (e.key === "Escape") setSaving(false);
            if (e.key === "Enter" && name.trim()) save();
          }} />
          <Btn kind="secondary" size="sm" label={t("onhand.view.save.go")} disabled={!name.trim()} onClick={save} />
          <Btn kind="text" size="sm" label={t("onhand.bulk.cancel")} onClick={() => setSaving(false)} />
        </span>
      )}
    </div>
  );
}

// ---------- many at once ----------

export type BulkAsk = { op: import("@ducter/protocol").BulkOp; device?: string; harness?: string };

/** What the selection can do together, each counted from the rows it names. */
export function bulkCounts(rows: Task[]): { end: number; pause: number; cont: number; move: number; reassign: number; drop: number; working: number; skippedEnd: number; skippedPause: number; skippedCont: number; skippedDrop: number; skippedFin: number } {
  const atWork = (x: Task) => truthState(x) === "working";
  const fin = (x: Task) => truthState(x) === "done";
  return {
    end: rows.length,
    pause: rows.filter(atWork).length,
    cont: rows.filter((x) => !atWork(x)).length,
    move: rows.filter((x) => !fin(x)).length,
    reassign: rows.filter((x) => !fin(x)).length,
    drop: rows.filter((x) => !fin(x)).length,
    working: rows.filter(atWork).length,
    skippedEnd: rows.filter(atWork).length,
    skippedPause: rows.filter((x) => !atWork(x)).length,
    skippedCont: rows.filter(atWork).length,
    skippedDrop: rows.filter(fin).length,
    skippedFin: rows.filter(fin).length,
  };
}

/** The one confirmation's words, naming the count and what is skipped. */
export function bulkAskWords(ask: BulkAsk, rows: Task[], target?: string): string {
  const n = rows.length;
  const c = bulkCounts(rows);
  switch (ask.op) {
    case "end":
      return c.skippedEnd ? t("onhand.bulk.ask.end", n, c.skippedEnd) : t("onhand.bulk.ask.end.all", n);
    case "pause":
      return c.skippedPause ? t("onhand.bulk.ask.pause", n, c.skippedPause) : t("onhand.bulk.ask.pause.all", n);
    case "continue":
      return c.skippedCont ? t("onhand.bulk.ask.continue", n, c.skippedCont) : t("onhand.bulk.ask.continue.all", n);
    case "drop":
      return c.skippedDrop ? t("onhand.bulk.ask.drop", n, c.skippedDrop) : t("onhand.bulk.ask.drop.all", n);
    // D676 (research/247 §5.3): the finished are named, never moved or reassigned silently.
    case "move":
      return c.skippedFin ? t("onhand.bulk.ask.move.skip", n - c.skippedFin, target ?? "", c.skippedFin) : t("onhand.bulk.ask.move", n, target ?? "");
    case "reassign":
      return c.skippedFin ? t("onhand.bulk.ask.reassign.skip", n - c.skippedFin, target ?? "", c.skippedFin) : t("onhand.bulk.ask.reassign", n, target ?? "");
  }
}

/** What a key asked the bar to do: a menu to pick from (m, a) or its one ask (e, p, ⌘⌫). */
export type BarPick = "" | import("@ducter/protocol").BulkOp;

function BulkBar(p: { rows: Task[]; pick?: BarPick; onPicked?: () => void; onBulk: (ask: BulkAsk) => void; onClear: () => void; phone?: boolean }) {
  const [ask, setAsk] = useState<BulkAsk | null>(null);
  const [menu, setMenu] = useState<"" | "move" | "reassign">("");
  // A key's gesture lands here: m and a open their menu, e, p and ⌘⌫ raise the one ask. A key never
  // acts without it (§3.5: one confirmation that names the count and what is skipped).
  useEffect(() => {
    const k = p.pick ?? "";
    if (!k) return;
    if (k === "move" || k === "reassign") setMenu(k);
    else setAsk({ op: k });
    p.onPicked?.();
  }, [p.pick]);
  const c = bulkCounts(p.rows);
  // On a phone each action is a clay button a thumb can find; on a desk they are the bar's text.
  const actKind = p.phone ? "secondary" : "text";
  const machines = computers();
  const agents = [...new Set(p.rows.map((x) => x.card?.harness ?? "").filter(Boolean))];
  const target = ask ? (ask.op === "move" ? computerName(ask.device) : ask.op === "reassign" ? harnessName(ask.harness ?? "") : "") : "";
  // D676 (research/247 §5.4): on a phone the bar stands at the screen's foot from Select on,
  // thumb-sized; with nothing picked yet it says how to pick, and 完成 / Done ends picking. Only the
  // actions that fit the picked are drawn there (a disabled row of six does not fit 320).
  if (p.phone && !p.rows.length)
    return (
      <SelectionBar phone label={t("onhand.sel.hint")} onClear={p.onClear} clearLabel={t("onhand.sel.done")}>
        {null}
      </SelectionBar>
    );
  return (
    <SelectionBar phone={p.phone} label={t("onhand.sel.n", p.rows.length)} onClear={p.onClear} clearLabel={p.phone ? t("onhand.sel.done") : t("onhand.sel.clear")}>
      {ask ? (
        <>
          <span class="bulk-ask">{bulkAskWords(ask, p.rows, target)}</span>
          <Btn kind="secondary" size="sm" label={t("onhand.bulk.go")} onClick={() => (p.onBulk(ask), setAsk(null))} />
          <Btn kind="text" size="sm" label={t("onhand.bulk.cancel")} onClick={() => setAsk(null)} />
        </>
      ) : (
        <>
          {(!p.phone || c.end > 0) && <Btn kind={actKind} size="sm" label={t("onhand.bulk.end")} disabled={!c.end} onClick={() => setAsk({ op: "end" })} />}
          {(!p.phone || c.pause > 0) && <Btn kind={actKind} size="sm" label={t("onhand.bulk.pause")} disabled={!c.pause} onClick={() => setAsk({ op: "pause" })} />}
          {(!p.phone || c.cont > 0) && <Btn kind={actKind} size="sm" label={t("onhand.bulk.continue")} disabled={!c.cont} onClick={() => setAsk({ op: "continue" })} />}
          {(!p.phone || c.move > 0) && <span class="fchip-wrap">
            <Btn kind={actKind} size="sm" label={t("onhand.bulk.move")} expanded={menu === "move"} disabled={!c.move} onClick={() => setMenu(menu === "move" ? "" : "move")} />
            {menu === "move" && (
              <Menu class="pmenu bulk-menu" label={t("onhand.bulk.move")} onClose={() => (setMenu(""), p.onPicked?.())}>
                {machines.map((d) => (
                  <MenuItem key={d.id} onClick={() => (setMenu(""), p.onPicked?.(), setAsk({ op: "move", device: d.home ? "local" : d.id }))}>
                    {d.name}
                  </MenuItem>
                ))}
              </Menu>
            )}
          </span>}
          {(!p.phone || c.reassign > 0) && <span class="fchip-wrap">
            <Btn kind={actKind} size="sm" label={t("onhand.bulk.reassign")} expanded={menu === "reassign"} disabled={!c.reassign} onClick={() => setMenu(menu === "reassign" ? "" : "reassign")} />
            {menu === "reassign" && (
              <Menu class="pmenu bulk-menu" label={t("onhand.bulk.reassign")} onClose={() => (setMenu(""), p.onPicked?.())}>
                {agents.map((h) => (
                  <MenuItem key={h} onClick={() => (setMenu(""), p.onPicked?.(), setAsk({ op: "reassign", harness: h }))}>
                    {harnessName(h)}
                  </MenuItem>
                ))}
              </Menu>
            )}
          </span>}
          {(!p.phone || c.drop > 0) && <Btn kind={actKind} size="sm" label={t("onhand.bulk.drop")} disabled={!c.drop} onClick={() => setAsk({ op: "drop" })} />}
        </>
      )}
    </SelectionBar>
  );
}

// ---------- the table ----------

function RowMark({ s }: { s: ReturnType<typeof truthState> }) {
  const path = s === "done" ? "M5 10.5l3.2 3.2L15 7" : s === "needs_you" ? "M10 5.5v5.5M10 14.2v.3" : s === "stopped" ? "M7 7l6 6M13 7l-6 6" : "";
  return (
    <span class={`lmark k-${s}`} aria-hidden="true">
      <svg viewBox="0 0 20 20" width="18" height="18">
        {s === "working" ? <circle cx="10" cy="10" r="4.4" fill="currentColor" /> : s === "waiting" ? <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8" /> : <circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.6" />}
        {path && <path d={path} fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />}
      </svg>
    </span>
  );
}

/** A picked row's drawn tick on a phone (the row's tint alone is too faint under a thumb). */
function PickMark({ on }: { on: boolean }) {
  return (
    <span class={`pick-mark${on ? " on" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 20 20" width="20" height="20">
        <circle cx="10" cy="10" r="8.6" fill={on ? "currentColor" : "none"} stroke="currentColor" stroke-width="1.6" />
        {on && <path d="M6 10.4l2.7 2.7L14.2 7.4" fill="none" stroke="var(--surface)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />}
      </svg>
    </span>
  );
}

function projectWords(task: Task): string {
  const k = task.card?.projectKey;
  if (k) return task.card?.projectName || k;
  return task.card?.projectGroup === "computer" ? t("onhand.computers") : t("onhand.other");
}

/** A pull request's drawn mark (D484): two branches meeting, never a font glyph. */
const PrMark = () => (
  <svg class="c-pr-mk" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="4" cy="3.5" r="1.6" />
    <circle cx="4" cy="12.5" r="1.6" />
    <circle cx="12" cy="12.5" r="1.6" />
    <path d="M4 5.1v5.8M12 10.9V6.5c0-1.1-.9-2-2-2H7.5" />
  </svg>
);

/** One PR fact: its number and where it stands in a word or two, in the phase's ink. */
export function prCell(task: Task): { pr: string; word: string; tone: "done" | "bad" | "" } {
  const n = prNo(task);
  const p = prOf(task.card?.prs);
  const said = p ? prSaid(p) : undefined;
  const word = said ? (said.phase === "checks" && said.checks?.total ? t("head.pr.checks.n", said.checks.passed, said.checks.total) : t(`head.pr.${said.phase}`)) : "";
  const tone = said ? (said.phase === "merged" || said.phase === "ready" ? "done" : ["failing", "changes", "conflict"].includes(said.phase) ? "bad" : "") : "";
  return { pr: n ? `#${n}` : "", word, tone };
}

function PrCell({ task }: { task: Task }) {
  const c = prCell(task);
  if (!c.pr) return <span class="c-pr" />;
  return (
    <span class="c-pr" title={`${c.pr} ${c.word}`}>
      <PrMark />
      <b>{c.pr}</b>
      <span class={`c-pr-w ${c.tone}`}>{c.word}</span>
    </span>
  );
}

/** The columns that earn their place (D702): project, computer and agent only while the
 *  rows differ; PR and CI one fact; the title and last step share the rest. The header only from
 *  four rows on. */
export function listColumns(rows: Task[], width: number): { template: string; compact: boolean; project: boolean; computer: boolean; agent: boolean; pr: boolean; header: boolean } {
  if (width < 700) return { template: "1fr", compact: true, project: false, computer: false, agent: false, pr: false, header: false };
  const project = new Set(rows.map((x) => x.card?.projectKey ?? "")).size > 1;
  const computer = new Set(rows.map((x) => {
    const q = placeOf(x);
    return q.kind === "none" ? "" : (q as { device?: string }).device ?? "local";
  })).size > 1;
  const agent = new Set(rows.map((x) => x.card?.harness ?? "")).size > 1;
  const pr = rows.some((x) => !!prCell(x).pr);
  const parts = ["20px", "minmax(160px, 2.2fr)"];
  if (project) parts.push("104px");
  if (computer) parts.push("84px");
  if (agent) parts.push("92px");
  parts.push("68px", "minmax(120px, 1.4fr)");
  if (pr) parts.push("112px");
  return { template: parts.join(" "), compact: false, project, computer, agent, pr, header: rows.length >= 4 };
}

function ListRow(p: {
  task: Task;
  at: boolean;
  sel: boolean;
  shape: ReturnType<typeof listColumns>;
  onOpen: () => void;
  onPick: (e: MouseEvent) => boolean;
  onFocus: () => void;
  onAction: (op: "open" | "pick" | "end" | "pause" | "move" | "reassign" | "drop") => void;
}) {
  const task = p.task;
  const s = truthState(task);
  const step = lastStep(task);
  const pl = placeOf(task);
  const dev = pl.kind === "none" ? "" : ((pl as { device?: string }).device ?? "local");
  const holders = holderFacts(task).filter(Boolean);
  const label = [t(`onhand.state.${s}`), title(task), ...holders].join(" ");
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const act = (op: "open" | "pick" | "end" | "pause" | "move" | "reassign" | "drop") => {
    setMenu(null);
    p.onAction(op);
  };
  return (
    <>
      <TableRow
        at={p.at}
        selected={p.sel}
        label={label}
        row={task.id}
        class={`lrow s-${s}`}
        onOpen={p.onOpen}
        onPick={p.onPick}
        onMenu={(x, y) => (p.onFocus(), setMenu({ x, y }))}
      >
        <span class="c-state" title={t(`onhand.state.${s}`)}>
          <RowMark s={s} />
        </span>
        <span class="c-title" title={[title(task), ...holders].join("\n")}>
          <span class="c-title-t">{shortTitle(title(task)) || t("task.unknown")}</span>
          {holders.map((h) => (
            <span key={h} class="c-holder">
              {h}
            </span>
          ))}
        </span>
        {p.shape.project && (
          <span class="c-project" title={projectWords(task)}>
            {projectWords(task)}
          </span>
        )}
        {p.shape.computer && <span class="c-computer">{dev ? computerName(dev) : ""}</span>}
        {p.shape.agent && <span class="c-agent">{harnessName(harnessOf(task))}</span>}
        <span class="c-age">{ageText(task)}</span>
        <span class={`c-step${step.said ? " said" : ""}`} title={step.text}>
          {step.text}
        </span>
        {p.shape.pr && <PrCell task={task} />}
      </TableRow>
      {menu &&
        createPortal(
          <Menu class="pmenu row-menu" label={t("onhand.row.menu")} onClose={() => setMenu(null)} style={{ position: "fixed", top: `${menu.y}px`, left: `${menu.x}px` }}>
            <MenuItem keys="⏎" onClick={() => act("open")}>
              {t("onhand.keys.open")}
            </MenuItem>
            <MenuItem keys="x" onClick={() => act("pick")}>
              {t("onhand.keys.pick")}
            </MenuItem>
            <MenuSep />
            <MenuItem keys="e" onClick={() => act("end")}>
              {t("onhand.keys.end")}
            </MenuItem>
            <MenuItem keys="p" onClick={() => act("pause")}>
              {t("onhand.keys.pause")}
            </MenuItem>
            <MenuItem keys="m" onClick={() => act("move")}>
              {t("onhand.keys.move")}
            </MenuItem>
            <MenuItem keys="a" onClick={() => act("reassign")}>
              {t("onhand.keys.agent")}
            </MenuItem>
            <MenuItem keys={t("onhand.keys.drop.cap")} onClick={() => act("drop")}>
              {t("onhand.keys.drop")}
            </MenuItem>
          </Menu>,
          document.body,
        )}
    </>
  );
}

export function ListBoard(p: {
  room: "full" | "phone" | "side";
  tasks: Task[];
  rows: Task[];
  filter: TaskFilter;
  sort: TaskSort;
  mode: BoardMode;
  focus: string;
  sel: Set<string>;
  onFilter: (f: TaskFilter) => void;
  onSort: (s: TaskSort) => void;
  onFocus: (id: string) => void;
  onPick: (id: string, e: MouseEvent) => boolean;
  onOpen: (id: string) => void;
  onClear: () => void;
  onBulk: (ask: BulkAsk) => void;
  onAction: (id: string, op: "open" | "pick" | "end" | "pause" | "move" | "reassign" | "drop") => void;
  pick?: BarPick;
  onPicked?: () => void;
  picking?: boolean;
  onPicking?: (on: boolean, id?: string) => void;
}) {
  const [compact, setCompact] = useState(p.room === "phone");
  useEffect(() => setCompact(p.room === "phone" || (typeof innerWidth === "number" && innerWidth < 700)), [p.room]);
  useEffect(() => {
    const on = () => setCompact(p.room === "phone" || (typeof innerWidth === "number" && innerWidth < 700));
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, [p.room]);
  if (p.room === "phone" || compact) {
    // D676 (research/247 §5.4): a phone picks with Select or a finger held on a row (no ⌘, no
    // hover); each row then shows its pick as a drawn tick, and the bar stands at the screen's foot.
    const touch = p.room === "phone" || p.room === "side";
    return (
      <div class={`onhand-list-table compact${p.picking ? " picking" : ""}`}>
        <div class="otable compact" role="table" aria-label={t("onhand.list")}>
          {p.rows.map((task) => {
            const holders = holderFacts(task).filter(Boolean);
            return (
              <TableRow key={task.id} row={task.id} at={p.focus === task.id} selected={p.sel.has(task.id)} label={[title(task), ...holders].join(" ")} class={`lrow compact s-${truthState(task)}`} onOpen={() => p.onOpen(task.id)} onPick={(e) => p.onPick(task.id, e)} onHold={touch && !p.picking ? () => p.onPicking?.(true, task.id) : undefined}>
                {p.picking && <PickMark on={p.sel.has(task.id)} />}
                <span class="c-title" title={title(task)}>{shortTitle(title(task)) || t("task.unknown")}</span>
                <span class="c-meta">
                  <RowMark s={truthState(task)} />
                  <span>{projectWords(task)}</span>
                  <span>{ageText(task)}</span>
                  {holders.map((h) => (
                    <span key={h} class="c-holder">
                      {h}
                    </span>
                  ))}
                  <span class="c-step">{lastStep(task).text}</span>
                </span>
              </TableRow>
            );
          })}
        </div>
        {(p.sel.size > 0 || (touch && p.picking)) && <BulkBar phone={touch} rows={p.tasks.filter((x) => p.sel.has(x.id))} pick={p.pick} onPicked={p.onPicked} onBulk={p.onBulk} onClear={p.onClear} />}
      </div>
    );
  }
  const width = typeof innerWidth === "number" ? innerWidth : 1180;
  const shape = listColumns(p.rows, width);
  return (
    <div class="onhand-list-table">
      <div class="otable" role="table" aria-label={t("onhand.list")} style={{ "--list-grid": shape.template } as never}>
        {shape.header && (
          <div class="otable-head" role="row">
            <span class="c-state" aria-hidden="true" />
            <span class="c-title" role="columnheader">{t("onhand.col.title")}</span>
            {shape.project && <span class="c-project" role="columnheader">{t("onhand.col.project")}</span>}
            {shape.computer && <span class="c-computer" role="columnheader">{t("onhand.col.computer")}</span>}
            {shape.agent && <span class="c-agent" role="columnheader">{t("onhand.col.agent")}</span>}
            <span class="c-age" role="columnheader">{t("onhand.col.age")}</span>
            <span class="c-step" role="columnheader">{t("onhand.col.step")}</span>
            {shape.pr && <span class="c-pr" role="columnheader">PR</span>}
          </div>
        )}
        {p.rows.map((task) => (
          <ListRow key={task.id} task={task} at={p.focus === task.id} sel={p.sel.has(task.id)} shape={shape} onOpen={() => p.onOpen(task.id)} onPick={(e) => p.onPick(task.id, e)} onFocus={() => p.onFocus(task.id)} onAction={(op) => p.onAction(task.id, op)} />
        ))}
      </div>
      {!p.rows.length && <p class="none">{t("onhand.list.none")}</p>}
      {p.sel.size > 0 && <BulkBar rows={p.tasks.filter((x) => p.sel.has(x.id))} pick={p.pick} onPicked={p.onPicked} onBulk={p.onBulk} onClear={p.onClear} />}
      <div class="list-foot">
        {L.keysUsed && <Btn kind="text" size="sm" class="keys-hint" label={t("onhand.keys.hint")} onClick={() => ((A.sheet = { kind: "keys" }), A.changed())} />}
      </div>
    </div>
  );
}

/** The saved views under the projects, in the project column: the built-ins first (only those with
 *  rows), then the person's own. */
export function BoardViews(p: { tasks: Task[] }) {
  // The consumer stays calm: under eight tasks there are no views, as there is no list.
  if (p.tasks.length < LIST_FROM) return null;
  const vs = savedViews(p.tasks);
  if (!vs.length) return null;
  return (
    <div class="view-list" role="group" aria-label={t("onhand.views")}>
      {/* D702: one view is a row, not a section under an orphan heading. */}
      {vs.length > 1 && <small class="view-head">{t("onhand.views")}</small>}
      {vs.map((v) => (
        <Btn key={v.id} kind="text" size="sm" class="view-row" label={viewName(v)} onClick={() => applyView(v)} />
      ))}
    </div>
  );
}
