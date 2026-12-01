// D757 (research/258 item 3): the mailbox health on Agent messaging — the quiet line under the
// Nowledge Mem card saying when the last message arrived (in words), and the one-fix row for a place
// Mem won't let the home read (D334's unread, 再试一次 where a recheck helps). Never a revoke or a
// write from here: the revoke of a leftover connection stays the person's own 只留这台 (D324). The
// Mac has the same rules (apps/desktop/internal/views/bridge_health_test.go).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BridgeView } from "@ducter/protocol";
import { arrivalLine, unreadRows } from "../src/mem-view.ts";
import { otherWhere } from "../src/memory.tsx";
import { strings } from "../src/i18n.ts";
import { memoryWords } from "../src/i18n-memory.ts";

const read = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");
const T0 = Date.parse("2026-11-22T09:00:00Z");
const MIN = 60_000;

describe("the mailbox health (D757)", () => {
  test("lastArrival in words on the web: 上一条 3 分钟前到 / Last message arrived 3 min ago", () => {
    expect(arrivalLine(strings("zh"), T0 - 3 * MIN, T0)).toBe("上一条 3 分钟前到");
    expect(arrivalLine(strings("en"), T0 - 3 * MIN, T0)).toBe("Last message arrived 3 min ago");
    expect(arrivalLine(strings("zh"), T0 - 40 * 60_000, T0)).toBe("上一条 40 分钟前到");
    expect(arrivalLine(strings("zh"), undefined, T0)).toBe("还没有消息来过");
    expect(arrivalLine(strings("en"), undefined, T0)).toBe("No messages yet");
  });

  test("unreadRows: a place Mem refused is the row; 再试一次 where a recheck helps (a 404 or nothing named)", () => {
    expect(unreadRows(undefined)).toEqual([]);
    expect(unreadRows({ state: "connected", identity: "ducter" })).toEqual([]);
    const b = (u: NonNullable<BridgeView["unread"]>): BridgeView => ({ state: "connected", identity: "ducter", unread: u });
    expect(unreadRows(b([{ label: "Everyone", status: 404 }]))).toEqual([{ label: "Everyone", retry: true }]);
    expect(unreadRows(b([{ label: "Everyone" }]))).toEqual([{ label: "Everyone", retry: true }]);
    // A named refusal is Mem's step: no 再试一次 from here.
    expect(unreadRows(b([{ label: "Board", code: "cloud_bridge_setup_role_attachment_mismatch", status: 403 }]))).toEqual([{ label: "Board", retry: false }]);
    // A place Mem won't read is never one Ducter reads: the row is the only place it appears.
    expect(unreadRows({ state: "connected", identity: "ducter", reads: [{ id: "p1", label: "Only me" }], unread: [{ label: "Everyone", status: 404 }] })).toEqual([{ label: "Everyone", retry: true }]);
    expect(unreadRows({ state: "ready", identity: "ducter", unread: [{ label: "Everyone", status: 404 }] })).toEqual([]);
  });

  test("two homes reading the same mailbox: the existing 只留这台 row, never a new one", () => {
    const b: BridgeView = { state: "connected", identity: "ducter", others: [{ label: "ducter-on-mac-def456", home: "mac" }] };
    expect(otherWhere(b)).toBe("mac");
    expect(memoryWords.zh["peers.twice.title"]).toBe("我也在 %s 上收");
    expect(memoryWords.zh["peers.twice.go"]).toBe("只留这台");
    expect(memoryWords.en["peers.twice.go"]).toBe("Keep only this one");
    expect(read("src/memory.tsx")).toContain('t("peers.twice.title", where)');
  });

  test("the words, zh and en together, and on the Mac", () => {
    expect(memoryWords.zh["peers.unread.title"]).toBe("%1$s 收不到「%2$s」里发给它的消息");
    expect(memoryWords.en["peers.unread.title"]).toBe('%1$s can\'t get messages sent to it in "%2$s"');
    expect(memoryWords.zh["peers.arrived"]).toBe("上一条 %s到");
    expect(memoryWords.en["peers.arrived"]).toBe("Last message arrived %s");
    const mac = read("../desktop/internal/i18n/memory.go");
    for (const k of ["peers.arrived", "peers.arrived.none", "peers.unread.title", "peers.unread.line"]) {
      expect(mac, `${k} zh`).toContain(JSON.stringify(memoryWords.zh[k]!));
      expect(mac, `${k} en`).toContain(JSON.stringify(memoryWords.en[k]!));
    }
  });

  test("the pane draws the quiet line and the row, and the retry is the read-only recheck", () => {
    const web = read("src/memory.tsx");
    expect(web).toContain('arrivalLine(A.L, b.lastArrival)');
    expect(web).toContain('title={t("peers.unread.title", name, u.label)}');
    expect(web).toContain('label={t("bridge.retry")}');
    // 再试一次 is a read-only recheck (mem_health setup), never a revoke or a write.
    expect(web).toContain("onClick={() => A.lookAtMemSetup(true)}");
    const mac = read("../desktop/internal/views/peers_pane.go");
    expect(mac).toContain("peers.unread.title");
    expect(mac).toContain("a.lookAtMemSetup(true)");
  });
});