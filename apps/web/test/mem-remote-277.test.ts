// #277: a remote Nowledge Mem of the person's own whose Bridge endpoints are not exposed (the Mem
// answers HTTP 403 "Target endpoint is not exposed in remote mode") is its own D646 state,
// remote_no_bridge: never local_mem, never a plain no_space, never a raw code on a line. The
// Memory pane's "where it's kept" line says the person's own server, never this computer's app.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { BridgeView } from "@ducter/protocol";
import { memNeeds, memOpenTarget, memStateView, peersPhase } from "../src/mem-view.ts";
import { memSetup } from "../src/mem-setup-view.ts";
import { strings, TABLES } from "../src/i18n.ts";

const b = (x: Partial<BridgeView> = {}): BridgeView => ({ state: "remote_no_bridge", identity: "ducter", home: "hel", where: "server", detail: "Target endpoint is not exposed in remote mode. Remote mode only exposes memory-center APIs.", ...x });
const words = (w: { key: string; args: string[] }, lang: "zh" | "en") => strings(lang).t(w.key, ...w.args);

describe("#277: a remote Mem that exposes only memory (remote_no_bridge)", () => {
  test("the table row: title, line, need, page, one action, Overview — in zh and en, no raw code", () => {
    const v = memStateView(undefined, b(), "hel");
    expect(v).toBeDefined();
    expect(v!.state).toBe("remote_no_bridge");
    expect(v!.title).toEqual({ key: "bridge.remote.title", args: [] });
    expect(v!.line).toEqual({ key: "bridge.remote.line", args: [] });
    expect(v!.overview).toEqual({ key: "home.mem.remote", args: [] });
    expect(v!.need).toEqual({ key: "need.mem.remote", args: [], page: "peers" });
    expect(v!.action).toBe("check_again");
    expect(v!.act).toBe("mem.health.again");
    expect(v!.tone).toBe("bad");
    for (const lang of ["zh", "en"] as const) {
      for (const w of [v!.title, v!.line, v!.overview, v!.need]) {
        const text = words(w, lang);
        expect([lang, w.key, text === w.key || text.includes("%!") || text.includes("%s")]).toEqual([lang, w.key, false]);
        // Mem's HTTP status, the endpoint, its raw words: never on a line (they belong behind 详情).
        expect([lang, w.key, /403|remote-api|endpoint|http_?status|Target endpoint/i.test(text)]).toEqual([lang, w.key, false]);
      }
    }
    // The words the person reads, exactly (zh + en designed together).
    expect(TABLES.zh["bridge.remote.title"]).toBe("这个 Nowledge Mem 只通记忆");
    expect(TABLES.zh["bridge.remote.line"]).toBe("你连的是自己的 Nowledge Mem 服务器，它现在只开放记忆；和你的其他 agent 互发消息要等它开放 Nowledge Bridge。");
    expect(TABLES.zh["home.mem.remote"]).toBe("你的 agent 还找不到我");
    expect(TABLES.zh["need.mem.remote"]).toBe("你的 agent 还找不到我");
    expect(TABLES.en["bridge.remote.title"]).toBe("This Nowledge Mem shares only memory");
    expect(TABLES.en["bridge.remote.line"]).toBe("You're on your own Nowledge Mem server, and it exposes only memory right now. Talking with your other agents waits for it to expose Nowledge Bridge.");
    expect(TABLES.en["home.mem.remote"]).toBe("Your agents can't reach me");
    expect(TABLES.en["need.mem.remote"]).toBe("Your agents can't reach me");
  });

  test("Agent messaging is a problem state, never 'joining' or 'on'", () => {
    expect(peersPhase(b(), true)).toBe("problem");
    expect(peersPhase(b(), false)).toBe("off");
    // Overview carries the same one need, to the pane with its fix.
    expect(memNeeds(undefined, b(), "hel")).toEqual([{ key: "need.mem.remote", args: [], page: "peers" }]);
    // 去 Nowledge Mem 看 goes to the app on the home (where server), never the Cloud site.
    expect(memOpenTarget(b())).toBe("app");
  });

  test("the Memory pane's where line says the person's own server, never this computer's app", () => {
    // The web's memWhere (apps/web/src/memory.tsx): where server is the server's words; only a local
    // Mem (where local, or local_mem) says the app on this computer.
    const src = readFileSync(new URL("../src/memory.tsx", import.meta.url), "utf8");
    expect(src).toContain('if (b?.where === "server") return t("mem.app.kept.server");');
    expect(src).toContain('if (b?.where === "local" || b?.state === "local_mem") return t("mem.app.kept.local", home);');
    expect(TABLES.zh["mem.app.kept.server"]).toBe("你自己的 Nowledge Mem 服务器");
    expect(TABLES.en["mem.app.kept.server"]).toBe("Your own Nowledge Mem server");
    // The remote_no_bridge view carries where server, so the line is the server's, not the app's.
    expect(memStateView(undefined, b({ where: "server" }), "hel")!.state).toBe("remote_no_bridge");
  });
});
describe("#277: a Mem of the person's own is named by its server, not the home computer", () => {
  test("the setup head, the nmem step's line and the open row", () => {
    const server = b({ state: "connected", version: "0.10.118", server: { host: "mem.example.com", page: "https://mem.example.com/app" } });
    const setup = memSetup({ state: "connected", keptUnder: "Ducter" } as never, server, { home: "hel", partner: "Ducter", mailbox: false });
    expect(setup.head).toEqual({ key: "memsetup.done.server", args: ["mem.example.com"] });
    const nmem = setup.steps.find((s) => s.id === "nmem")!;
    expect(nmem.line).toEqual({ key: "memsetup.nmem.server", args: ["0.10.118"] });
    // Never the home computer's app.
    for (const s of setup.steps) if (s.line) expect(s.line.key).not.toBe("memsetup.nmem.on");
    for (const lang of ["zh", "en"] as const) {
      expect(words(setup.head!, lang)).toContain("mem.example.com");
      expect(words(nmem.line!, lang)).not.toContain("hel");
    }
  });
});
