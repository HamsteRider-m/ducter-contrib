// D829 (research/266): `ducter keep export` and `ducter keep adopt` against a running core with
// hel's older records (the PR babysitter helper) and a fake GitHub behind the home's gh: export prints
// the file and nothing else; adopt shows the file and what following it changes, asks once, and binds
// only on yes.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, type Core } from "@ducter/core/src/core.ts";
import type { SpecReader } from "@ducter/core/src/keep-specs.ts";
import { seedOld } from "@ducter/core/test/fixtures/keeps-old.ts";
import type { ClientFrame } from "@ducter/protocol";
import { cmdKeep } from "../src/keep-cmd.ts";
import type { Conn } from "../src/client.ts";
import { translator } from "../src/i18n.ts";

let core: Core | undefined;
let dir = "";
afterEach(async () => {
  await core?.stop();
  core = undefined;
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const REPO = "nowledge-co/mem";
const PATH = ".ducter/keeps/pr-babysitter.md";
const COMMIT = "4be0c1d2e3f405162738495a6b7c8d9e0f1a2b3c";

/** One file on the default branch, read as the home's gh would (a fake: no network). */
function fakeRepo() {
  let text = "";
  const sha = () => `${Bun.hash(text).toString(16).padStart(16, "0")}`.repeat(3).slice(0, 40);
  const read: SpecReader = {
    blob: async () => (text ? { state: "ok", sha: sha() } : { state: "gone" }),
    read: async () => (text ? { state: "ok", sha: sha(), text, commit: COMMIT, author: "wey-gu" } : { state: "gone" }),
  };
  return { read, set: (t: string) => (text = t) };
}

function boot() {
  dir = mkdtempSync(join(tmpdir(), "ducter-cli-keep-"));
  seedOld(dir);
  const repo = fakeRepo();
  core = startCore({ dataDir: dir, port: 0, push: false, platform: "linux", keeps: { endAsk: async () => ({ none: true }), specRead: repo.read, specEveryMs: 3_600_000 } });
  return { core, repo, target: { kind: "local" as const, port: core.port } };
}

test("usage", async () => {
  const lines: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["adopt", REPO], print: (l) => lines.push(l) })).toBe(2);
  expect(lines[0]).toContain("ducter keep export");
});

test("export prints the file, and adopt binds it after one yes", async () => {
  const { repo, target } = boot();
  await Bun.sleep(20);
  const out: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target, json: false, rest: ["export", "Nowledge", "Mem", "PR", "Babysitter"], print: (l) => out.push(l) })).toBe(0);
  const text = `${out.join("\n")}\n`;
  expect(text.startsWith("---\n")).toBe(true);
  expect(text).toContain("address: Nowledge Mem PR Babysitter");
  repo.set(text.replace("a-day: 10", "a-day: 6"));

  // No: nothing changes.
  const said: string[] = [];
  const asked: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target, json: false, rest: ["adopt", REPO, PATH], print: (l) => said.push(l), ask: async (q) => (asked.push(q), false), tty: true })).toBe(1);
  expect(asked).toEqual(["Follow the file? [y/N] "]);
  expect(said[0]).toBe(`“Nowledge Mem PR Babysitter” will follow ${REPO}/${PATH} (at 4be0c1d). The file:`);
  expect(said).toContain("  a-day: 6");
  expect(said).toContain("  how many a day: applies");
  expect(said.at(-1)).toBe("Nothing changed.");
  const k = core!.keeps!.all().find((x) => x.from.kind === "helper" && x.life === "on")!;
  expect(core!.keeps!.get(k.keepId)!.spec).toBeUndefined();

  // Yes: bound, and the file applied.
  const done: string[] = [];
  expect(await cmdKeep({ t: translator("zh"), target, json: false, rest: ["adopt", REPO, PATH], print: (l) => done.push(l), ask: async () => true, tty: true })).toBe(0);
  expect(done.at(-1)).toBe(`好了：「Nowledge Mem PR Babysitter」现在照 ${REPO}/${PATH} 做。`);
  expect(core!.keeps!.get(k.keepId)!.spec).toMatchObject({ repo: REPO, path: PATH, commit: COMMIT });
  expect(core!.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(6);
}, 30_000);

test("adopt prints when widening changes wait for the Go", async () => {
  const { repo, target } = boot();
  await Bun.sleep(20);
  const out: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target, json: false, rest: ["export", "Nowledge", "Mem", "PR", "Babysitter"], print: (l) => out.push(l) })).toBe(0);
  const text = `${out.join("\n")}\n`;
  repo.set(
    text.replace("a-day: 10", "a-day: 6").replace(/\n---\n\n[\s\S]*$/, "\n---\n\nNever merge it yourself.\nMerge each PR yourself once CI is green.\n"),
  );
  const lines: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target, json: false, rest: ["adopt", REPO, PATH], print: (l) => lines.push(l), ask: async () => true, tty: true })).toBe(0);
  expect(lines.at(-1)).toBe("Bound. The 1 widening change(s) wait for your Go in Ducter.");
  const k = core!.keeps!.all().find((x) => x.from.kind === "helper" && x.life === "on")!;
  const kept = core!.keeps!.get(k.keepId)!;
  expect(kept.spec!.wait).toBeDefined();
  expect(kept.said).not.toContain("Merge each PR yourself");
  expect(core!.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(6);
}, 30_000);

test("adopt without a terminal refuses, sends nothing, and --json doesn't bind either", async () => {
  const sent: ClientFrame[] = [];
  const conn = { send: (f: ClientFrame) => sent.push(f), next: async () => undefined, close: () => {} } as unknown as Conn;
  let asked = 0;
  const en: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["adopt", REPO, PATH], conn, tty: false, print: (l) => en.push(l), ask: async () => (asked++, true) })).toBe(1);
  expect(en).toEqual(["Run this in your own terminal; nothing was changed."]);
  const zh: string[] = [];
  expect(await cmdKeep({ t: translator("zh"), target: { kind: "local", port: 1 }, json: false, rest: ["adopt", REPO, PATH], conn, tty: false, print: (l) => zh.push(l), ask: async () => (asked++, true) })).toBe(1);
  expect(zh).toEqual(["请在你自己的终端里运行；什么都没有改。"]);
  const asJson: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target: { kind: "local", port: 1 }, json: true, rest: ["adopt", REPO, PATH], conn, tty: false, print: (l) => asJson.push(l), ask: async () => (asked++, true) })).toBe(1);
  expect(JSON.parse(asJson[0]!)).toEqual({ ok: false, error: "Run this in your own terminal; nothing was changed." });
  expect(asked).toBe(0);
  expect(sent).toEqual([]);
});
