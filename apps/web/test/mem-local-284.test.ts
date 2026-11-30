// issue 284 + nowledge-co/mem#11743: on a self-hosted Mem with a Local Bridge, Settings says the
// limited truth in the person's words. An nmem before 0.10.126 can't route the Local Bridge yet
// (local_needs_update: the row offers the update when Ducter can run it, memory still works, no
// Cloud-only words); on 0.10.126 a server that still lacks the capability is local_unsupported
// (the fix is on the server); and a connected Local Bridge reads only the chosen Space, on this
// computer only, and disconnecting stops only this computer. Pure: the same rules the Mac reads.
import { describe, expect, test } from "bun:test";
import type { BridgeView } from "@ducter/protocol";
import { memSetup } from "../src/mem-setup-view.ts";
import { memNeeds, memStateView, memUpdateRow, peersPhase } from "../src/mem-view.ts";
import { strings, TABLES } from "../src/i18n.ts";

const words = (w: { key: string; args: string[] }, lang: "zh" | "en") => strings(lang).t(w.key, ...w.args);
const noRaw = (lang: "zh" | "en", text: string, key: string) => {
  // No Cloud-only words, no raw state names, no placeholder leaks on a Local line.
  expect([lang, key, /%!|local_needs_update|local_unsupported|selection_needed|cloud_bridge_setup_|policy_invalid/.test(text)]).toEqual([lang, key, false]);
  expect([lang, key, /The Local|selected Local Agent mailbox|bridge setup/i.test(text)]).toEqual([lang, key, false]);
};

describe("issue 284: the self-hosted Local Bridge states", () => {
  test("local_needs_update: its own row on Memory and Agent messaging, with the update as the one action when Ducter can run it", () => {
    const v = memStateView(undefined, { state: "local_needs_update", identity: "ducter", home: "hel", version: "0.10.125", where: "server", canRun: true } as BridgeView, "hel");
    expect(v).toBeDefined();
    expect(v!.state).toBe("local_needs_update");
    expect(v!.action).toBe("update");
    expect(v!.act).toBe("mem.health.old.go");
    expect(v!.need).toEqual({ key: "need.mem.local_old", args: [], page: "peers" });
    expect(v!.overview).toEqual({ key: "home.mem.local_old", args: [] });
    for (const lang of ["zh", "en"] as const) {
      const line = words(v!.line, lang);
      expect(line).toContain("0.10.125");
      noRaw(lang, words(v!.title, lang), v!.title.key);
      noRaw(lang, line, v!.line.key);
      noRaw(lang, words(v!.overview, lang), v!.overview.key);
      noRaw(lang, words(v!.need, lang), v!.need.key);
    }
    expect(TABLES.zh["bridge.local_old.title"]).not.toContain("Cloud");
    expect(TABLES.en["bridge.local_old.title"]).not.toContain("cloud");
    // Without Ducter's update (the app's copy), only the person can update: check again, no button.
    const o = memStateView(undefined, { state: "local_needs_update", identity: "ducter", home: "hel", version: "0.10.125", where: "server" } as BridgeView, "hel")!;
    expect(o.action).toBe("check_again");
    // No Update button: the line says to update it the way it was installed, not to tap a button.
    expect(o.line).toEqual({ key: "bridge.local_old.other", args: ["hel", "0.10.125", "0.10.126"] });
  });

  test("local_needs_update: the setup's nmem step is the next step (not a failure) with the update as its one action; the steps after it claim nothing", () => {
    const b = { state: "local_needs_update", identity: "ducter", home: "hel", version: "0.10.125", where: "server", canRun: true } as BridgeView;
    const s = memSetup({ state: "connected", keptUnder: "Ducter" } as never, b, { home: "hel", partner: "Ducter", mailbox: true });
    const next = s.steps[s.steps.findIndex((x) => x.look !== "done")]!;
    expect(next.id).toBe("nmem");
    expect(next.look).toBe("now");
    expect(next.act).toBe("update");
    for (const lang of ["zh", "en"] as const) {
      noRaw(lang, words(next.title!, lang), next.title!.key);
      expect(words(next.line!, lang)).toContain("0.10.125");
      noRaw(lang, words(next.line!, lang), next.line!.key);
    }
  });

  test("local_unsupported: the nmem step is done (the CLI is new), the space step says the server's the one to open", () => {
    const b = { state: "local_unsupported", identity: "ducter", home: "hel", version: "0.10.126", where: "server", server: { host: "mem.example.com", page: "https://mem.example.com/app" }, detail: "This server does not support the Local Bridge." } as BridgeView;
    const v = memStateView(undefined, b, "hel")!;
    expect(v.state).toBe("local_unsupported");
    expect(v.action).toBe("check_again");
    const s = memSetup({ state: "connected", keptUnder: "Ducter" } as never, b, { home: "hel", partner: "Ducter", mailbox: true });
    const next = s.steps[s.steps.findIndex((x) => x.look !== "done")]!;
    expect(next.id).toBe("space");
    expect(next.look).toBe("failed");
    expect(next.act).toBe("check_again");
    // The CLI's own sentence stays off the page: the step says the server hasn't opened messaging.
    expect(next.detail).toBeUndefined();
    for (const lang of ["zh", "en"] as const) {
      noRaw(lang, words(next.title!, lang), next.title!.key);
      noRaw(lang, words(next.line!, lang), next.line!.key);
      // The CLI's own words stay behind Details, never the line.
      expect(words(next.line!, lang)).not.toContain("does not support");
    }
  });

  test("a connected Local Bridge is a problem-free on: backend local, selected-Space coverage, never Cloud words", () => {
    const b = { state: "connected", identity: "ducter", home: "hel", where: "server", backend: "local", coverage: "selected_space_only", space: { id: "p2", label: "Notes" } } as BridgeView;
    expect(memStateView({ state: "connected", health: {}, noted: [] }, b, "hel")).toBeUndefined();
    expect(peersPhase(b, true)).toBe("on");
    expect(memNeeds(undefined, b, "hel")).toEqual([]);
    expect(b.backend).toBe("local");
    expect(b.coverage).toBe("selected_space_only");
  });
});

describe("D730 review: local_needs_update says its true cause, calmly, once, without Cloud's words", () => {
  const old = (more: Partial<BridgeView> = {}) => ({ state: "local_needs_update", identity: "ducter", home: "hel", version: "0.10.125", where: "server", canRun: true, newer: "0.10.126", ...more }) as BridgeView;
  test("the title names this computer's nmem, not the server; the server's words stay for local_unsupported", () => {
    const s = memSetup({ state: "connected", keptUnder: "Ducter" } as never, old(), { home: "hel", partner: "Ducter", mailbox: true });
    const next = s.steps.find((x) => x.look !== "done")!;
    expect(words(next.title!, "zh")).toContain("nmem");
    expect(words(next.title!, "zh")).not.toContain("服务器");
    expect(words(next.title!, "en").toLowerCase()).toContain("nmem");
    expect(words(next.title!, "en").toLowerCase()).not.toContain("server");
    // Without Ducter's update, the title names the home whose nmem it is.
    const o = memSetup({ state: "connected", keptUnder: "Ducter" } as never, old({ canRun: false }), { home: "hel", partner: "Ducter", mailbox: true });
    expect(words(o.steps.find((x) => x.look !== "done")!.title!, "en")).toContain("hel");
    expect(TABLES.zh["bridge.local_unsupported.title"]).toContain("服务器");
  });
  test("a pending step, never the failure head: memory works and the Bridge is optional", () => {
    const s = memSetup({ state: "connected", keptUnder: "Ducter" } as never, old(), { home: "hel", partner: "Ducter", mailbox: true });
    expect(s.tone).not.toBe("bad");
    expect(s.head.key).not.toBe("memsetup.head.failed");
    expect(s.steps.some((x) => x.look === "failed")).toBe(false);
  });
  test("one update, one place: while the step offers it, the new-version row is not shown", () => {
    expect(memUpdateRow(old())).toBeUndefined();
    expect(memUpdateRow(old({ upkeep: { kind: "update" } } as never))).toBeUndefined();
    // Elsewhere the row still says a newer Mem is out.
    expect(memUpdateRow({ state: "connected", identity: "ducter", newer: "0.10.127" } as BridgeView)).toBeDefined();
  });
  test("no 注册, sign-up or Cloud account words on any Local state", () => {
    const states: BridgeView[] = [
      old(),
      old({ canRun: false }),
      { state: "local_unsupported", identity: "ducter", home: "hel", version: "0.10.126", where: "server" } as BridgeView,
      { state: "ready", identity: "ducter", home: "hel", version: "0.10.126", where: "server", backend: "local", coverage: "selected_space_only", space: { id: "p1", label: "Only me" } } as BridgeView,
      { state: "sign_in", identity: "ducter", home: "hel", version: "0.10.126", where: "server", canRun: true } as BridgeView,
    ];
    for (const b of states)
      for (const mailbox of [true, false]) {
        const s = memSetup({ state: "connected", keptUnder: "Ducter" } as never, b, { home: "hel", partner: "Ducter", mailbox });
        for (const st of s.steps) {
          expect([b.state, st.id, !!st.account]).toEqual([b.state, st.id, false]);
          for (const lang of ["zh", "en"] as const)
            for (const w of [st.title, st.line, st.why].filter(Boolean)) {
              const text = words(w!, lang);
              expect([b.state, st.id, lang, /注册|账号|sign up|sign-up|account/i.test(text)]).toEqual([b.state, st.id, lang, false]);
            }
        }
      }
  });
});
