// D668 (private research, 2026-11-28 §3.5, §3.6): `ducter plugin add|list|remove|update`.
//
// The CLI is where the word "plugin" lives. It installs a reader or a look at a pinned commit and
// content hash, never runs an installed reader, and leaves the Log to the import service. Both
// appear in Settings › 插件 / Plugins; `add` only says that consent is owed there. `new`, `check`
// and `list` cover every kind (D740, research/257 #2).
// `remove` removes the folder and ledger, hides what it brought in (the same import_removed the
// pane writes), and forgets the consent so adding it again asks once more.
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { openLog } from "@ducter/core/src/log.ts";
import { createRegistry } from "@ducter/core/src/registry.ts";
import { createPluginRuntime, gitRunner, looksGit, splitRef, type PluginAnswer, type PluginEntry, type PluginRuntime } from "@ducter/core/src/imports/plugins.ts";
import { createRepositories, type RepositoryRuntime } from "@ducter/core/src/imports/repos.ts";
import { createAgentPlugins, type AgentPluginRuntime } from "@ducter/core/src/plugins/agent.ts";
import { createThemeRuntime, type ThemeRuntime } from "@ducter/core/src/plugins/theme.ts";
import { readManifest } from "@ducter/core/src/plugins/manifest.ts";
import { IMPORTS_FILE, keepSourceConsent } from "@ducter/core/src/imports/sources.ts";
import { newImporter, newTheme } from "./plugin-new.ts";
import { checkPlugin } from "./plugin-check.ts";
import type { ReaderRunOptions } from "@ducter/core/src/imports/plugins.ts";
import type { ThemeEntry } from "@ducter/core/src/plugins/theme.ts";
import { cmdPluginDev } from "./plugin-dev.ts";
import type { T } from "./i18n.ts";

export interface PluginCmdCtx {
  t: T;
  dataDir: string;
  json: boolean;
  /** The words after `plugin`: `add <url>`, `list`, `remove <id>`, `update <id>`. */
  rest: string[];
  print?: (s: string) => void;
  /** Injected in tests: the runtime (git, sandbox, curated list). */
  runtime?: PluginRuntime;
  /** Injected in tests: the theme runtime (git seam). */
  themes?: ThemeRuntime;
  /** Injected in tests: the repositories (official URL, git, the person's ledger). */
  repositories?: RepositoryRuntime;
  /** `check --stream [<folder>]`: true runs against the plugin's fixture/, a string is the folder. */
  stream?: string | true;
  /** Injected in tests: the sandbox runner and platform `check --stream` uses. */
  sandbox?: ReaderRunOptions["sandbox"];
  platform?: NodeJS.Platform;
  /** D741: `plugin dev` talks to this computer's home on this port; `--stop`; Ctrl+C in tests. */
  port?: number;
  stop?: boolean;
  interrupt?: Promise<void>;
}

const short = (s: string | undefined, n = 8) => (s ? s.slice(0, n) : "");

function makeRuntime(c: PluginCmdCtx): PluginRuntime {
  return c.runtime ?? createPluginRuntime({ dataDir: c.dataDir });
}

function makeThemeRuntime(c: PluginCmdCtx): ThemeRuntime {
  return c.themes ?? createThemeRuntime({ dataDir: c.dataDir });
}

function makeAgents(c: PluginCmdCtx): AgentPluginRuntime {
  return createAgentPlugins({ dataDir: c.dataDir });
}

function makeRepositories(c: PluginCmdCtx, runtime: PluginRuntime, themes: ThemeRuntime): RepositoryRuntime {
  return c.repositories ?? createRepositories({ dataDir: c.dataDir, plugins: runtime, theme: themes });
}

function state(t: T, e: PluginEntry): string {
  if (e.problem === "needs_newer") return t("plugin.state.needsNewer");
  if (e.problem === "broken") return t("plugin.state.broken");
  if (e.problem === "hash_mismatch") return t("plugin.state.hashMismatch");
  if (e.update) return t("plugin.state.update", { version: e.update.version ?? short(e.update.commit) });
  return e.reviewed ? t("plugin.state.reviewed") : t("plugin.state.unreviewed");
}

function lookState(t: T, e: ThemeEntry, active: string): string {
  if (e.problem === "needs_newer") return t("plugin.state.needsNewer");
  if (e.problem === "broken") return t("plugin.state.broken");
  if (e.problem === "hash_mismatch") return t("plugin.state.hashMismatch");
  if (e.problem === "contrast") return t("plugin.state.contrast");
  return e.record.id === active ? t("plugin.state.inUse") : t("plugin.state.installed");
}

function answerLine(t: T, a: PluginAnswer): string {
  if (!a.ok) return t("plugin.error", { code: a.error ?? "failed", detail: a.detail ?? "" });
  const facts = [a.app ?? a.id ?? "", a.version ?? ""].filter(Boolean).join(" ");
  return t("plugin.added", { facts, commit: short(a.commit) || "-", hash: short(a.hash) || "-" });
}

function forgetSource(dataDir: string, id: string): void {
  const file = join(dataDir, IMPORTS_FILE);
  if (!existsSync(file)) return;
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as { sources?: Record<string, unknown> };
    if (!raw?.sources || !(id in raw.sources)) return;
    delete raw.sources[id];
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(raw, null, 2)}\n`, { mode: 0o600 });
    renameSync(tmp, file);
  } catch {
    /* the pane's own state is small; a missing consent just asks again */
  }
}

/** Hides what the source brought in, the same event the pane's 删掉这个来源 writes. */
function hideImported(dataDir: string, app: string, account: string): number {
  const db = join(dataDir, "ducter.db");
  if (!existsSync(db)) return 0;
  const log = openLog({ path: db, persona: "default" });
  try {
    const tasks = createRegistry(log);
    const n = tasks.list().filter((c) => c.imported?.app === app && c.imported?.account === account).length;
    log.append({ stream: "system", origin: "import", kind: "import_removed", body: { app, at: new Date().toISOString(), threads: n } });
    return n;
  } finally {
    log.close();
  }
}

export async function cmdPlugin(c: PluginCmdCtx): Promise<number> {
  const print = c.print ?? ((s: string) => console.log(s));
  const t = c.t;
  const [what, value, third] = c.rest;
  const runtime = makeRuntime(c);
  const themes = makeThemeRuntime(c);

  if (!what || what === "help") {
    print(t("plugin.usage"));
    print(t("plugin.usage.rollback"));
    return what ? 0 : 2;
  }

  // D741 (research/257 #4): wear a local look on this computer's home, live on every save.
  if (what === "dev") return cmdPluginDev({ t, dataDir: c.dataDir, json: c.json, port: c.port ?? Number(process.env.DUCTER_PORT || 7777), print, lang: t.lang, ...(value ? { dir: value } : {}), ...(c.stop ? { stop: true } : {}), ...(c.interrupt ? { interrupt: c.interrupt } : {}) });

  // D670: a plugin repository is a source. `source add|list|remove`; the official repository
  // is always there and can't be removed. Nothing is installed or run here.
  if (what === "source") {
    const repos = makeRepositories(c, runtime, themes);
    const sub = value ?? "list";
    if (sub === "list") {
      const all = repos.list();
      if (c.json) {
        print(JSON.stringify({ ok: true, repositories: all }, null, 2));
        return 0;
      }
      for (const r of all) print(t("plugin.source.row", { id: r.id, url: r.url, official: r.official ? t("plugin.source.official") : "" }));
      return 0;
    }
    if (sub === "add") {
      if (!third) {
        print(t("plugin.source.usage"));
        return 2;
      }
      const r = repos.add(third);
      if (c.json) print(JSON.stringify(r, null, 2));
      else if (r.ok) print(t("plugin.source.added", { url: r.url ?? third }));
      else print(t("plugin.error", { code: r.error ?? "failed", detail: r.detail ?? "" }));
      return r.ok ? 0 : 1;
    }
    if (sub === "remove") {
      if (!third) {
        print(t("plugin.source.usage"));
        return 2;
      }
      const all = repos.list();
      const id = all.find((r) => r.id === third || r.url === third)?.id ?? third;
      const r = repos.remove(id);
      if (c.json) print(JSON.stringify(r, null, 2));
      else if (r.ok) print(t("plugin.source.removed", { id }));
      else print(t("plugin.error", { code: r.error ?? "failed", detail: "" }));
      return r.ok ? 0 : 1;
    }
    print(t("plugin.source.usage"));
    return 2;
  }

  if (what === "list") {
    // Every kind: the look in use, the installed looks, then the importers.
    const entries = runtime.list();
    const looks = themes.list();
    const active = themes.activeId();
    const activeName = active === "pebble" ? "Pebble" : (looks.find((l) => l.record.id === active)?.manifest?.name.en ?? active);
    if (c.json) {
      print(
        JSON.stringify(
          {
            ok: true,
            look: active,
            plugins: [
              ...looks.map((e) => ({
                id: e.record.id,
                kind: "theme",
                name: e.manifest?.name.en ?? e.record.name ?? e.record.id,
                version: e.record.version,
                source: e.record.source,
                folder: e.record.kind === "folder" ? e.record.dir : undefined,
                commit: e.record.commit,
                hash: e.record.hash,
                inUse: e.record.id === active,
                reviewed: e.reviewed,
                unreviewed: !e.reviewed,
                problem: e.problem,
              })),
              ...entries.map((e) => ({
                id: e.record.id,
                kind: "importer",
                app: e.manifest?.app.name ?? e.record.app,
                version: e.record.version,
                source: e.record.source,
                folder: e.record.kind === "folder" ? e.record.dir : undefined,
                commit: e.record.commit,
                hash: e.record.hash,
                reads: e.manifest?.reads ?? [],
                reviewed: e.reviewed,
                unreviewed: !e.reviewed,
                update: e.update,
                problem: e.problem,
              })),
            ],
          },
          null,
          2,
        ),
      );
      return 0;
    }
    if (!entries.length && !looks.length) {
      print(t("plugin.list.empty", { look: activeName }));
      return 0;
    }
    print(t("plugin.list.look", { look: activeName }));
    if (looks.length) print(t("plugin.list.looks"));
    for (const e of looks) {
      print(t("plugin.list.row", { id: e.record.id, app: e.manifest?.name.en ?? e.record.name ?? e.record.id, version: e.record.version, state: lookState(t, e, active) }));
      if (e.record.source) print(t("plugin.list.source", { source: e.record.source }));
      if (e.record.kind === "folder") print(t("plugin.list.folder", { folder: e.record.dir }));
    }
    if (entries.length) print(t("plugin.list.importers"));
    for (const e of entries) {
      print(t("plugin.list.row", { id: e.record.id, app: e.manifest?.app.name ?? e.record.app, version: e.record.version, state: state(t, e) }));
      if (e.record.source) print(t("plugin.list.source", { source: e.record.source }));
      if (e.record.kind === "folder") print(t("plugin.list.folder", { folder: e.record.dir }));
      print(t("plugin.list.pin", { commit: short(e.record.commit) || "-", hash: short(e.record.hash) }));
      if (e.manifest?.reads.length) print(t("plugin.list.reads", { reads: e.manifest.reads.join("\n  ") }));
    }
    return 0;
  }

  if (what === "add") {
    if (!value) {
      print(t("plugin.usage"));
      return 2;
    }
    // D673: `add` installs an importer or a theme. A local folder or a git URL; the kind is
    // read from the manifest, so one command installs both.
    const raw = value.trim();
    const local = !looksGit(raw) && existsSync(resolve(raw));
    let peek: string | undefined;
    try {
      let dir: string;
      if (local) {
        dir = resolve(raw);
      } else {
        peek = mkdtempSync(join(c.dataDir, "plugin-peek-"));
        const { url, ref } = splitRef(raw);
        const git = gitRunner();
        const cl = await git(["clone", "--quiet", url, peek]);
        if (cl.code !== 0) {
          print(t("plugin.error", { code: "git_failed", detail: cl.stderr.trim() || "git clone failed" }));
          return 1;
        }
        if (ref) await git(["checkout", "--quiet", "--detach", ref], { cwd: peek });
        dir = peek;
      }
      let m: ReturnType<typeof readManifest> | undefined;
      try {
        m = readManifest(dir);
      } catch (err) {
        // One importer manifest (ducter-plugin/1): a v2 importer is refused with that sentence.
        const msg = (err as Error).message;
        if (msg.startsWith("format: an importer")) {
          print(c.json ? JSON.stringify({ ok: false, error: "bad_manifest", detail: msg }, null, 2) : t("plugin.error", { code: "bad_manifest", detail: msg }));
          return 1;
        }
        m = undefined;
      }
      if (m && m.v2 && m.v2.kind === "theme") {
        const a = await themes.install(raw);
        if (c.json) print(JSON.stringify(a, null, 2));
        else if (a.ok) print(t("plugin.theme.added", { name: a.name ?? a.id ?? raw }));
        else print(t("plugin.error", { code: a.error ?? "failed", detail: a.detail ?? "" }));
        return a.ok ? 0 : 1;
      }
      // v1, or an unreadable folder: the importer runtime says what is wrong, in its own words.
      const a = await runtime.install(raw);
      if (!a.ok && a.error === "bad_manifest") {
        // issue #343: a folder or a git URL whose manifest is kind `agent` installs as one.
        const ag = await makeAgents(c).install(raw);
        if (c.json) print(JSON.stringify({ ...ag, kind: "agent" }, null, 2));
        else if (ag.ok) {
          print(t("plugin.added.agent", { name: ag.name ?? ag.id ?? "" }));
          print(t("plugin.added.consent"));
        } else print(t("plugin.error", { code: ag.error ?? "failed", detail: ag.detail ?? "" }));
        return ag.ok ? 0 : 1;
      }
      if (c.json) print(JSON.stringify(a, null, 2));
      else {
        print(answerLine(t, a));
        if (a.ok) {
          print(a.reviewed ? t("plugin.added.reviewed") : t("plugin.added.unreviewed"));
          if (a.needsConsent) print(t("plugin.added.consent"));
        }
      }
      return a.ok ? 0 : 1;
    } finally {
      if (peek) rmSync(peek, { recursive: true, force: true });
    }
  }

  if (what === "remove") {
    if (!value) {
      print(t("plugin.usage"));
      return 2;
    }
    const e = runtime.get(value);
    if (!e && makeAgents(c).get(value)) {
      const r = makeAgents(c).remove(value);
      if (c.json) print(JSON.stringify(r, null, 2));
      else if (r.ok) print(t("plugin.removed", { id: value }));
      else print(t("plugin.error", { code: r.error ?? "remove_failed", detail: "" }));
      return r.ok ? 0 : 1;
    }
    if (!e) {
      print(t("plugin.error", { code: "not_found", detail: value }));
      return 1;
    }
    const app = e.manifest?.app.name ?? e.record.app;
    const n = hideImported(c.dataDir, app, e.record.id);
    const r = runtime.remove(value);
    forgetSource(c.dataDir, value);
    if (c.json) print(JSON.stringify({ ...r, hidden: n }, null, 2));
    else if (r.ok) {
      print(t("plugin.removed", { id: value }));
      print(t("plugin.removed.hidden", { n: String(n) }));
      if (e.record.kind === "folder") print(t("plugin.removed.folder", { folder: e.record.dir }));
    } else print(t("plugin.error", { code: r.error ?? "remove_failed", detail: "" }));
    return r.ok ? 0 : 1;
  }

  if (what === "update") {
    if (!value) {
      print(t("plugin.usage"));
      return 2;
    }
    const installed = runtime.get(value);
    const a = installed?.record.kind === "repo" ? await makeRepositories(c, runtime, themes).update(value) : await runtime.update(value);
    if (c.json) print(JSON.stringify(a, null, 2));
    else if (!a.ok) print(t("plugin.error", { code: a.error ?? "update_failed", detail: a.detail ?? "" }));
    else if (a.upToDate) print(t("plugin.updated.upToDate", { id: value }));
    else {
      print(t("plugin.updated", { id: value, version: a.version ?? "" }));
      print(a.needsConsent ? t("plugin.updated.consent") : t("plugin.updated.same"));
    }
    return a.ok ? 0 : 1;
  }

  // D742 (research/257 #3): `ducter plugin rollback <name>` goes back to the version the last
  // update set aside (an importer or a look, by id or by the name the person sees). The importer's
  // conversations stay; the yes the kept version had comes back with it.
  if (what === "rollback") {
    if (!value) {
      print(t("plugin.usage.rollback"));
      return 2;
    }
    const want = value.trim().toLowerCase();
    const imp = runtime.get(value) ?? runtime.list().find((e) => [e.record.app, e.manifest?.app.name, e.record.name].some((n) => n?.toLowerCase() === want));
    const look = imp ? undefined : (themes.get(value) ?? themes.list().find((e) => [e.record.themeName?.en, e.record.themeName?.zh].some((n) => n?.toLowerCase() === want)));
    if (!imp && !look) {
      if (c.json) print(JSON.stringify({ ok: false, error: "not_found" }, null, 2));
      else print(t("plugin.error", { code: "not_found", detail: value }));
      return 1;
    }
    const id = (imp ?? look)!.record.id;
    const name = imp ? (imp.manifest?.app.name ?? imp.record.app) : (look!.record.themeName?.en ?? id);
    const a = imp ? runtime.rollback(id) : themes.rollback(id);
    if (a.ok && imp) keepSourceConsent(c.dataDir, id, runtime.get(id)?.record.consent);
    if (c.json) print(JSON.stringify(a, null, 2));
    else if (a.ok) {
      print(t("plugin.rolledBack", { name, version: a.version ?? "" }));
      if (a.from) print(t("plugin.rolledBack.newer", { from: a.from }));
    } else if (a.error === "no_previous") print(t("plugin.rollback.none", { name }));
    else print(t("plugin.error", { code: a.error ?? "rollback_failed", detail: a.detail ?? "" }));
    return a.ok ? 0 : 1;
  }

  if (what === "new") {
    // `ducter plugin new theme|importer <dir>` writes a plugin that passes `check`. The reserved
    // kinds are refused with a clear message.
    if (value !== "theme" && value !== "importer") {
      print(t("plugin.new.kind"));
      return 2;
    }
    if (!third) {
      print(t("plugin.new.usage"));
      return 2;
    }
    const r = value === "theme" ? newTheme(third) : newImporter(third);
    if (c.json) print(JSON.stringify(r, null, 2));
    else if (r.ok) print(t(value === "theme" ? "plugin.new.done" : "plugin.new.importer", { dir: third }));
    else print(t("plugin.error", { code: r.error ?? "failed", detail: r.detail ?? "" }));
    return r.ok ? 0 : 1;
  }

  if (what === "check") {
    // `ducter plugin check <dir> [--stream [<folder>]]`: a look's gates and contrast, or an
    // importer's manifest, files, paths, range and hash; `--stream` runs the reader in the home's
    // sandbox. Exit 0 nothing to fix, 1 a failure, 2 nothing checked, 3 no sandbox here.
    let dir = value;
    let stream = c.stream;
    if (!dir && typeof stream === "string") [dir, stream] = [stream, true];
    if (!dir) {
      print(t("plugin.check.usage"));
      return 2;
    }
    const r = await checkPlugin(dir, { ...(stream ? { stream } : {}), tempRoot: c.dataDir, ...(c.sandbox ? { sandbox: c.sandbox } : {}), ...(c.platform ? { platform: c.platform } : {}) });
    if (c.json) print(JSON.stringify(r, null, 2));
    else {
      print(t("plugin.check.head", { format: r.plugin?.format ?? "ducter-plugin", id: r.plugin?.id ?? "", kind: r.plugin?.kind ?? "", version: r.plugin?.version ?? "" }));
      for (const ch of r.checks) print(t("plugin.check.row", { id: ch.id, ok: ch.ok ? t("plugin.check.ok") : t("plugin.check.fail"), detail: ch.detail ?? "" }));
      if (r.stream) {
        print(t("plugin.check.stream", { threads: String(r.stream.threads), messages: String(r.stream.messages) }));
        for (const title of r.stream.titles) print(t("plugin.check.title", { title }));
      }
      print(r.summary);
    }
    return r.exit;
  }

  print(t("plugin.usage"));
  return 2;
}
