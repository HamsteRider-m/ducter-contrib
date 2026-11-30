// D-PENDING (research/257 #2): one CLI for every plugin kind. `plugin new importer` scaffolds a
// working reader, `plugin check` checks an importer (and `--stream` runs it in the home's own
// sandbox against a fixture or a folder), `plugin list` shows looks with importers, and every
// install pointer names Settings › Plugins.
import { expect, test } from "bun:test";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PluginRun, SandboxResult } from "@ducter/core/src/imports/sandbox.ts";
import { translator } from "../src/i18n.ts";
import { parseArgs } from "../src/args.ts";
import { cmdPlugin } from "../src/plugin-cmd.ts";
import { tempDir } from "../../core/test/helpers.ts";

const t = translator("en");
const fixture = join(import.meta.dir, "../../core/test/fixtures/plugin");

/** Runs the reader unconfined but with the run's HOME and PATH: the test seam for the sandbox. */
function bare(seen: PluginRun[] = []) {
  return (run: PluginRun): Promise<SandboxResult> =>
    new Promise((res) => {
      seen.push(run);
      const [cmd, ...args] = run.argv;
      execFile(cmd!, args, { cwd: run.dir, env: { ...process.env, ...run.env, HOME: run.home ?? "", TMPDIR: run.tempDir } }, (err, stdout, stderr) => {
        res({ code: err ? 1 : 0, stdout: String(stdout), stderr: String(stderr) });
      });
    });
}

function liveSeatbelt(): boolean {
  if (process.platform !== "darwin") return false;
  try {
    return Bun.spawnSync(["/usr/bin/sandbox-exec", "-p", "(version 1)(allow default)", "/bin/echo", "ok"]).exitCode === 0;
  } catch {
    return false;
  }
}

async function run(dataDir: string, rest: string[], o: { json?: boolean; stream?: string | true; sandbox?: ReturnType<typeof bare>; platform?: NodeJS.Platform } = {}) {
  const out: string[] = [];
  const code = await cmdPlugin({ t, dataDir, json: o.json ?? false, rest, print: (s) => out.push(s), ...(o.stream ? { stream: o.stream } : {}), ...(o.sandbox ? { sandbox: o.sandbox } : {}), ...(o.platform ? { platform: o.platform } : {}) });
  return { code, text: out.join("\n") };
}

test("plugin new importer writes a reader, its manifest, a README, a test and a fixture; check passes it", async () => {
  const d = tempDir();
  const dir = join(d.dir, "acme-notes");
  const made = await run(d.dir, ["new", "importer", dir]);
  expect(made.code).toBe(0);
  expect(made.text).toContain("ducter plugin check");
  for (const f of ["ducter-plugin.json", "main.ts", "README.md", "fixture/.acme-notes/threads.json", "test/acme-notes.test.ts"]) expect(existsSync(join(dir, f))).toBe(true);
  const m = JSON.parse(readFileSync(join(dir, "ducter-plugin.json"), "utf8"));
  expect(m).toMatchObject({ format: "ducter-plugin/1", id: "acme-notes", kind: "importer", emits: "ducter-import/1", run: ["bun", "main.ts"], reads: ["~/.acme-notes/threads.json"] });

  const r = await run(d.dir, ["check", dir], { json: true });
  expect(r.code).toBe(0);
  const j = JSON.parse(r.text);
  expect(j.plugin).toMatchObject({ id: "acme-notes", kind: "importer", format: "ducter-plugin/1" });
  expect(j.checks.map((c: { id: string }) => c.id)).toEqual(["manifest", "run", "icon", "reads", "ducter", "hash"]);
  expect(j.checks.every((c: { ok: boolean }) => c.ok)).toBe(true);
  expect(j.checks.find((c: { id: string }) => c.id === "hash").detail).toMatch(/^[0-9a-f]{64}$/);
  expect(j.summary).toBe("0 things to fix");
  d.cleanup();
});

test("plugin check --stream runs the scaffold in the sandbox seam against its fixture and says what it would bring in", async () => {
  const d = tempDir();
  const dir = join(d.dir, "acme-notes");
  await run(d.dir, ["new", "importer", dir]);
  const seen: PluginRun[] = [];
  const r = await run(d.dir, ["check", dir], { stream: true, sandbox: bare(seen) });
  expect(r.code).toBe(0);
  expect(r.text).toContain("It would bring in 2 conversations, 3 messages.");
  expect(r.text).toContain("Plan the Kyoto trip");
  // The run is the home's: declared reads, `~` is the fixture, no network.
  expect(seen[0]!.home).toBe(realpathSync(join(dir, "fixture")));
  expect(seen[0]!.reads).toEqual(["~/.acme-notes/threads.json"]);
  expect(seen[0]!.network).toBe(false);

  // Against a folder: the folder is the `~` its declarations mean.
  const other = join(d.dir, "elsewhere");
  mkdirSync(join(other, ".acme-notes"), { recursive: true });
  writeFileSync(join(other, ".acme-notes", "threads.json"), JSON.stringify({ threads: [] }));
  const j = await run(d.dir, ["check", dir], { json: true, stream: other, sandbox: bare() });
  expect(j.code).toBe(0);
  expect(JSON.parse(j.text).stream).toMatchObject({ threads: 0, messages: 0 });
  d.cleanup();
});

test("plugin check --stream fails a reader whose stream is not ducter-import/1, at the line", async () => {
  const d = tempDir();
  const dir = join(d.dir, "acme-notes");
  await run(d.dir, ["new", "importer", dir]);
  writeFileSync(join(dir, "main.ts"), 'process.stdout.write(JSON.stringify({ t: "source", format: "ducter-import/1", app: "Acme" }) + "\\nnot json\\n");\n');
  const r = await run(d.dir, ["check", dir], { json: true, stream: true, sandbox: bare() });
  expect(r.code).toBe(1);
  const j = JSON.parse(r.text);
  const s = j.checks.find((c: { id: string }) => c.id === "stream");
  expect(s.ok).toBe(false);
  expect(s.detail).toContain("line 2");
  d.cleanup();
});

test("plugin check --stream exits 3 where no sandbox can run it, and never runs it unconfined", async () => {
  const d = tempDir();
  const dir = join(d.dir, "acme-notes");
  await run(d.dir, ["new", "importer", dir]);
  const r = await run(d.dir, ["check", dir], { json: true, stream: true, platform: "win32" });
  expect(r.code).toBe(3);
  expect(JSON.parse(r.text).checks.find((c: { id: string }) => c.id === "stream").detail).toContain("sandbox_unavailable");
  d.cleanup();
});

test.skipIf(!liveSeatbelt())("plugin check --stream runs the scaffold in the real Seatbelt sandbox", async () => {
  const d = tempDir();
  const dir = join(d.dir, "acme-notes");
  await run(d.dir, ["new", "importer", dir]);
  const r = await run(d.dir, ["check", dir], { json: true, stream: true });
  const j = JSON.parse(r.text);
  expect(j.stream).toMatchObject({ threads: 2, messages: 3 });
  expect(r.code).toBe(0);
  d.cleanup();
});

test("plugin check points at the field: a manifest error exits 2, a missing entry, a big icon or a newer range exit 1", async () => {
  const d = tempDir();
  const dir = join(d.dir, "acme-notes");
  await run(d.dir, ["new", "importer", dir]);
  const file = join(dir, "ducter-plugin.json");
  const base = JSON.parse(readFileSync(file, "utf8"));

  writeFileSync(file, JSON.stringify({ ...base, app: {} }));
  let j = JSON.parse((await run(d.dir, ["check", dir], { json: true })).text);
  expect(j.exit).toBe(2);
  expect(j.checks[0]).toMatchObject({ id: "manifest", ok: false, field: "app.name" });

  writeFileSync(file, JSON.stringify({ ...base, run: ["bun", "reader.ts"] }));
  let r = await run(d.dir, ["check", dir], { json: true });
  expect(r.code).toBe(1);
  j = JSON.parse(r.text);
  expect(j.checks.find((c: { id: string }) => c.id === "run")).toMatchObject({ ok: false, field: "run" });

  writeFileSync(join(dir, "icon.png"), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300 * 1024)]));
  writeFileSync(file, JSON.stringify({ ...base, app: { name: "Acme Notes", icon: "icon.png" } }));
  r = await run(d.dir, ["check", dir], { json: true });
  expect(r.code).toBe(1);
  expect(JSON.parse(r.text).checks.find((c: { id: string }) => c.id === "icon")).toMatchObject({ ok: false, field: "app.icon" });

  writeFileSync(file, JSON.stringify({ ...base, ducter: ">=99.0" }));
  r = await run(d.dir, ["check", dir], { json: true });
  expect(r.code).toBe(1);
  expect(JSON.parse(r.text).checks.find((c: { id: string }) => c.id === "ducter")).toMatchObject({ ok: false, field: "ducter" });

  // Text output names the field too.
  const text = (await run(d.dir, ["check", dir])).text;
  expect(text).toContain("ducter");
  expect(text).toContain("fail");
  d.cleanup();
});

test("an importer has one manifest: a ducter-plugin/2 importer is refused at its format by check and by add", async () => {
  const d = tempDir();
  const dir = join(d.dir, "v2");
  mkdirSync(dir);
  writeFileSync(join(dir, "ducter-plugin.json"), JSON.stringify({ format: "ducter-plugin/2", id: "acme-two", kind: "importer", version: "0.1.0", name: { en: "Acme" }, author: { name: "A" }, ducter: "^0.1", importer: { run: ["bun", "main.ts"], emits: "ducter-import/1" }, permissions: { files: { read: ["./a.json"] } } }));
  const c = await run(d.dir, ["check", dir], { json: true });
  expect(c.code).toBe(2);
  expect(JSON.parse(c.text).checks[0]).toMatchObject({ id: "manifest", ok: false, field: "format" });
  const a = await run(d.dir, ["add", dir]);
  expect(a.code).toBe(1);
  expect(a.text).toContain("ducter-plugin/1");
  d.cleanup();
});

test("plugin list shows the look in use, installed looks and importers, each with its state", async () => {
  const d = tempDir();
  const empty = await run(d.dir, ["list"]);
  expect(empty.code).toBe(0);
  expect(empty.text).toContain("Nothing is installed yet. The look in use is Pebble.");

  const look = join(d.dir, "calm");
  await run(d.dir, ["new", "theme", look]);
  expect((await run(d.dir, ["add", look])).code).toBe(0);
  const reader = join(d.dir, "reader");
  mkdirSync(reader);
  await Bun.$`cp -R ${fixture}/. ${reader}`.quiet();
  expect((await run(d.dir, ["add", reader])).code).toBe(0);

  const text = (await run(d.dir, ["list"])).text;
  expect(text).toContain("The look in use is Pebble.");
  expect(text).toContain("Looks");
  expect(text).toMatch(/calm\s+My theme\s+0\.1\.0\s+installed/);
  expect(text).toContain("Importers");
  expect(text).toContain("fixture-reader");

  const j = JSON.parse((await run(d.dir, ["list"], { json: true })).text);
  expect(j.look).toBe("pebble");
  expect(j.plugins.map((p: { id: string; kind: string }) => `${p.kind}:${p.id}`).sort()).toEqual(["importer:fixture-reader", "theme:calm"]);
  d.cleanup();
});

test("every install pointer in the CLI names Settings › Plugins, never Import, in both languages", () => {
  const keys = ["help.plugin", "plugin.usage", "plugin.source.count", "plugin.added.consent", "plugin.updated.consent", "plugin.theme.added"];
  for (const lang of ["en", "zh"] as const) {
    const tr = translator(lang);
    for (const k of keys) {
      const s = tr(k as never, { n: "2", name: "Calm" } as never);
      expect(s).not.toContain("Settings › Import");
      expect(s).not.toContain("设置 › 导入");
    }
    const consent = tr("plugin.added.consent" as never);
    expect(consent).toContain(lang === "en" ? "Settings › Plugins" : "设置 › 插件");
  }
});

test("the CLI parses `ducter plugin check <dir> --stream [<folder>]`", () => {
  const a = parseArgs(["plugin", "check", "./x", "--stream"]);
  expect(a.ok && a.args.stream).toBe(true);
  const b = parseArgs(["plugin", "check", "./x", "--stream", "/tmp/home"]);
  expect(b.ok && b.args.stream).toBe("/tmp/home");
  expect(b.ok && b.args.rest).toEqual(["check", "./x"]);
});
