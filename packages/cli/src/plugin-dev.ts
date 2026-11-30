// D-PENDING (research/257 #4): `ducter plugin dev <dir>`, a look author's loop. The folder is
// checked like `plugin check`; then the running home on this computer wears it as a temporary
// look (nothing installed, the ledger untouched) and re-reads it on every save, so every open
// window re-skins. A save that doesn't pass is said here and the last good look stays on. Ctrl+C
// or `ducter plugin dev --stop` puts the look before back.
//
// It always talks to this computer's home (loopback), with the home's own dev key from its data
// folder: a paired device, an app or a plugin can't start it.
//
// An importer folder isn't worn: its loop is `ducter plugin check --stream <file>` (owed on its own
// branch); `plugin dev` on an importer would run that check on each save (todo.md).
import { resolve } from "node:path";
import type { ServerFrame } from "@ducter/protocol";
import { words } from "@ducter/protocol/src/lang.ts";
import { readDevKey } from "@ducter/core/src/plugins/dev.ts";
import { readManifest } from "@ducter/core/src/plugins/manifest.ts";
import { connect, type Conn } from "./client.ts";
import { checkTheme } from "./plugin-check.ts";
import type { T } from "./i18n.ts";

type DevAnswer = Extract<ServerFrame, { t: "plugin_dev_answer" }>;

export interface PluginDevCtx {
  t: T;
  dataDir: string;
  json: boolean;
  port: number;
  dir?: string;
  stop?: boolean;
  print: (s: string) => void;
  /** Ctrl+C (tests pass their own). */
  interrupt?: Promise<void>;
  lang?: string;
}

const isAnswer = (f: ServerFrame): f is DevAnswer => f.t === "plugin_dev_answer";
const clock = () => new Date().toTimeString().slice(0, 8);

async function open(c: PluginDevCtx): Promise<{ conn: Conn; key: string } | undefined> {
  const key = readDevKey(c.dataDir);
  const conn = key ? await connect({ kind: "local", port: c.port }, { timeoutMs: 3000 }) : undefined;
  if (!key || !conn) {
    c.print(c.t("plugin.dev.noHome"));
    return undefined;
  }
  return { conn, key };
}

export async function cmdPluginDev(c: PluginDevCtx): Promise<number> {
  const { t, print } = c;
  if (c.stop) {
    const o = await open(c);
    if (!o) return 1;
    o.conn.send({ t: "plugin_dev", op: "stop", key: o.key });
    const a = await o.conn.next(isAnswer, 5000);
    o.conn.close();
    if (c.json) print(JSON.stringify(a ?? { ok: false, error: "no_answer" }));
    else print(a?.ok ? t("plugin.dev.stopped") : t("plugin.error", { code: a?.error ?? "no_answer", detail: a?.detail ?? "" }));
    return a?.ok ? 0 : 1;
  }
  if (!c.dir) {
    print(t("plugin.dev.usage"));
    return 2;
  }
  const dir = resolve(c.dir);

  // An importer isn't worn; its loop is check --stream.
  try {
    const m = readManifest(dir);
    if (!m.v2 || m.v2.kind === "importer") {
      print(t("plugin.dev.importer"));
      return 2;
    }
  } catch {
    /* checkTheme says what is wrong */
  }

  const r = checkTheme(dir);
  if (c.json) print(JSON.stringify({ check: r }));
  else {
    print(t("plugin.check.head", { id: r.plugin?.id ?? "", kind: r.plugin?.kind ?? "", version: r.plugin?.version ?? "" }));
    for (const ch of r.checks) print(t("plugin.check.row", { id: ch.id, ok: ch.ok ? t("plugin.check.ok") : t("plugin.check.fail"), detail: ch.detail ?? "" }));
    print(r.summary);
  }
  if (r.exit !== 0) {
    if (!c.json) print(t("plugin.dev.fixFirst"));
    return r.exit;
  }

  const o = await open(c);
  if (!o) return 1;
  const { conn, key } = o;
  const say = (a: DevAnswer) => {
    if (c.json) return print(JSON.stringify(a));
    const name = a.name ? words(a.name, c.lang) : "";
    if (a.op === "wear") print(a.ok ? t("plugin.dev.wearing", { name }) : t("plugin.error", { code: a.error ?? "failed", detail: a.detail ?? "" }));
    else if (a.op === "reload") print(a.ok ? t("plugin.dev.saved", { name, at: clock() }) : t("plugin.dev.badSave", { detail: a.detail ?? a.error ?? "" }));
    else if (a.op === "stopped") print(t(a.by === "settings" ? "plugin.dev.stoppedSettings" : a.by === "look" ? "plugin.dev.stoppedLook" : a.by === "another" ? "plugin.dev.stoppedAnother" : "plugin.dev.stoppedCli"));
  };

  conn.send({ t: "plugin_dev", op: "wear", dir, key });
  const first = await conn.next(isAnswer, 5000);
  if (!first) {
    conn.close();
    print(t("plugin.dev.noHome"));
    return 1;
  }
  say(first);
  if (!first.ok) {
    conn.close();
    return 1;
  }

  return await new Promise<number>((done) => {
    let over = false;
    const finish = (code: number) => {
      if (over) return;
      over = true;
      off();
      if (detach) detach();
      conn.close();
      done(code);
    };
    const off = conn.on((f) => {
      if (!isAnswer(f) || f.op === "wear" || f.op === "stop") return;
      say(f);
      if (f.op === "stopped") finish(0);
    });
    void conn.closed.then(() => {
      if (over) return;
      print(t("plugin.dev.homeGone"));
      finish(1);
    });
    let detach: (() => void) | undefined;
    const interrupt =
      c.interrupt ??
      new Promise<void>((r) => {
        const h = () => r();
        process.once("SIGINT", h);
        detach = () => process.off("SIGINT", h);
      });
    void interrupt.then(async () => {
      if (over) return;
      conn.send({ t: "plugin_dev", op: "stop", key });
      await conn.next((f) => isAnswer(f) && (f.op === "stop" || f.op === "stopped"), 2000);
      if (over) return;
      if (!c.json) print(t("plugin.dev.stopped"));
      finish(0);
    });
  });
}
