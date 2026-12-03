// D-PENDING (research/258 item 4): 去 Nowledge Mem 拿登录链接 / Get a sign-in link from Nowledge Mem
// opens Mem's own page for where the person's Mem is, from the home's word (BridgeView.getLink). The
// web and the phone keep paste and never read the clipboard; only the Mac offers a link just copied.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BridgeView } from "@ducter/protocol";
import { MEM_SITE, memGetLink } from "../src/mem-setup-view.ts";
import { TABLES } from "../src/i18n.ts";

const signIn = (x: Partial<BridgeView> = {}): BridgeView => ({ state: "sign_in", identity: "ducter", home: "hel", version: "0.10.126", ...x });
const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");

describe("the button's page, for each kind of Mem", () => {
  test("Mem Cloud: its Connectors page", () => {
    expect(memGetLink(signIn({ getLink: { at: "cloud", url: "https://cloud.nowledge.co/app/settings/integrations" } }))).toEqual({ url: "https://cloud.nowledge.co/app/settings/integrations" });
  });
  test("a server of the person's own: its own page", () => {
    expect(memGetLink(signIn({ getLink: { at: "server", url: "https://mem.example.com/app" } }))).toEqual({ url: "https://mem.example.com/app" });
  });
  test("the Nowledge Mem app on the home: the home opens it", () => {
    expect(memGetLink(signIn({ getLink: { at: "app" } }))).toEqual({ app: true });
  });
  test("an older home that names no page: Mem's own site", () => {
    expect(memGetLink(signIn())).toEqual({ url: MEM_SITE });
    expect(memGetLink(undefined)).toEqual({ url: MEM_SITE });
  });
});

describe("the web keeps paste and never reads the clipboard", () => {
  test("no clipboard read in the setup", () => {
    for (const f of ["mem-setup.tsx", "mem-setup-view.ts"]) expect(src(f)).not.toMatch(/clipboard\s*\.\s*read|readText\s*\(|navigator\.clipboard/);
  });
  test("the button is drawn from the shared controls, with its words in both languages", () => {
    const tsx = src("mem-setup.tsx");
    expect(tsx).toContain('<LinkBtn kind="secondary" size="sm" href={get.url} label={t("bridge.mem.signin.get")} />');
    expect(tsx).toContain("A.openBridgeMem()");
    expect(TABLES.zh["bridge.mem.signin.get"]).toBe("去 Nowledge Mem 拿登录链接");
    expect(TABLES.en["bridge.mem.signin.get"]).toBe("Get a sign-in link from Nowledge Mem");
  });
});
