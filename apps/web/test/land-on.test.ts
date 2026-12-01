// D-PENDING: a Nowledge Mem plugin's update is done in place on Overview (the Memory row's own ask,
// its busy button, the partner's word when it took), and every link that opens another Settings pane
// for one row lands on that row (landOn: in view, the find's tint, focus on its control). On Memory a
// pending update's row leads the page. The Mac's settings_home_test.go checks the same.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strings } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const agent = (harness: string, extra: Record<string, unknown> = {}) => ({ harness, installed: true, loggedIn: true, canBePartner: true, ...extra });
const home = (harnesses: unknown[]) => ({ id: "local", name: "hel", kind: "server", home: true, state: "awake", alwaysOn: true, harnesses, abilities: [] });

describe("one landing for every way to a row (D-PENDING)", () => {
  const keys = ["send", "devices", "connections", "updateAll", "settings", "mem", "bridge", "agents", "brainNow", "L", "sheet", "memAnswer"] as const;
  let kept: Record<string, unknown> = {};
  beforeAll(async () => {
    const { A } = await import("../src/app.ts");
    kept = Object.fromEntries(keys.map((k) => [k, (A as any)[k]]));
  });
  afterAll(async () => {
    const { A } = await import("../src/app.ts");
    for (const k of keys) (A as any)[k] = kept[k];
    const { SFState } = await import("../src/set-land.ts");
    SFState.land = undefined;
  });

  async function setup(lang: "zh" | "en" = "zh") {
    const { A } = await import("../src/app.ts");
    const h = await import("../src/settings-home.tsx");
    const land = await import("../src/set-land.ts");
    A.L = strings(lang);
    A.send = () => {};
    A.settings = { name: "Ducter", memory: true } as any;
    A.agents = [agent("codex")] as any;
    A.mem = undefined;
    A.bridge = undefined;
    A.updateAll = undefined;
    A.connections = [] as any;
    A.devices = [home([agent("codex", { mem: { state: "update", version: "0.1.50", available: "0.1.53" } })])] as any;
    A.memSent.clear();
    return { A, h, land };
  }

  test("landOn opens the pane and lands on the row's own words; no words is the pane's top", async () => {
    const { A, land } = await setup();
    land.landOn("accounts", ["OOMOL"]);
    expect(A.sheet).toEqual({ kind: "settings", page: "accounts" });
    expect(land.SFState.land).toMatchObject({ page: "accounts", own: ["oomol"] });
    land.landOn("memory", []);
    expect(A.sheet).toEqual({ kind: "settings", page: "memory" });
    expect(land.SFState.land).toBeUndefined();
    // The found setting's jump is the same landing, not a second one.
    expect(src("setfind.ts")).toContain("landOn(e.page, landingTexts(e)");
  });

  for (const lang of ["zh", "en"] as const)
    test(`${lang}: a Mem plugin need is the update in place; the source and Mem needs land on their rows`, async () => {
      const { A, h } = await setup(lang);
      const L = strings(lang);
      A.connections = [{ id: "c1", name: "OOMOL", url: "", source: "oo", addedAt: "", via: "oo", state: "unreachable" }] as any;
      const needs = h.setNeeds();
      const src1 = needs.find((n) => n.key === "src:c1")!;
      // The source's card on Accounts draws its source name (SourceCard: oo's own words).
      expect(src1.land).toBe(L.t("acct.oo.name"));
      const memp = needs.find((n) => n.key === "memp:local:codex")!;
      expect(memp).toMatchObject({ go: L.t("memp.btn.update"), page: "memory", row: true, land: L.t("memp.row", "Codex", "hel") });
      expect(memp.dv?.id).toBe("local");
      // Tapped: the same frame the Memory row sends, once; the need reads busy at once.
      const sent: any[] = [];
      A.send = (f: any) => void sent.push(f);
      A.installMem("local", "codex");
      A.installMem("local", "codex");
      expect(sent.filter((f) => f.t === "mem_plugin_install")).toEqual([{ t: "mem_plugin_install", device: "local", harness: "codex" }]);
      expect(h.setNeeds().find((n) => n.key === "memp:local:codex")).toMatchObject({ busy: true, go: L.t("memp.btn.updating") });
    });

  test("done: the need goes and the partner says the version reached, where it was asked", async () => {
    const { A, h } = await setup();
    const grid = await import("../src/set-grid.tsx");
    grid.saidClear();
    h.homeMempSeen.add("local:codex");
    h.homeMempSaid();
    expect(grid.saidNow("home-memp")).toBeUndefined(); // still under way: nothing said
    A.memSent.clear();
    A.devices = [home([agent("codex", { mem: { state: "installed", version: "0.1.53", updated: true } })])] as any;
    expect(h.setNeeds().find((n) => n.key.startsWith("memp:"))).toBeUndefined();
    h.homeMempSaid();
    expect(grid.saidNow("home-memp")).toBe("已更新到 0.1.53，重开 Codex 就用上了");
    expect(h.homeMempSeen.size).toBe(0);
    grid.saidClear();
  });

  test("Memory: a pending update's row leads the Nowledge Mem group, and the group leads the page", async () => {
    await setup();
    const { memPluginPending } = await import("../src/memory.tsx");
    expect(memPluginPending()).toBe(true);
    const m = src("memory.tsx");
    expect(m).toContain("const first = !memSetupNow(false).done || memPluginPending();");
    expect(m).toContain("{lead && <MemPluginRows />}");
    expect(m).toContain("{!lead && <MemPluginRows />}");
  });

  test("every way over to one row uses the one landing", () => {
    // Overview's needs, Memory's 去设置 from a file, Agent messaging's way to Memory, a plugin's Open Import.
    expect(src("settings-home.tsx")).toContain("landOn(n.page, [n.land])");
    expect(src("mem-keep.tsx")).toContain('landOn("memory", [why === "off" ? t("memfile.row") : "Nowledge Mem"])');
    expect(src("memory.tsx")).toContain('landOn("memory", ["Nowledge Mem"])');
    expect(src("market.tsx")).toContain('landOn("import", [name])');
    expect(src("mem-keep.tsx")).not.toContain('A.openSettings("memory")');
  });
});
