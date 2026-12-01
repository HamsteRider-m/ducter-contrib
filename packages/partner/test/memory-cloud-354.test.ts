// D-PENDING (issue #354, part A): a Nowledge Mem Cloud store (nmem 0.10.126) has no supersede,
// archive or forget route (an empty-bodied 404). Correcting a memory there edits it in place so
// exactly one memory holds the new words; forgetting deletes it when the store can, else says
// plainly the store can't yet; a copy that can't be taken back is said and logged; a local store
// is unchanged. Over a FAKE nmem with its own little store (never the user's real Mem).
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createNmemClient, memSaid, noRoute } from "../src/memory.ts";

type Store = { mode: "cloud" | "local"; mems: Record<string, { title: string }>; n: number; deleteFails?: boolean; noDelete?: boolean };

function fakeNmem(store: Store) {
  const dir = mkdtempSync(join(tmpdir(), "ducter-mem354-"));
  writeFileSync(join(dir, "store.json"), JSON.stringify(store));
  const bin = join(dir, "nmem");
  // Mem Cloud's own answers, quoted in the issue: a missing route is an empty 404; a missing memory says so.
  writeFileSync(
    bin,
    `#!${process.execPath}
const fs = require("fs");
const dir = ${JSON.stringify(dir)};
const a = process.argv.slice(2);
fs.appendFileSync(dir + "/calls", a.join(" ") + "\\n");
const st = JSON.parse(fs.readFileSync(dir + "/store.json", "utf8"));
const save = () => fs.writeFileSync(dir + "/store.json", JSON.stringify(st));
const verb = a[2];
const id = a.at(-1);
const noRoute = (v) => { process.stderr.write("Error: /memories/" + id + "/" + v + " returned 404: \\n"); process.exit(1); };
const notFound = () => { process.stderr.write("Error: 404: Memory not found (Request ID: req-1)\\n"); process.exit(1); };
const title = () => a.find((x) => x.startsWith("--title=")).slice(8);
if (verb === "add") { const nid = "new" + ++st.n; st.mems[nid] = { title: title() }; save(); console.log(JSON.stringify({ id: nid })); }
else if (verb === "supersede") { if (st.mode === "cloud") noRoute("supersede"); const [old] = a.slice(-2); if (!st.mems[old]) notFound(); delete st.mems[old]; save(); console.log("{}"); }
else if (verb === "archive" || verb === "forget") { if (st.mode === "cloud") noRoute(verb); if (!st.mems[id]) notFound(); delete st.mems[id]; save(); console.log("{}"); }
else if (verb === "update") { if (!st.mems[id]) notFound(); st.mems[id].title = title(); save(); console.log("{}"); }
else if (verb === "delete") {
  if (a.includes("--help")) {
    if (st.noDelete) { process.stderr.write("Error: No such command 'delete'.\\n"); process.exit(2); }
    console.log("Usage: nmem m delete [OPTIONS] MEMORY_ID\\n\\n  Delete a memory.\\n\\nOptions:\\n  -f, --force  Skip the confirmation");
  } else {
    if (st.deleteFails) { process.stderr.write("Error: delete refused for " + id + " (key nmem_ck_notarealkeyatall0)\\n"); process.exit(1); }
    if (!st.mems[id]) notFound(); delete st.mems[id]; save(); console.log("{}");
  }
}
else console.log("{}");
`,
  );
  chmodSync(bin, 0o755);
  return {
    bin,
    store: (): Store => JSON.parse(readFileSync(join(dir, "store.json"), "utf8")),
    calls: (): string[] => {
      try {
        return readFileSync(join(dir, "calls"), "utf8").trim().split("\n");
      } catch {
        return [];
      }
    },
  };
}

let warns: string[] = [];
const warn = console.warn;
beforeEach(() => {
  warns = [];
  console.warn = (...a: unknown[]) => void warns.push(a.map(String).join(" "));
});
afterEach(() => {
  console.warn = warn;
});

const P = { persona: "p1" };

describe("a store without supersede, archive or forget (Mem Cloud)", () => {
  test("noRoute tells a missing route from a missing memory", () => {
    expect(noRoute("Error: /memories/abc/supersede returned 404: \n")).toBe(true);
    expect(noRoute('{"error": "/memories/abc/archive returned 404: "}')).toBe(true);
    expect(noRoute('{"error": "unsupported_on_backend", "verb": "supersede", "backend": "cloud"}')).toBe(true);
    expect(noRoute("Error: 404: Memory not found (Request ID: r1)")).toBe(false);
    expect(noRoute("Error: /memories/abc returned 404: Memory not found")).toBe(false);
    expect(noRoute("connection refused")).toBe(false);
  });

  test("Edit: the supersede's empty 404 corrects the memory in place, the new copy is deleted, one memory is left", async () => {
    const f = fakeNmem({ mode: "cloud", mems: { "codex-1": { title: "Deploy on Fridays is fine" } }, n: 0 });
    const c = createNmemClient({ bin: f.bin });
    const r = await c.replace!("codex-1", "Avoid Friday deploys", P, "preference");
    expect(r).toEqual({ ok: true, id: "codex-1" });
    expect(f.store().mems).toEqual({ "codex-1": { title: "Avoid Friday deploys" } });
    expect(f.calls().some((x) => x.startsWith("--json m delete --force -- new1"))).toBe(true);
    // nmem's own words about the missing route are in the log.
    expect(warns.some((w) => w.includes("nmem m supersede failed") && w.includes("/supersede returned 404"))).toBe(true);

    // The store is remembered: the next correction goes straight to `m update` (no add, no supersede).
    const before = f.calls().length;
    expect(await c.replace!("codex-1", "Releases wait for Monday", P)).toEqual({ ok: true, id: "codex-1" });
    const next = f.calls().slice(before);
    expect(next.length).toBe(1);
    expect(next[0]).toStartWith("--json m update --title=Releases wait for Monday");
    expect(Object.keys(f.store().mems)).toEqual(["codex-1"]);
  });

  test("Edit: a copy that can't be taken back is said (left, changed) and logged in Mem's words, its key hidden", async () => {
    const f = fakeNmem({ mode: "cloud", mems: { "codex-1": { title: "Deploy on Fridays is fine" } }, n: 0, deleteFails: true });
    const r = await createNmemClient({ bin: f.bin }).replace!("codex-1", "Avoid Friday deploys", P);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.left).toBe("new1");
      expect(r.changed).toBe(true);
    }
    // Both copies read the true words; neither still says the wrong thing.
    expect(f.store().mems).toEqual({ "codex-1": { title: "Avoid Friday deploys" }, new1: { title: "Avoid Friday deploys" } });
    const logged = warns.join("\n");
    expect(logged).toContain("nmem m delete failed");
    expect(logged).toContain("nmem m archive failed");
    expect(logged).not.toContain("nmem_ck_notarealkeyatall0");
  });

  test("Forget: the forget's empty 404 deletes the memory (the person asked for it gone); the next goes straight to delete", async () => {
    const f = fakeNmem({ mode: "cloud", mems: { a1: { title: "x" }, a2: { title: "y" } }, n: 0 });
    const c = createNmemClient({ bin: f.bin });
    expect(await c.forget!("a1")).toEqual({ ok: true, id: "a1" });
    expect(f.store().mems).toEqual({ a2: { title: "y" } });
    const before = f.calls().length;
    expect(await c.forget!("a2")).toEqual({ ok: true, id: "a2" });
    expect(f.calls().slice(before)).toEqual(["--json m delete --force -- a2"]);
  });

  test("Forget: a store with neither forget nor delete says so plainly, never 'can't be reached'", async () => {
    const f = fakeNmem({ mode: "cloud", mems: { a1: { title: "x" } }, n: 0, noDelete: true });
    const r = await createNmemClient({ bin: f.bin }).forget!("a1");
    expect(r).toMatchObject({ ok: false, reason: "unsupported" });
    expect(f.store().mems).toEqual({ a1: { title: "x" } });
  });

  test("Undo on a Noted line: no archive route takes the save back by delete", async () => {
    const f = fakeNmem({ mode: "cloud", mems: { n1: { title: "x" } }, n: 0 });
    expect(await createNmemClient({ bin: f.bin }).archive!("n1")).toBe(true);
    expect(f.store().mems).toEqual({});
  });

  test("the partner's 这条不对 (add with replaces) on such a store also leaves one memory", async () => {
    const f = fakeNmem({ mode: "cloud", mems: { "codex-1": { title: "Deploy on Fridays is fine" } }, n: 0 });
    const r = await createNmemClient({ bin: f.bin }).add({ title: "Avoid Friday deploys", content: "Weyl does not deploy on Fridays.", provenance: P, replaces: "codex-1" });
    expect(r).toEqual({ ok: true, id: "codex-1" });
    expect(f.store().mems).toEqual({ "codex-1": { title: "Avoid Friday deploys" } });
  });

  test("a real refusal is not 'can't be reached'; a transport failure still is", async () => {
    const f = fakeNmem({ mode: "local", mems: {}, n: 0 });
    // A memory that isn't there: Mem answered, so it is a refusal.
    expect(await createNmemClient({ bin: f.bin }).forget!("gone")).toMatchObject({ ok: false, reason: "rejected" });
    const dir = mkdtempSync(join(tmpdir(), "ducter-mem354-"));
    const bin = join(dir, "nmem");
    writeFileSync(bin, `#!/bin/sh\necho "Error: connection refused" >&2\nexit 1\n`);
    chmodSync(bin, 0o755);
    expect(await createNmemClient({ bin }).forget!("a1")).toMatchObject({ ok: false, reason: "unavailable" });
  });
});

describe("a local store is unchanged", () => {
  test("Edit: add, then supersede; no update, no delete", async () => {
    const f = fakeNmem({ mode: "local", mems: { "codex-1": { title: "Deploy on Fridays is fine" } }, n: 0 });
    const r = await createNmemClient({ bin: f.bin }).replace!("codex-1", "Avoid Friday deploys", P, "preference");
    expect(r).toEqual({ ok: true, id: "new1" });
    expect(f.store().mems).toEqual({ new1: { title: "Avoid Friday deploys" } });
    expect(f.calls().some((x) => / m (update|delete) /.test(` ${x} `))).toBe(false);
  });

  test("Forget: m forget, no delete", async () => {
    const f = fakeNmem({ mode: "local", mems: { a1: { title: "x" } }, n: 0 });
    expect(await createNmemClient({ bin: f.bin }).forget!("a1")).toEqual({ ok: true, id: "a1" });
    expect(f.calls()).toEqual(["--json m forget --force --reason Forgotten from Ducter's Partner page -- a1"]);
  });

  test("memSaid clips and hides Mem's keys and links", () => {
    const s = memSaid(`boom ${"x".repeat(400)} --api-key nmem_ck_notarealkeyatall0 https://mem.example/connect?key=abc Bearer abcdefghijkl`);
    expect(s.length).toBeLessThanOrEqual(300);
    expect(memSaid("key nmem_ck_notarealkeyatall0 Bearer abcdefghijkl")).toBe("key nmem_… Bearer …");
  });
});
