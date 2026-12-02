// (private research, 2026-11-28) phase 1 (D673): `ducter plugin new theme <dir>` writes a complete, passing
// theme plugin: a `ducter-plugin/2` manifest and a `theme.json` that fills every token in both
// modes (Pebble's own values, so it passes contrast by construction) with a calm motion. The
// author edits it; `ducter plugin check` is the loop.
//
// D740 (research/257 #2): `ducter plugin new importer <dir>` writes a working reader in the
// one importer manifest, `ducter-plugin/1`: a dependency-free `main.ts` that reads one declared
// file under `~` and prints `ducter-import/1`, a README, a `bun test` and a `fixture/` folder laid
// out as a home, so `ducter plugin check <dir> --stream` runs it in the sandbox at once.
//
// The reserved kinds (`ui`, `connector`, `source`) are refused with a clear message.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PLUGIN_FORMAT_V2 } from "@ducter/protocol/src/plugins.ts";
import { PEBBLE_TOKENS, THEME_FORMAT } from "@ducter/protocol/src/theme.ts";
import { PLUGIN_FORMAT as PLUGIN_FORMAT_V1 } from "@ducter/core/src/imports/plugins.ts";

export interface NewResult {
  ok: boolean;
  dir?: string;
  error?: string;
  detail?: string;
}

const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;

/** Derives a plugin id from a folder name. */
export function idFromDir(dir: string, fallback = "my-theme"): string {
  const base = dir.split(/[\\/]/).filter(Boolean).at(-1) ?? fallback;
  const id = base.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
  return ID_RE.test(id) ? id : fallback;
}

/** `acme-notes` → `Acme Notes`: the app's name until the author writes the real one. */
function appName(id: string): string {
  return id
    .split("-")
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");
}

function writeAll(dir: string, files: Record<string, string>): NewResult {
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  } catch (err) {
    return { ok: false, error: "mkdir_failed", detail: (err as Error).message };
  }
  try {
    for (const [rel, text] of Object.entries(files)) {
      const file = join(dir, rel);
      mkdirSync(join(file, ".."), { recursive: true, mode: 0o755 });
      writeFileSync(file, text, { mode: 0o644 });
    }
  } catch (err) {
    return { ok: false, error: "write_failed", detail: (err as Error).message };
  }
  return { ok: true, dir };
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

/** Writes a passing theme plugin. */
export function newTheme(dir: string): NewResult {
  const id = idFromDir(dir);
  const manifest = {
    format: PLUGIN_FORMAT_V2,
    id,
    kind: "theme",
    version: "0.1.0",
    name: { en: "My theme", zh: "我的主题" },
    summary: { en: "A calm look of my own.", zh: "一套安静的、我自己的外观。" },
    author: { name: "You" },
    ducter: "^0.1",
    theme: { file: "theme.json" },
    permissions: {},
  };
  const theme = {
    format: THEME_FORMAT,
    name: { en: "My theme", zh: "我的主题" },
    tokens: {
      light: PEBBLE_TOKENS.light,
      dark: PEBBLE_TOKENS.dark,
    },
    motion: { personality: "calm", press: 70, enter: 220 },
    density: "comfortable",
  };
  return writeAll(dir, { "ducter-plugin.json": json(manifest), "theme.json": json(theme) });
}

/** Writes a working importer: a reader, its manifest, a README, a test and a fixture home. */
export function newImporter(dir: string): NewResult {
  const id = idFromDir(dir, "my-importer");
  const app = appName(id);
  const store = `~/.${id}/threads.json`;
  const manifest = {
    format: PLUGIN_FORMAT_V1,
    id,
    kind: "importer",
    version: "0.1.0",
    name: { en: app, zh: app },
    app: { name: app },
    author: { name: "You" },
    emits: "ducter-import/1",
    run: ["bun", "main.ts"],
    reads: [store],
    starts: [],
    uses: [],
    detect: [store],
    ducter: "^0.1",
  };
  const main = `// The ${app} reader: it reads ${store} and prints ducter-import/1 on standard output.
// Ducter runs it in the OS sandbox with only the paths ducter-plugin.json declares; \`~\` is the
// person's home (or, under \`ducter plugin check --stream\`, the fixture folder). It writes nothing
// and goes nowhere. Change readStore() to read your app's own store, and keep the records.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

interface Thread {
  id: string;
  title: string;
  folder?: string;
  createdAt: string;
  updatedAt: string;
  messages: { id: string; role: "user" | "assistant"; text: string; at: string }[];
}

/** The one file it reads. Replace this with your app's store, opened read only. */
function readStore(): Thread[] {
  const home = process.env.HOME?.trim() || homedir();
  const raw = JSON.parse(readFileSync(join(home, ${JSON.stringify(`.${id}`)}, "threads.json"), "utf8")) as { threads?: Thread[] };
  return raw.threads ?? [];
}

const out: string[] = [];
const say = (record: unknown) => out.push(JSON.stringify(record));
const threads = readStore();
say({ t: "source", format: "ducter-import/1", app: ${JSON.stringify(app)}, account: "local", reader: ${JSON.stringify(id)}, readerVersion: "0.1.0" });
let messages = 0;
for (const th of threads) {
  // Visible words only: no tool calls, thinking, system prompts or unfinished replies.
  say({ t: "thread", id: th.id, title: th.title, ...(th.folder ? { folder: th.folder } : {}), createdAt: th.createdAt, updatedAt: th.updatedAt, archived: false });
  for (const m of th.messages) {
    say({ t: "msg", thread: th.id, id: m.id, role: m.role, text: m.text, at: m.at });
    messages++;
  }
}
say({ t: "end", threads: threads.length, messages });
process.stdout.write(\`\${out.join("\\n")}\\n\`);
`;
  const fixture = {
    threads: [
      {
        id: "t-1",
        title: "Plan the Kyoto trip",
        createdAt: "2026-10-05T09:00:00Z",
        updatedAt: "2026-10-05T09:04:00Z",
        messages: [
          { id: "m-1", role: "user", text: "Three days in Kyoto in late November. Where should we stay?", at: "2026-10-05T09:00:00Z" },
          { id: "m-2", role: "assistant", text: "Near Shijo: the trains and the old streets are both a walk away.", at: "2026-10-05T09:04:00Z" },
        ],
      },
      {
        id: "t-2",
        title: "Fix the flaky upload test",
        folder: "/Users/me/src/uploader",
        createdAt: "2026-10-07T14:10:00Z",
        updatedAt: "2026-10-07T14:10:00Z",
        messages: [{ id: "m-3", role: "user", text: "The upload test fails one run in five.", at: "2026-10-07T14:10:00Z" }],
      },
    ],
  };
  const test = `// Runs the reader against the fixture home and checks what it prints. Never read a real store here.
import { expect, test } from "bun:test";
import { join } from "node:path";

test("the reader prints ducter-import/1 for the fixture", () => {
  const dir = join(import.meta.dir, "..");
  const r = Bun.spawnSync([process.execPath, join(dir, "main.ts")], { env: { ...process.env, HOME: join(dir, "fixture") } });
  expect(r.exitCode).toBe(0);
  const records = r.stdout.toString().trim().split("\\n").map((l) => JSON.parse(l));
  expect(records[0]).toMatchObject({ t: "source", format: "ducter-import/1" });
  expect(records.at(-1)).toEqual({ t: "end", threads: 2, messages: 3 });
});
`;
  const readme = `# ${app}

Brings your past conversations from ${app} into Ducter's **做过的事 / Past tasks**, read only.

## What it reads

- \`${store}\`, and nothing else. It never goes online and never changes the file.

## Make it yours

1. Change \`readStore()\` in \`main.ts\` to read ${app}'s own store, opened read only.
2. Put every path it opens in \`reads\` in \`ducter-plugin.json\`, literally; \`~\` is the home folder.
3. Lay out \`fixture/\` like a home with a small copy of that store, and update \`test/\`.

## Check it

\`\`\`sh
ducter plugin check .            # the manifest, the entry file, the icon, the paths, the hash
ducter plugin check . --stream   # runs it in Ducter's sandbox against fixture/ and says what it would bring in
bun test
\`\`\`

\`ducter plugin check . --stream ~\` runs it against your own home instead. Then install it with
\`ducter plugin add .\` and open **Settings › 插件 / Plugins**.
`;
  return writeAll(dir, {
    "ducter-plugin.json": json(manifest),
    "main.ts": main,
    "README.md": readme,
    [`fixture/.${id}/threads.json`]: json(fixture),
    [`test/${id}.test.ts`]: test,
  });
}
