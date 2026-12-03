// D-PENDING (research/258 item 4): while the home's Nowledge Mem isn't signed in, the view names the
// page where the person gets a sign-in link, for where their Mem is: Mem Cloud's Connectors page, their
// own server's page, or the Nowledge Mem app on the home. Hand-made status answers only: nothing
// reaches Mem, and nothing is written.
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBridgeLink, MEM_CONNECTORS, memLinkPage, type NmemCall } from "../src/bridge-link.ts";

function signedOut(status: object, app: boolean) {
  const data = mkdtempSync(join(tmpdir(), "ducter-signin-page-"));
  const run: NmemCall = async (args) => {
    if (args[0] === "--version") return { code: 0, out: "nmem 0.10.126", err: "" };
    if (args.join(" ") === "bridge connections --help") return { code: 0, out: "", err: "" };
    if (args[0] === "status") return { code: 0, out: JSON.stringify({ status: "unauthorized", ...status }), err: "" };
    return { code: 1, out: "", err: "not signed in" };
  };
  return createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run, env: { PATH: "" }, memApp: () => (app ? "/Applications/Nowledge Mem.app" : undefined) });
}

describe("memLinkPage: Mem's own page for where Mem is", () => {
  test("cloud, a server of the person's own, the app on the home, and nothing known", () => {
    expect(MEM_CONNECTORS).toBe("https://cloud.nowledge.co/app/settings/integrations");
    expect(memLinkPage({ where: "cloud", apiUrl: "https://cloud.nowledge.co/remote-api" }, false)).toEqual({ at: "cloud", url: MEM_CONNECTORS });
    // A cloud Mem on a Mac with the app installed still goes to the Connectors page: the app is only for a Mem that lives there.
    expect(memLinkPage({ where: "cloud" }, true)).toEqual({ at: "cloud", url: MEM_CONNECTORS });
    expect(memLinkPage({ where: "server", apiUrl: "https://mem.example.com/remote-api" }, true)).toEqual({ at: "server", url: "https://mem.example.com/app" });
    expect(memLinkPage({ where: "local", apiUrl: "http://127.0.0.1:14242" }, true)).toEqual({ at: "app" });
    // A Mem on the home without the app (a Vault or a server it runs) opens its own page.
    expect(memLinkPage({ where: "local", apiUrl: "http://127.0.0.1:14242/remote-api" }, false)).toEqual({ at: "server", url: "http://127.0.0.1:14242/app" });
    // Nothing known (no status, a server with no usable URL): Mem Cloud, never a guessed host.
    expect(memLinkPage(undefined, false)).toEqual({ at: "cloud", url: MEM_CONNECTORS });
    expect(memLinkPage({ where: "server", apiUrl: "not a url" }, false)).toEqual({ at: "cloud", url: MEM_CONNECTORS });
  });
});

describe("the sign_in view carries the page", () => {
  test("Mem Cloud", async () => {
    const v = await signedOut({ mode: "remote", backend: "cloud", api_url: "https://cloud.nowledge.co/remote-api" }, true).view();
    expect(v.state).toBe("sign_in");
    expect(v.getLink).toEqual({ at: "cloud", url: MEM_CONNECTORS });
  });
  test("a self-hosted server", async () => {
    const v = await signedOut({ mode: "remote", backend: "local", api_url: "https://mem.example.com/remote-api" }, false).view();
    expect(v.state).toBe("sign_in");
    expect(v.getLink).toEqual({ at: "server", url: "https://mem.example.com/app" });
  });
  test("the app on the home", async () => {
    const v = await signedOut({ mode: "local", api_url: "http://127.0.0.1:14242" }, true).view();
    expect(v.state).toBe("sign_in");
    expect(v.getLink).toEqual({ at: "app" });
  });
  test("signed in: no page", async () => {
    const data = mkdtempSync(join(tmpdir(), "ducter-signin-page-"));
    const run: NmemCall = async (args) => {
      if (args[0] === "--version") return { code: 0, out: "nmem 0.10.126", err: "" };
      if (args.join(" ") === "bridge connections --help") return { code: 0, out: "", err: "" };
      if (args[0] === "status") return { code: 0, out: JSON.stringify({ status: "healthy", mode: "remote", backend: "cloud", api_url: "https://cloud.nowledge.co/remote-api" }), err: "" };
      return { code: 1, out: "", err: "no" };
    };
    const v = await createBridgeLink({ dataDir: data, identity: () => "ducter", home: () => "hel", run, env: { PATH: "" } }).view();
    expect(v.getLink).toBeUndefined();
  });
});
