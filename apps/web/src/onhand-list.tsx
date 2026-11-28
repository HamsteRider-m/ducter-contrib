// D662 (research/245 §3.5): 列表 / List, the dense table of the same board. One row per task,
// 32 pt tall, its one state glyph, its title, project, computer, agent, age, last step, and PR and
// CI as cells of their own. The list is a way of looking, never a second board: the filter, the
// sort and the mode are one saved view, and the same tasks, state and actions stand behind it.
//
// Under eight tasks none of this is offered: the consumer keeps today's calm board.
import { useEffect, useState } from "preact/hooks";
import type { BoardMode, BoardView, TaskFilter, TaskSort } from "@ducter/protocol";
import { BUILTIN_VIEWS, VIEW_NAME_MAX, VIEWS_MAX } from "@ducter/protocol/src/views.ts";
import { prOf, prSaid } from "@ducter/protocol/src/pr-state.ts";
import { sayable } from "@ducter/protocol/src/say.ts";
import { A } from "./app.ts";
import { Btn, Field, KeyCaps, SelectionBar, TableRow } from "./controls.tsx";
import { Menu, MenuHead, MenuItem, MenuSep } from "./menu.tsx";
import { ago, harnessName } from "./format.ts";
import { attention, harnessOf, placeOf, reportOf, title, type Task } from "./store.ts";
import { computerName, computers } from "./where.ts";
import { firstSentence } from "./onhand-brief.tsx";
import { shortTitle } from "./transcript.tsx";
import { holderFacts, sourceGroups } from "./onhand.tsx";
import { keyHint } from "./keys-label.ts";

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

/** PR number and CI count as their own cells: never dot-joined. */
export function prCells(task: Task): { pr: string; ci: string } {
  const n = prNo(task);
  const pr = prOf(task.card?.prs);
  const said = pr ? prSaid(pr) : undefined;
  const c = said?.checks;
  const ci = c ? t("onhand.list.ci", c.passed, c.total) : said?.phase === "failing" ? t("onhand.list.ci.failed") : "";
  return { pr: n ? `#${n}` : "", ci };
}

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
  return { template: "20px minmax(160px, 1.7fr) minmax(72px, .65fr) minmax(56px, .5fr) minmax(72px, .6fr) 64px minmax(120px, 1.1fr) 56px 60px", compact: false };
}

// ---------- the view, the filters and the keys' foot ----------

function filterCount(f: TaskFilter): number {
  return Object.values(f).filter((x) => x !== undefined && x !== "" && x !== false).length;
}

function FilterBar(p: {
  tasks: Task[];
  filter: TaskFilter;
  sort: TaskSort;
  onFilter: (f: TaskFilter) => void;
  onSort: (s: TaskSort) => void;
  onSave: (name: string) => void;
  /** D676 (research/247 §5.4): the phone's Select / Done, at the bar's end. */
  picking?: boolean;
  onPicking?: (on: boolean) => void;
}) {
  const [open, setOpen] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState(false);
  const views = savedViews(p.tasks);
  const mine = A.S.views;
  // D676 (research/247 §5.1): at the limit, Save as view says so and opens the views to remove one.
  const startSave = () => {
    if (mine.length >= VIEWS_MAX) {
      A.toast(t("onhand.view.full", VIEWS_MAX));
      setRemoving(true);
      setOpen("views");
      return;
    }
    setSaving(true);
  };
  const removeView = (v: BoardView) => {
    A.viewSave(v, true);
    setOpen("");
    setRemoving(false);
    A.toast(t("onhand.view.removed", viewName(v)), { label: t("undo.action"), run: () => A.viewSave(v) }, 10_000);
  };
  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(false), 2400);
    return () => clearTimeout(id);
  }, [saved]);
  const projects: [string, string][] = [...new Map<string, string>(p.tasks.flatMap((x) => (x.card?.projectKey ? [[x.card.projectKey, x.card.projectName || x.card.projectKey] as [string, string]] : []))).entries()];
  const computers = [...new Set(p.tasks.map((x) => {
    const q = placeOf(x);
    return q.kind === "none" ? "" : (q as { device?: string }).device ?? "local";
  }).filter(Boolean))];
  const agents = [...new Set(p.tasks.map((x) => x.card?.harness ?? "").filter(Boolean))];
  const sources = [...new Set(p.tasks.map(sourceOf).filter(Boolean))];
  const pick = (k: keyof TaskFilter, v: string) => {
    const nf: TaskFilter = { ...p.filter };
    if (!v) delete nf[k];
    else (nf as Record<string, unknown>)[k] = v;
    p.onFilter(nf);
    setOpen("");
  };
  const chip = (id: string, label: string, on: boolean, options: { v: string; label: string }[]) => (
    <span class="fchip-wrap">
      <Btn kind="text" size="sm" class={`filter-chip${on ? " on" : ""}`} label={label} chev expanded={open === id} onClick={() => setOpen(open === id ? "" : id)} />
      {open === id && (
        <Menu class="pmenu filter-menu" label={label} onClose={() => setOpen("")}>
          <MenuItem onClick={() => pick(id as keyof TaskFilter, "")} checked={!on}>
            {t("onhand.filter.any")}
          </MenuItem>
          <MenuSep />
          {options.map((o) => (
            <MenuItem key={o.v} onClick={() => pick(id as keyof TaskFilter, o.v)} checked={(p.filter as Record<string, unknown>)[id] === o.v}>
              {o.label}
            </MenuItem>
          ))}
        </Menu>
      )}
    </span>
  );
  return (
    <div class="filter-bar" role="toolbar" aria-label={t("onhand.filter")}>
      {chip("state", p.filter.state ? t(`onhand.state.${p.filter.state}`) : t("onhand.filter.state"), !!p.filter.state, [
        { v: "needs_you", label: t("onhand.state.needs_you") },
        { v: "stopped", label: t("onhand.state.stopped") },
        { v: "working", label: t("onhand.state.working") },
        { v: "waiting", label: t("onhand.state.waiting") },
        { v: "done", label: t("onhand.state.done") },
      ])}
      {(projects.length > 1 || !!p.filter.project) && chip("project", p.filter.project ? (projects.find(([k]) => k === p.filter.project)?.[1] ?? p.filter.project) : t("onhand.filter.project"), !!p.filter.project, projects.map(([k, n]) => ({ v: k, label: n })))}
      {(computers.length > 1 || !!p.filter.computer) && chip("computer", p.filter.computer ? computerName(p.filter.computer) : t("onhand.filter.computer"), !!p.filter.computer, computers.map((v) => ({ v, label: computerName(v) })))}
      {(agents.length > 1 || !!p.filter.agent) && chip("agent", p.filter.agent ? harnessName(p.filter.agent) : t("onhand.filter.agent"), !!p.filter.agent, agents.map((v) => ({ v, label: harnessName(v) })))}
      {sources.length > 0 && chip("source", p.filter.source ? sourceName(p.filter.source) : t("onhand.filter.source"), !!p.filter.source, sources.map((v) => ({ v, label: sourceName(v) })))}
      <span class="grow" />
      {/* D676 (research/247 §5.1): the views live beside Save as view, on every board and width
          (the project column lists them too when there is one); the person's own can be removed. */}
      {views.length > 0 && (
        <span class="fchip-wrap">
          <Btn kind="text" size="sm" class="filter-chip views-chip" label={t("onhand.views")} chev expanded={open === "views"} onClick={() => (setRemoving(false), setOpen(open === "views" ? "" : "views"))} />
          {open === "views" && (
            <Menu class="pmenu filter-menu views-menu" label={t("onhand.views")} onClose={() => (setOpen(""), setRemoving(false))}>
              {removing ? (
                <>
                  <MenuHead>{t("onhand.view.remove.head")}</MenuHead>
                  {mine.map((v) => (
                    <MenuItem key={v.id} danger onClick={() => removeView(v)}>
                      {viewName(v)}
                    </MenuItem>
                  ))}
                </>
              ) : (
                <>
                  {views.map((v) => (
                    <MenuItem key={v.id} onClick={() => (applyView(v), setOpen(""))}>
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
      )}
      <span class="fchip-wrap">
        <Btn kind="text" size="sm" class="filter-chip" label={t(`onhand.sort.${p.sort}`)} chev expanded={open === "sort"} onClick={() => setOpen(open === "sort" ? "" : "sort")} />
        {open === "sort" && (
          <Menu class="pmenu filter-menu" label={t("onhand.sort")} onClose={() => setOpen("")}>
            {(["urgency", "changed", "age"] as TaskSort[]).map((s) => (
              <MenuItem key={s} onClick={() => (p.onSort(s), setOpen(""))} checked={p.sort === s}>
                {t(`onhand.sort.${s}`)}
              </MenuItem>
            ))}
          </Menu>
        )}
      </span>
      {filterCount(p.filter) > 0 && <Btn kind="text" size="sm" class="filter-clear" label={t("onhand.filter.clear")} onClick={() => p.onFilter({})} />}
      {!saving ? (
        <span class="view-save-wrap">
          <Btn kind="text" size="sm" class="view-save" label={saved ? t("onhand.view.saved") : t("onhand.view.save")} onClick={startSave} />
        </span>
      ) : (
        <span class="view-save-inline">
          <Field value={name} label={t("onhand.view.name")} placeholder={t("onhand.view.name.ph")} maxLength={VIEW_NAME_MAX} autoFocus onInput={setName} onKeyDown={(e) => {
            if (e.key === "Escape") setSaving(false);
            if (e.key === "Enter" && name.trim()) (p.onSave(name.trim()), setSaving(false), setSaved(true), setName(""));
          }} />
          <Btn kind="secondary" size="sm" label={t("onhand.view.save.go")} disabled={!name.trim()} onClick={() => (p.onSave(name.trim()), setSaving(false), setSaved(true), setName(""))} />
          <Btn kind="text" size="sm" label={t("onhand.bulk.cancel")} onClick={() => setSaving(false)} />
        </span>
      )}
      {p.onPicking && !p.picking && <Btn kind="text" size="sm" class="sel-start" label={t("onhand.sel.start")} onClick={() => p.onPicking?.(true)} />}
    </div>
  );
}

/** The keys, said once at the list's foot (D457's drawn caps). */
function KeysFoot() {
  return (
    <KeyCaps
      items={[
        { keys: "j k", words: t("onhand.keys.walk") },
        { keys: keyHint("⏎"), words: t("onhand.keys.open") },
        { keys: "esc", words: t("onhand.keys.back") },
        { keys: "x", words: t("onhand.keys.pick") },
        { keys: keyHint("⇧"), words: t("onhand.keys.extend") },
        { keys: keyHint("⌘A"), words: t("onhand.keys.all") },
        { keys: "/", words: t("onhand.keys.find") },
        { keys: "f", words: t("onhand.keys.filter") },
        { keys: "g p", words: t("onhand.keys.project") },
        { keys: "g s", words: t("onhand.keys.state") },
        { keys: "e", words: t("onhand.keys.end") },
        { keys: "p", words: t("onhand.keys.pause") },
        { keys: "m", words: t("onhand.keys.move") },
        { keys: "a", words: t("onhand.keys.agent") },
        { keys: t("onhand.keys.drop.cap"), words: t("onhand.keys.drop") },
        { keys: keyHint("⌘K"), words: t("onhand.keys.act") },
      ]}
    />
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

function ListRow(p: { task: Task; at: boolean; sel: boolean; room: string; onOpen: () => void; onPick: (e: MouseEvent) => boolean }) {
  const task = p.task;
  const s = truthState(task);
  const pcell = prCells(task);
  const step = lastStep(task);
  const pl = placeOf(task);
  const dev = pl.kind === "none" ? "" : ((pl as { device?: string }).device ?? "local");
  const holders = holderFacts(task).filter(Boolean);
  const label = [t(`onhand.state.${s}`), title(task), ...holders].join(" ");
  return (
    <TableRow at={p.at} selected={p.sel} label={label} row={task.id} class={`lrow s-${s}${p.room === "phone" ? " compact" : ""}`} onOpen={p.onOpen} onPick={p.onPick}>
      <span class="c-state" title={t(`onhand.state.${s}`)}>
        <RowMark s={s} />
      </span>
      <span class="c-title" title={[title(task), ...holders].join("\n")}>
        <span class="c-title-t">{shortTitle(title(task)) || t("task.unknown")}</span>
        {/* D676 (research/247 §5.2): the PR's other holders, each its own muted fact after the
            title; they give way before the title does. */}
        {holders.map((h) => (
          <span key={h} class="c-holder">
            {h}
          </span>
        ))}
      </span>
      <span class="c-project" title={projectWords(task)}>{projectWords(task)}</span>
      <span class="c-computer">{dev ? computerName(dev) : ""}</span>
      <span class="c-agent">{harnessName(harnessOf(task))}</span>
      <span class="c-age">{ageText(task)}</span>
      <span class={`c-step${step.said ? " said" : ""}`} title={step.text}>{step.text}</span>
      <span class="c-pr">{pcell.pr}</span>
      <span class="c-ci">{pcell.ci}</span>
    </TableRow>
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
  onSave: (name: string) => void;
  onFocus: (id: string) => void;
  onPick: (id: string, e: MouseEvent) => boolean;
  onOpen: (id: string) => void;
  onClear: () => void;
  onBulk: (ask: BulkAsk) => void;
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
        <FilterBar tasks={p.tasks} filter={p.filter} sort={p.sort} onFilter={p.onFilter} onSort={p.onSort} onSave={p.onSave} picking={p.picking} onPicking={touch ? (on) => p.onPicking?.(on) : undefined} />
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
  return (
    <div class="onhand-list-table">
      <FilterBar tasks={p.tasks} filter={p.filter} sort={p.sort} onFilter={p.onFilter} onSort={p.onSort} onSave={p.onSave} />
      <div class="otable" role="table" aria-label={t("onhand.list")}>
        <div class="otable-head" role="row">
          <span class="c-state" aria-hidden="true" />
          <span class="c-title" role="columnheader">{t("onhand.col.title")}</span>
          <span class="c-project" role="columnheader">{t("onhand.col.project")}</span>
          <span class="c-computer" role="columnheader">{t("onhand.col.computer")}</span>
          <span class="c-agent" role="columnheader">{t("onhand.col.agent")}</span>
          <span class="c-age" role="columnheader">{t("onhand.col.age")}</span>
          <span class="c-step" role="columnheader">{t("onhand.col.step")}</span>
          <span class="c-pr" role="columnheader">PR</span>
          <span class="c-ci" role="columnheader">CI</span>
        </div>
        {p.rows.map((task) => (
          <ListRow key={task.id} task={task} at={p.focus === task.id} sel={p.sel.has(task.id)} room={p.room} onOpen={() => p.onOpen(task.id)} onPick={(e) => p.onPick(task.id, e)} />
        ))}
      </div>
      {!p.rows.length && <p class="none">{t("onhand.list.none")}</p>}
      {p.sel.size > 0 && <BulkBar rows={p.tasks.filter((x) => p.sel.has(x.id))} pick={p.pick} onPicked={p.onPicked} onBulk={p.onBulk} onClear={p.onClear} />}
      <div class="list-foot">
        <KeysFoot />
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
      <small class="view-head">{t("onhand.views")}</small>
      {vs.map((v) => (
        <Btn key={v.id} kind="text" size="sm" class="view-row" label={viewName(v)} onClick={() => applyView(v)} />
      ))}
    </div>
  );
}
