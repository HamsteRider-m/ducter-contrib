// D702: the List's one filter with its count, the adaptive columns, the keys behind ?, and
// zh/en words in both clients.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";
import { A } from "../src/app.ts";
import { filterCount, filterFacts, listColumns, prCell, type Task } from "../src/onhand-list.tsx";
import { filteredHeadLine } from "../src/onhand.tsx";
import { KEYMAP } from "../src/keymap.tsx";

const src = readFileSync(join(import.meta.dir, "../src/onhand-list.tsx"), "utf8");
const onhand = readFileSync(join(import.meta.dir, "../src/onhand.tsx"), "utf8");
const menu = readFileSync(join(import.meta.dir, "../src/menu.tsx"), "utf8");
const controls = readFileSync(join(import.meta.dir, "../src/controls.tsx"), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const task = (id: string, project: string, device: string, harness: string, pr = false) =>
  ({
    id,
    card: {
      taskId: id,
      projectKey: project,
      projectName: project,
      harness,
      place: { kind: "repo", device, repoPath: "/w/x", branch: "b" },
      ...(pr ? { prs: [{ pr: "o/r#1", state: "open", at: new Date().toISOString() }] } : {}),
    },
  }) as unknown as Task;

describe("the one filter and its head", () => {
  test("the count counts the list's own filters and 来自, never the sort", () => {
    A.L = strings("zh");
    expect(filterCount({ state: "waiting", project: "p" }, "src:gh", true)).toBe(3);
    expect(filterCount({ state: "waiting" }, "src:gh", false)).toBe(1);
    expect(filterCount({ sort: undefined } as never, "", true)).toBe(0);
    // The facts are the person's words, each its own element.
    expect(filterFacts([], { state: "waiting" }, "", true)).toEqual([strings("zh").t("onhand.state.waiting")]);
    expect(filterFacts([], {}, "src:gh", false)).toEqual(["gh"]);
    // The head is drawn only while a filter is on, and it carries the shown/total count.
    expect(src).toContain('class="filter-line"');
    expect(src).toContain('t("onhand.filter.count", p.shown, p.all.length)');
    expect(src).toContain('t("onhand.view.save")');
    // One view is a row; the 视图 heading needs two.
    expect(src).toContain('{vs.length > 1 && <small class="view-head">');
    // The places live at the rail's foot, not as three links under the list.
    expect(onhand).toContain('class="rail-foot"');
  });

  test("while a filter is on, the partner line speaks of the filtered set", () => {
    A.L = strings("zh");
    const stated = (state: string) => ({ id: "x", card: { taskId: "x", title: "x", project: "p", place: { kind: "none" }, harness: "codex", truth: { state }, attention: state === "needs_you" ? "needs_you" : state === "working" ? "working" : state === "waiting" || state === "stopped" ? "blocked" : "done" } }) as unknown as Task;
    expect(filteredHeadLine([stated("needs_you"), stated("done")])).toBe("筛选后 2 个，1 个待你处理。");
    expect(filteredHeadLine([stated("done")])).toBe("筛选后 1 个，没有待你处理的。");
    // D661: a stopped row is its own state, never a need — the board line's predicate.
    expect(filteredHeadLine([stated("stopped")])).toBe("筛选后 1 个，没有待你处理的。");
    expect(filteredHeadLine([stated("stopped"), stated("needs_you")])).toBe("筛选后 2 个，1 个待你处理。");
    expect(filteredHeadLine([])).toBe("筛选后没有任务。");
    A.L = strings("en");
    expect(filteredHeadLine([stated("needs_you")])).toBe("1 after filtering, 1 needs you.");
    expect(filteredHeadLine([stated("stopped")])).toBe("1 after filtering, nothing needs you.");
    expect(filteredHeadLine([stated("done")])).toBe("1 after filtering, nothing needs you.");
  });
});

describe("the columns earn their place", () => {
  test("one row hides project, computer and agent and the header; four rows show them", () => {
    const one = listColumns([task("1", "p1", "local", "codex", true)], 1180);
    expect({ ...one, template: "" }).toMatchObject({ project: false, computer: false, agent: false, header: false, pr: true });
    const many = listColumns([task("1", "p1", "local", "codex", true), task("2", "p2", "haswell", "pi"), task("3", "p3", "mac", "claude-code"), task("4", "p4", "local", "codex")], 1180);
    expect({ ...many, template: "" }).toMatchObject({ project: true, computer: true, agent: true, header: true, pr: true });
    expect(listColumns([task("1", "p1", "local", "codex"), task("2", "p2", "haswell", "pi"), task("3", "p3", "mac", "pi")], 1180).header).toBe(false);
    expect(listColumns([task("1", "p1", "local", "codex")], 390).compact).toBe(true);
  });

  test("PR and CI are one fact, never two cells", () => {
    const t = task("1", "p1", "local", "codex", true);
    const c = prCell(t);
    expect(c.pr).toBe("#1");
    expect(c.word).not.toContain("#");
    expect(src).not.toContain('class="c-ci"');
  });
});

describe("the keys behind ?", () => {
  test("the list group is first in list mode and carries every action's key", () => {
    const group = KEYMAP.find(([g]) => g === "keys.g.list");
    expect(group).toBeTruthy();
    const rows = group![1].map(([w]) => w);
    for (const k of ["keys.list.walk", "keys.list.open", "keys.list.pick", "keys.list.extend", "keys.list.all", "keys.list.find", "keys.list.project", "keys.list.state", "keys.list.end", "keys.list.pause", "keys.list.move", "keys.list.agent", "keys.list.drop", "keys.list.help"]) expect(rows).toContain(k);
    expect(onhand).toContain('e.key === "?"');
    expect(onhand).toContain('A.sheet = { kind: "keys" }');
    expect(src).toContain('t("onhand.keys.hint")');
    expect(src).not.toContain("KeyCaps");
    // A row's own menu carries the keys as hints.
    expect(menu).toContain("dmenu-keys");
    expect(src).toContain("<MenuItem keys=");
  });

  test("no standing Select on a phone; a held row starts picking; one down chevron for a menu", () => {
    expect(src).toContain("onHold={touch");
    expect(src).not.toContain('class="sel-start"');
    expect(onhand).not.toContain('class="sel-start"');
    expect(src).toContain("menu expanded={open}");
    expect(controls).toContain('p.menu ? " down"');
    expect(css).toContain(".chev-g.down");
  });

  test("the rail foot sits on the rail's content edge", () => {
    expect(css).toContain(".rail-foot .btn.text.sm { justify-content: flex-start; padding-left: 0; padding-right: 8px;");
    expect(css).toMatch(/\.rail-foot \{[\s\S]*?padding: 8px 10px 2px 12px;/);
  });
});

describe("zh and en, together", () => {
  test("every new word exists in both languages and differs from its key", () => {
    const keys = [
      "onhand.filter.count", "onhand.filter.n", "onhand.filter.about", "onhand.filter.about.n",
      "onhand.sort.short.urgency", "onhand.sort.short.changed", "onhand.sort.short.age",
      "onhand.keys.hint", "onhand.keys.help", "onhand.keys.g.list", "onhand.keys.menu", "onhand.row.menu",
      "onhand.bulk.to.computer", "onhand.bulk.to.agent",
      "keys.g.list", "keys.list.walk", "keys.list.open", "keys.list.pick", "keys.list.extend", "keys.list.all",
      "keys.list.find", "keys.list.project", "keys.list.state", "keys.list.end", "keys.list.pause", "keys.list.move",
      "keys.list.agent", "keys.list.drop", "keys.list.help",
    ];
    for (const lang of ["zh", "en"] as const) {
      const L = strings(lang);
      for (const k of keys) expect(L.t(k)).not.toBe(k);
    }
    expect(strings("zh").t("onhand.filter.count", 1, 9)).toBe("1 / 9");
    expect(strings("en").t("onhand.filter.n", 2)).toBe("Filter 2");
    expect(strings("zh").t("onhand.bulk.to.computer")).toBe("换到哪台电脑");
  });
});
