// (private research, 2026-11-28) phase 1 (D673): `ducter plugin check <dir> [--json]` for a theme plugin. The
// check is the host's own gate — the same manifest and token validation an install runs — plus the
// contrast floors on both papers. A missing token falls back to Pebble's value (the person's
// brief); a pair under its floor is a failure, not a warning. Exit 0 all pass, 1 a failure, 2 a
// manifest/folder error.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { PLUGIN_FILE, PLUGIN_FORMAT_V1, PLUGIN_FORMAT_V2, RESERVED_KINDS } from "@ducter/protocol/src/plugins.ts";
import { contrast, contrastPairs, MOTION_ENTER, MOTION_PRESS, THEME_FORMAT } from "@ducter/protocol/src/theme.ts";
import type { ThemeContrastPair, ThemeManifest } from "@ducter/protocol/src/theme.ts";
import { DUCTER_VERSION } from "@ducter/protocol/src/version.ts";
import { whichNow } from "@ducter/protocol/src/which.ts";
import { contrastFailures, readTheme } from "@ducter/core/src/plugins/theme.ts";
import { readManifest } from "@ducter/core/src/plugins/manifest.ts";
import { contentHash, hostRangeOk, readManifest as readImporterManifest, runReader, type PluginManifest, type ReaderRunOptions } from "@ducter/core/src/imports/plugins.ts";
import { declaredRoot, expandDeclaredPath } from "@ducter/core/src/imports/sandbox.ts";
import { iconDataUrl, ICON_MAX_BYTES } from "@ducter/core/src/imports/icon.ts";
import { parseImport } from "@ducter/core/src/imports/format.ts";

export interface CheckItem {
  id: string;
  ok: boolean;
  /** The manifest field a failure is about, when there is one (`app.name`, `run`, `ducter`). */
  field?: string;
  detail?: string;
}

export interface CheckResult {
  ok: boolean;
  exit: number;
  plugin?: { id: string; kind: string; version: string; format?: string };
  checks: CheckItem[];
  summary: string;
  /** The pairs under their floor, when the theme fails contrast. */
  failures?: ThemeContrastPair[];
  /** `--stream` on an importer: what it would bring in. */
  stream?: StreamFacts;
}

/** Checks one theme plugin folder. */
export function checkTheme(dir: string): CheckResult {
  const checks: CheckItem[] = [];
  const folderErr = (detail: string): CheckResult => ({
    ok: false,
    exit: 2,
    checks: [{ id: "manifest", ok: false, detail }],
    summary: "nothing was checked: the folder can't be read as a theme plugin",
  });
  try {
    if (!existsSync(dir) || !statSync(dir).isDirectory()) return folderErr("not a folder");
    if (!existsSync(join(dir, PLUGIN_FILE))) return folderErr(`no ${PLUGIN_FILE}`);
  } catch (err) {
    return folderErr((err as Error).message);
  }

  // manifest: ducter-plugin/2, kind theme; a reserved kind is refused with a clear message.
  let id = "";
  let version = "";
  let manifestDetail = "";
  try {
    const r = readManifest(dir);
    if (!r.v2) {
      return { ok: false, exit: 2, checks: [{ id: "manifest", ok: false, detail: "a v1 manifest is an importer, not a theme" }], summary: "nothing was checked" };
    }
    id = r.v2.id;
    version = r.v2.version;
    if (r.v2.kind !== "theme") {
      const kind = r.v2.kind;
      const detail = RESERVED_KINDS.includes(kind as never)
        ? `kind "${kind}" is reserved for a later phase; only a theme plugin checks here`
        : `kind "${kind}" is not a theme`;
      return { ok: false, exit: 2, plugin: { id, kind: String(kind), version }, checks: [{ id: "manifest", ok: false, detail }], summary: "nothing was checked" };
    }
    checks.push({ id: "manifest", ok: true, detail: `${PLUGIN_FORMAT_V2} ${id} ${version} theme` });
  } catch (err) {
    manifestDetail = (err as Error).message;
    checks.push({ id: "manifest", ok: false, detail: manifestDetail });
    return { ok: false, exit: 2, checks, summary: "the manifest can't be read" };
  }

  // theme.json: schema, both modes, motion bounds; missing tokens fall back to Pebble.
  let theme: ThemeManifest;
  try {
    theme = readTheme(dir);
    const shape = theme.shape;
    checks.push({ id: "theme", ok: true, detail: `${THEME_FORMAT} light + dark, motion ${theme.motion?.personality ?? "pebble"}${shape ? `, radius ${shape.radiusSm}/${shape.radiusMd}/${shape.radiusLg}` : ""}` });
  } catch (err) {
    checks.push({ id: "theme", ok: false, detail: (err as Error).message });
    return { ok: false, exit: 1, plugin: { id, kind: "theme", version }, checks, summary: "the token file can't be read" };
  }

  // contrast: the pairs both clients use, in both modes.
  const failures = contrastFailures(theme.tokens);
  if (failures.length) {
    checks.push({ id: "contrast", ok: false, detail: `${failures.length} pair(s) under their floor` });
    return { ok: false, exit: 1, plugin: { id, kind: "theme", version }, checks, summary: `${failures.length} thing(s) to fix`, failures };
  }
  checks.push({ id: "contrast", ok: true, detail: `${contrastPairs(theme.tokens.light).length + contrastPairs(theme.tokens.dark).length} pairs, both modes, all at or above their floor` });

  return { ok: true, exit: 0, plugin: { id, kind: "theme", version }, checks, summary: "0 things to fix" };
}

/** Re-exports for the CLI's own tests. */
export { contrast, MOTION_ENTER, MOTION_PRESS, readTheme };

// D740 (research/257 #2): `ducter plugin check <dir> [--stream [<folder>]] [--json]` for an
// importer. The host's own gates, in the order an install meets them: the manifest (D668/D670's
// parser, the error naming its field), the entry file, the icon, the declared paths, the Ducter
// range and the content hash an index pins. `--stream` runs the reader exactly as the home does
// (runReader: the same sandbox, the same reads and uses) with `~` meaning the fixture or the
// folder given, and parses what it printed with the home's own `parseImport`.
//
// Exit codes, for every kind: 0 nothing to fix; 1 a check failed (a field, a file, contrast, the
// stream); 2 nothing was checked (no folder, no readable manifest, a manifest error, a usage
// error); 3 the reader can't run on this computer (no sandbox), never run unconfined instead.

/** The manifest fields an importer's errors name, longest first so `app.icon` wins over `app`. */
const IMPORTER_FIELDS = ["author.name", "app.name", "app.icon", "name.en", "format", "kind", "id", "version", "emits", "run", "reads", "starts", "uses", "online", "network", "detect", "ducter"];

/** The field a manifest error is about, from the parser's own sentence. */
export function fieldOf(message: string): string | undefined {
  const m = message.trim();
  for (const f of IMPORTER_FIELDS) if (m.startsWith(`${f} `) || m.startsWith(`${f}:`)) return f;
  if (/^only an importer/.test(m)) return "kind";
  if (/^(a use|too many uses)/.test(m)) return "uses";
  if (/^format must/.test(m)) return "format";
  return undefined;
}

export interface StreamFacts {
  threads: number;
  messages: number;
  skipped: number;
  newest?: string;
  titles: string[];
}

export interface CheckOptions {
  /** `--stream`: true runs against `<dir>/fixture`; a string is the folder `~` means. */
  stream?: string | true;
  /** Ducter's data folder: the reader's temp folder is made under it, as on the home. */
  tempRoot?: string;
  /** Injected in tests: the sandbox runner and the platform. */
  sandbox?: ReaderRunOptions["sandbox"];
  platform?: NodeJS.Platform;
}

/** Checks any plugin folder: a look (ducter-plugin/2 theme) or an importer (ducter-plugin/1). */
export async function checkPlugin(dir: string, o: CheckOptions = {}): Promise<CheckResult> {
  let format: unknown;
  try {
    format = (JSON.parse(readFileSync(join(dir, PLUGIN_FILE), "utf8")) as { format?: unknown })?.format;
  } catch {
    format = undefined;
  }
  if (format === PLUGIN_FORMAT_V1) return checkImporter(dir, o);
  try {
    readManifest(dir);
  } catch (err) {
    // A manifest error names its field: `format` for a v2 importer (importers are ducter-plugin/1).
    const msg = (err as Error).message;
    const field = fieldOf(msg);
    if (field) return { ok: false, exit: 2, checks: [{ id: "manifest", ok: false, field, detail: msg }], summary: "nothing was checked: the manifest can't be read" };
  }
  const r = checkTheme(dir);
  if (r.ok && o.stream) r.checks.push({ id: "stream", ok: true, detail: "a look runs nothing; there is no stream to check" });
  return r;
}

/** Checks one importer folder; with `stream`, runs it in the sandbox and reads what it printed. */
export async function checkImporter(dir: string, o: CheckOptions = {}): Promise<CheckResult> {
  const checks: CheckItem[] = [];
  const nothing = (detail: string, field?: string, plugin?: CheckResult["plugin"]): CheckResult => ({
    ok: false,
    exit: 2,
    ...(plugin ? { plugin } : {}),
    checks: [{ id: "manifest", ok: false, ...(field ? { field } : {}), detail }],
    summary: "nothing was checked: the manifest can't be read",
  });
  try {
    if (!existsSync(dir) || !statSync(dir).isDirectory()) return nothing("not a folder");
  } catch (err) {
    return nothing((err as Error).message);
  }
  let m: PluginManifest;
  try {
    m = readImporterManifest(dir);
  } catch (err) {
    const msg = (err as Error).message;
    return nothing(msg, fieldOf(msg));
  }
  const plugin = { id: m.id, kind: "importer", version: m.version, format: PLUGIN_FORMAT_V1 };
  checks.push({ id: "manifest", ok: true, detail: `${PLUGIN_FORMAT_V1} ${m.id} ${m.version} importer, emits ${m.emits}` });

  // run: `bun <script>` needs the script inside the folder; any other program must be found.
  const [first, ...args] = m.run;
  if (first === "bun") {
    const script = args.find((a) => !a.startsWith("-"));
    const inside = script ? resolve(dir, script) : "";
    const within = !!script && !relative(resolve(dir), inside).startsWith("..") && !isAbsolute(relative(resolve(dir), inside));
    if (!script) checks.push({ id: "run", ok: false, field: "run", detail: "run: `bun` needs the script it runs, such as [\"bun\", \"main.ts\"]" });
    else if (!within) checks.push({ id: "run", ok: false, field: "run", detail: `run: ${script} must be inside the plugin folder` });
    else if (!existsSync(inside) || !statSync(inside).isFile()) checks.push({ id: "run", ok: false, field: "run", detail: `run: ${script} isn't in the folder` });
    else checks.push({ id: "run", ok: true, detail: `Ducter's own Bun runs ${script}` });
  } else if (first) {
    const local = first.includes("/") ? resolve(dir, first) : undefined;
    const found = local ? existsSync(local) : !!whichNow(first);
    checks.push(found ? { id: "run", ok: true, detail: `runs ${first}` } : { id: "run", ok: false, field: "run", detail: `run: ${first} isn't in the folder or on this computer's PATH` });
  }

  // icon: optional; when named, a real PNG or SVG inside the folder, at most 256 KB.
  const icon = m.app.icon;
  if (!icon) checks.push({ id: "icon", ok: true, detail: "none: the app's initial is drawn instead" });
  else {
    const file = resolve(dir, icon);
    const size = existsSync(file) ? statSync(file).size : -1;
    if (size < 0) checks.push({ id: "icon", ok: false, field: "app.icon", detail: `app.icon: ${icon} isn't in the folder` });
    else if (size > ICON_MAX_BYTES) checks.push({ id: "icon", ok: false, field: "app.icon", detail: `app.icon: ${icon} is ${Math.ceil(size / 1024)} KB; at most ${ICON_MAX_BYTES / 1024} KB` });
    else if (!iconDataUrl(dir, icon)) checks.push({ id: "icon", ok: false, field: "app.icon", detail: `app.icon: ${icon} isn't a PNG or an SVG without script` });
    else checks.push({ id: "icon", ok: true, detail: `${icon}, ${Math.ceil(size / 1024)} KB` });
  }

  // reads (and detect): each a literal path under ~ or the folder; say which exist here.
  const home = process.env.HOME ?? "";
  let readsOk = true;
  let here = 0;
  for (const [field, list] of [["reads", m.reads], ["detect", m.detect]] as const) {
    for (const p of list) {
      try {
        const abs = expandDeclaredPath(p, { dir, home });
        if (field === "reads" && existsSync(declaredRoot(abs).path)) here++;
      } catch (err) {
        readsOk = false;
        checks.push({ id: "reads", ok: false, field, detail: `${field}: ${p}: ${(err as Error).message}` });
      }
    }
  }
  if (readsOk) checks.push({ id: "reads", ok: true, detail: `${m.reads.length} path(s) read, ${here} on this computer; ${m.detect.length} detect path(s)${m.uses.length ? `; uses ${m.uses.map((u) => `${u.command}${u.online ? " (online)" : ""}`).join(", ")}` : ""}` });

  // ducter: the range must cover this build, or the card says "needs a newer Ducter".
  if (hostRangeOk(m.ducter)) checks.push({ id: "ducter", ok: true, detail: `${m.ducter} covers ${DUCTER_VERSION}` });
  else checks.push({ id: "ducter", ok: false, field: "ducter", detail: `ducter: ${m.ducter} doesn't cover this Ducter (${DUCTER_VERSION})` });

  // hash: the content hash an index pins (a symlink can't be pinned).
  try {
    checks.push({ id: "hash", ok: true, detail: contentHash(dir) });
  } catch (err) {
    checks.push({ id: "hash", ok: false, detail: (err as Error).message });
  }

  const failed = checks.filter((c) => !c.ok).length;
  if (!o.stream) return { ok: failed === 0, exit: failed ? 1 : 0, plugin, checks, summary: `${failed} thing${failed === 1 ? "" : "s"} to fix` };

  // --stream: the home's own run, `~` the fixture or the folder given.
  const fake = o.stream === true ? join(dir, "fixture") : resolve(o.stream);
  if (!existsSync(fake) || !statSync(fake).isDirectory()) {
    checks.push({ id: "stream", ok: false, detail: o.stream === true ? "no fixture/ folder: give one, as --stream <folder>" : `${o.stream} is not a folder` });
    return { ok: false, exit: 2, plugin, checks, summary: "the reader wasn't run" };
  }
  const tempRoot = o.tempRoot && existsSync(o.tempRoot) ? o.tempRoot : realpathSync(tmpdir());
  const r = await runReader(m.id, resolve(dir), m, { tempRoot, home: realpathSync(fake), ...(o.sandbox ? { sandbox: o.sandbox } : {}), ...(o.platform ? { platform: o.platform } : {}) });
  if (r.error === "sandbox_unavailable") {
    checks.push({ id: "stream", ok: false, detail: `sandbox_unavailable${r.detail ? ` (${r.detail})` : ""}: Ducter runs a reader only inside the OS sandbox` });
    return { ok: false, exit: 3, plugin, checks, summary: "the reader can't run on this computer" };
  }
  if (r.error) {
    checks.push({ id: "stream", ok: false, detail: `${r.error}${r.detail ? `: ${r.detail.trim().split("\n").slice(-3).join(" ")}` : ""}` });
    return { ok: false, exit: 1, plugin, checks, summary: `${failed + 1} thing${failed ? "s" : ""} to fix` };
  }
  const parsed = parseImport(r.stream);
  const sorted = [...parsed.threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const facts: StreamFacts = { ...parsed.counts, ...(sorted[0] ? { newest: sorted[0].updatedAt } : {}), titles: sorted.slice(0, 3).map((t) => t.title) };
  if (!parsed.ok) {
    const why = parsed.stopped ? `line ${parsed.stopped.line}: ${parsed.stopped.reason}` : "it never printed a matching end";
    checks.push({ id: "stream", ok: false, detail: `not ducter-import/1 at ${why}` });
    return { ok: false, exit: 1, plugin, checks, summary: `${failed + 1} thing${failed ? "s" : ""} to fix`, stream: facts };
  }
  checks.push({ id: "stream", ok: true, detail: `ran in the ${o.sandbox ? "test" : process.platform === "darwin" ? "Seatbelt" : "bubblewrap"} sandbox with ~ as ${fake}` });
  return { ok: failed === 0, exit: failed ? 1 : 0, plugin, checks, summary: `${failed} thing${failed === 1 ? "" : "s"} to fix`, stream: facts };
}
