// D-PENDING (research/257 #3): an update keeps the previous version of a plugin, pinned by its
// commit and content hash, inert; 回到上一个版本 / Go back to the previous version swaps it back
// atomically and keeps the person's imported history and settings. One previous version per
// plugin; removal removes both versions (never the history it brought in); old ones are pruned.
//
// The reader is faked at the sandbox boundary, as in import-plugins.test.ts: the ledger, the
// folders, the consent and the one import service are real.
import { expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PEBBLE_TOKENS, THEME_FORMAT } from "@ducter/protocol/src/theme.ts";
import { PLUGIN_FORMAT_V2 } from "@ducter/protocol/src/plugins.ts";
import { createImportSources } from "../src/imports/sources.ts";
import { contentHash, createPluginRuntime, type GitExec } from "../src/imports/plugins.ts";
import { createRepositories } from "../src/imports/repos.ts";
import { importedTaskId } from "../src/imports/service.ts";
import { readInstalledLedger } from "../src/plugins/ledger.ts";
import { previousDir } from "../src/plugins/previous.ts";
import { createThemeRuntime } from "../src/plugins/theme.ts";
import { openLog } from "../src/log.ts";
import { createRegistry } from "../src/registry.ts";
import { tempDir } from "./helpers.ts";
import { makePluginRepo } from "./helpers-repo.ts";

const fixture = join(import.meta.dir, "fixtures/plugin");
const NOW = Date.parse("2026-12-01T10:00:00Z");
const stream = () =>
  [
    JSON.stringify({ t: "source", format: "ducter-import/1", app: "Fixture Notes", account: "x", reader: "x", readerVersion: "0" }),
    JSON.stringify({ t: "thread", id: "FX-1", title: "Replaying the WAL with a torn tail", repo: "acme/hawdb", createdAt: "2026-10-02T03:11:00Z", updatedAt: "2026-10-02T03:14:00Z" }),
    JSON.stringify({ t: "msg", thread: "FX-1", id: "m1", role: "user", text: "The last WAL page was only half written.", at: "2026-10-02T03:11:00Z" }),
    JSON.stringify({ t: "end", threads: 1, messages: 1 }),
  ].join("\n") + "\n";

function importerSetup() {
  const t = tempDir();
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock: { now: () => NOW, setTimeout: () => 0, clearTimeout: () => {} } });
  const tasks = createRegistry(log, { now: () => NOW, setTimeout: () => 0, clearTimeout: () => {} });
  const holder = { out: stream(), code: 0, stderr: "" };
  const runtime = createPluginRuntime({
    dataDir: t.dir,
    now: () => NOW,
    curated: [],
    sandbox: async () => ({ code: holder.code, stdout: holder.out, stderr: holder.stderr }),
  });
  const official = makePluginRepo(join(t.dir, "official-repo"), [{ from: fixture }]);
  const sources = createImportSources({ log, tasks, dataDir: t.dir, persona: "default", now: () => NOW, zone: () => "UTC", plugins: runtime, officialUrl: official.root, lookMs: 0 });
  return { ...t, log, tasks, runtime, holder, sources, official };
}

const row = (s: ReturnType<typeof importerSetup>) => s.sources.view().sources.find((x) => x.id === "fixture-reader")!;

test("an update keeps the previous version, pinned and inert; a failed first run says so; going back keeps history and consent", async () => {
  const s = importerSetup();
  await s.sources.look(true);
  expect((await s.sources.install("official", "fixture-reader")).ok).toBe(true);
  expect((await s.sources.accept("fixture-reader")).ok).toBe(true);
  const v1 = readInstalledLedger(s.dir)["fixture-reader"]!;
  expect(v1.version).toBe("0.1.0");
  expect(row(s).previous).toBeUndefined();

  // The repository's next version.
  makePluginRepo(s.official.root, [{ from: fixture, version: "0.2.0" }], "bbbb2222");
  await s.sources.look(true);
  const u = await s.sources.update("fixture-reader");
  expect(u.ok).toBe(true);

  // The previous version is kept as it was: its folder hashes to its pin, out of the live folder.
  const after = readInstalledLedger(s.dir)["fixture-reader"]!;
  expect(after.version).toBe("0.2.0");
  expect(after.previous).toMatchObject({ version: "0.1.0", commit: "aaaa1111", hash: v1.hash });
  const kept = previousDir(s.dir, "fixture-reader");
  expect(contentHash(kept)).toBe(v1.hash);
  expect(after.dir).not.toBe(kept);
  // Inert: the live entry is the new version; nothing reads the kept folder.
  expect(s.runtime.get("fixture-reader")!.manifest!.version).toBe("0.2.0");
  expect(s.runtime.list().map((e) => e.record.id)).toEqual(["fixture-reader"]);
  expect(row(s)).toMatchObject({ previous: { version: "0.1.0" }, consented: true });
  expect(row(s).firstRunFailed).toBeUndefined();

  // The new version's first run fails: the row says so once, with the way back.
  s.holder.out = "";
  s.holder.code = 1;
  s.holder.stderr = "TypeError: cannot read the new store";
  const bad = await s.sources.run("fixture-reader");
  expect(bad.ok).toBe(false);
  expect(row(s)).toMatchObject({ firstRunFailed: true, previous: { version: "0.1.0" } });

  // Go back: atomically the old folder, its pin, the consent; the conversations stay.
  const back = await s.sources.rollback("fixture-reader");
  expect(back).toMatchObject({ ok: true, version: "0.1.0", from: "0.2.0" });
  const rolled = readInstalledLedger(s.dir)["fixture-reader"]!;
  expect(rolled).toMatchObject({ version: "0.1.0", commit: "aaaa1111", hash: v1.hash });
  expect(rolled.previous).toBeUndefined();
  expect(contentHash(rolled.dir)).toBe(v1.hash);
  expect(existsSync(kept)).toBe(false);
  const r = row(s);
  expect(r).toMatchObject({ consented: true, imported: 1 });
  expect(r.firstRunFailed).toBeUndefined();
  expect(r.previous).toBeUndefined();
  // The newer version is still on offer: the person decides when to try it again.
  expect(r.update).toMatchObject({ version: "0.2.0" });
  // It runs again, with no new consent asked.
  s.holder.out = stream();
  s.holder.code = 0;
  s.holder.stderr = "";
  expect((await s.sources.run("fixture-reader")).ok).toBe(true);
  s.cleanup();
});

test("one previous version per plugin; removal removes both folders but never the history it brought in", async () => {
  const s = importerSetup();
  await s.sources.look(true);
  await s.sources.install("official", "fixture-reader");
  expect((await s.sources.accept("fixture-reader")).ok).toBe(true);
  for (const [v, c] of [["0.2.0", "bbbb2222"], ["0.3.0", "cccc3333"]] as const) {
    makePluginRepo(s.official.root, [{ from: fixture, version: v }], c);
    await s.sources.look(true);
    expect((await s.sources.update("fixture-reader")).ok).toBe(true);
  }
  const rec = readInstalledLedger(s.dir)["fixture-reader"]!;
  expect(rec.version).toBe("0.3.0");
  // Only the one before is kept; 0.1.0 is pruned.
  expect(rec.previous?.version).toBe("0.2.0");
  expect(readdirSync(join(s.dir, "plugins", ".previous"))).toEqual(["fixture-reader"]);

  const tid = importedTaskId("Fixture Notes", "fixture-reader", "FX-1");
  expect(s.sources.remove("fixture-reader").ok).toBe(true);
  expect(existsSync(rec.dir)).toBe(false);
  expect(existsSync(previousDir(s.dir, "fixture-reader"))).toBe(false);
  // The conversations are hidden with it, never deleted: the Log still has them.
  expect(s.log.read({ stream: `task:${tid}`, kinds: ["task_open"] })).toHaveLength(1);
  s.cleanup();
});

test("a kept version whose files changed is refused, and the live version is left as it is", async () => {
  const s = importerSetup();
  await s.sources.look(true);
  await s.sources.install("official", "fixture-reader");
  makePluginRepo(s.official.root, [{ from: fixture, version: "0.2.0" }], "bbbb2222");
  await s.sources.look(true);
  await s.sources.update("fixture-reader");
  writeFileSync(join(previousDir(s.dir, "fixture-reader"), "main.ts"), "// changed after it was kept\n");
  const r = await s.sources.rollback("fixture-reader");
  expect(r).toMatchObject({ ok: false, error: "hash_mismatch" });
  expect(readInstalledLedger(s.dir)["fixture-reader"]!.version).toBe("0.2.0");
  expect(s.runtime.get("fixture-reader")!.manifest!.version).toBe("0.2.0");
  // Nothing to go back to is a plain no.
  const none = importerSetup();
  await none.sources.look(true);
  await none.sources.install("official", "fixture-reader");
  expect(await none.sources.rollback("fixture-reader")).toMatchObject({ ok: false, error: "no_previous" });
  none.cleanup();
  s.cleanup();
});

test("a git update keeps the previous too, and going back restores the consent a wider update took away", async () => {
  const t = tempDir();
  const state = { commit: "aaaa1111", reads: ["./threads.json"], version: "0.1.0" };
  const git: GitExec = async (args) => {
    if (args[0] === "clone") {
      const dest = args[args.length - 1]!;
      mkdirSync(dest, { recursive: true });
      for (const f of ["main.ts", "threads.json"]) writeFileSync(join(dest, f), readFileSync(join(fixture, f)));
      const m = JSON.parse(readFileSync(join(fixture, "ducter-plugin.json"), "utf8")) as Record<string, unknown>;
      writeFileSync(join(dest, "ducter-plugin.json"), JSON.stringify({ ...m, version: state.version, reads: state.reads }, null, 2));
      return { code: 0, stdout: "", stderr: "" };
    }
    if (args[0] === "rev-parse") return { code: 0, stdout: `${state.commit}\n`, stderr: "" };
    if (args[0] === "ls-remote") return { code: 0, stdout: `${state.commit}\tHEAD\n`, stderr: "" };
    return { code: 0, stdout: "", stderr: "" };
  };
  const rt = createPluginRuntime({ dataDir: t.dir, now: () => NOW, git, curated: [] });
  expect((await rt.install("https://example.test/fixture.git")).ok).toBe(true);
  rt.consent("fixture-reader", ["./threads.json"]);
  state.commit = "bbbb2222";
  state.version = "0.2.0";
  state.reads = ["./threads.json", "~/Library/Notes/**/*.sqlite*"];
  const u = await rt.update("fixture-reader");
  expect(u).toMatchObject({ ok: true, needsConsent: true });
  expect(rt.consented("fixture-reader", ["./threads.json"])).toBe(false);
  expect(rt.get("fixture-reader")!.record.previous).toMatchObject({ version: "0.1.0", commit: "aaaa1111" });
  const back = rt.rollback("fixture-reader");
  expect(back).toMatchObject({ ok: true, version: "0.1.0", from: "0.2.0" });
  expect(rt.consented("fixture-reader", ["./threads.json"])).toBe(true);
  expect(rt.get("fixture-reader")!.manifest!.reads).toEqual(["./threads.json"]);
  t.cleanup();
});

// --- looks ---------------------------------------------------------------------------------

function writeLook(dir: string, version: string, line: string) {
  mkdirSync(dir, { recursive: true });
  const m = { format: PLUGIN_FORMAT_V2, id: "midnight", kind: "theme", version, name: { en: "Midnight", zh: "午夜" }, author: { name: "Ducter" }, ducter: "^0.1", theme: { file: "theme.json" }, permissions: {} };
  writeFileSync(join(dir, "ducter-plugin.json"), `${JSON.stringify(m, null, 2)}\n`);
  const tokens = { light: { ...PEBBLE_TOKENS.light, line }, dark: { ...PEBBLE_TOKENS.dark } };
  writeFileSync(join(dir, "theme.json"), `${JSON.stringify({ format: THEME_FORMAT, name: { en: "Midnight", zh: "午夜" }, tokens }, null, 2)}\n`);
}

function lookRepo(root: string, version: string, line: string, commit: string) {
  const dir = join(root, "plugins", "midnight");
  writeLook(dir, version, line);
  const entry = { id: "midnight", path: "plugins/midnight", version, commit, hash: contentHash(dir), kind: "theme" };
  writeFileSync(join(root, "index.json"), JSON.stringify({ format: "ducter-plugins/1", plugins: [entry] }, null, 2));
}

test("a look keeps its previous version; going back re-wears its old tokens under the same id, consent kept", async () => {
  const t = tempDir();
  const root = join(t.dir, "official");
  lookRepo(root, "0.1.0", "#C2410C", "aaaa1111");
  const plugins = createPluginRuntime({ dataDir: t.dir, now: () => NOW, curated: [] });
  const themes = createThemeRuntime({ dataDir: t.dir, now: () => NOW });
  const repos = createRepositories({ dataDir: t.dir, plugins, theme: themes, officialUrl: root, now: () => NOW, lookMs: 0 });
  await repos.look(true);
  expect(await repos.installTheme("official", "midnight")).toMatchObject({ ok: true });
  themes.consent("midnight");
  themes.activate("midnight");
  const first = readInstalledLedger(t.dir).midnight!;

  lookRepo(root, "0.2.0", "#0E7490", "bbbb2222");
  await repos.look(true);
  expect(repos.snapshot().lookUpdates).toEqual({ midnight: "0.2.0" });
  expect((await repos.installTheme("official", "midnight")).ok).toBe(true);
  expect(themes.activeTokens()?.light.line).toBe("#0E7490");
  expect(themes.view().themes[0]).toMatchObject({ version: "0.2.0", previous: { version: "0.1.0" }, active: true });
  expect(contentHash(previousDir(t.dir, "midnight"))).toBe(first.hash);

  const back = themes.rollback("midnight");
  expect(back).toMatchObject({ ok: true, version: "0.1.0", from: "0.2.0" });
  // The same look stays worn: only its tokens move back (no Pebble in between).
  expect(themes.activeId()).toBe("midnight");
  expect(themes.activeTokens()?.light.line).toBe("#C2410C");
  expect(themes.view().themes[0]).toMatchObject({ version: "0.1.0", consented: true, active: true });
  expect(themes.view().themes[0]!.previous).toBeUndefined();
  // The newer version is offered again.
  await repos.look(true);
  expect(repos.snapshot().lookUpdates).toEqual({ midnight: "0.2.0" });

  // Removing the look removes both versions.
  lookRepo(root, "0.2.0", "#0E7490", "bbbb2222");
  await repos.installTheme("official", "midnight");
  expect(existsSync(previousDir(t.dir, "midnight"))).toBe(true);
  expect(themes.remove("midnight").ok).toBe(true);
  expect(existsSync(previousDir(t.dir, "midnight"))).toBe(false);
  expect(existsSync(join(t.dir, "plugins", "midnight"))).toBe(false);
  t.cleanup();
});

test("a kept folder no record points at is pruned when Ducter starts", () => {
  const t = tempDir();
  const stray = previousDir(t.dir, "gone-reader");
  mkdirSync(stray, { recursive: true });
  writeFileSync(join(stray, "main.ts"), "// left behind\n");
  createPluginRuntime({ dataDir: t.dir, now: () => NOW, curated: [] });
  expect(existsSync(stray)).toBe(false);
  t.cleanup();
});
