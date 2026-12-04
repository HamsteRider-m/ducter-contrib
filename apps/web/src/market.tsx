// D678 (D677 part 4, research/249), D731: Settings › 插件 / Plugins. The head is the partner's
// state (the look in use, what can still be installed); the looks as one grid of equal cards (the
// preview, the name, the character in a word or two, the actions on one baseline); the importers as
// rows in one card; a line for what comes later; the repositories at the foot. 试试 / Try it wears a
// look on the whole window for ten seconds before anything installs; anything that reads or runs
// asks first on a sheet that says 它会 / 它不会. After an install the partner says one line in the
// conversation (the home's, never a toast).
import type { ImportAvailable, ImportAvailableLook, ImportSourceRow, SourcePluginRow, SourcePluginsServerFrame, ThemeRow, ThemeTokens } from "@ducter/protocol";
import { PEBBLE_TOKENS } from "@ducter/protocol";
import { words } from "@ducter/protocol/src/lang.ts";
import { useEffect, useRef, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import { A } from "./app.ts";
import { ACT_WAIT_MS } from "./acts.ts";
import { Btn, DangerButton, MoreButton, PluginCard, Tag, Toggle, TryBar } from "./controls.tsx";
import { IM, ImportSheet, ImportTile, ImporterArt, Repositories, importerCanInstall, trustWord, whyWords } from "./imports.tsx";
import { Menu, MenuHead, MenuItem, MenuSep } from "./menu.tsx";
import { Stone } from "./partners.tsx";
import { activeThemeName, MARKET, miniVars, TH, wear } from "./plugins.tsx";
import { GRow, Said, say } from "./set-grid.tsx";
import { landOn } from "./set-land.ts";
import { currentMode } from "./theme.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
const TRY_MS = 10_000;
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The pane's own state: taps in flight, the open sheet, menu and ask, the try. */
export const MK: {
  /** An install or update in flight (per plugin id), until the frame shows it. */
  busy: Record<string, boolean>;
  /** The ⋯ menu open, and removal asked in place (per id). */
  more?: string;
  removing?: string;
  err: Record<string, string>;
  /** A look worn for a moment: nothing is installed until 留着 / Keep. */
  trying?: { id: string; name: string; tokens: ThemeTokens; source?: string; installed: boolean; until: number };
} = { busy: {}, err: {} };

let tryTimer: ReturnType<typeof setTimeout> | undefined;

/** Ends a try: the worn look comes back (the theme the home says is active). */
export function endTry() {
  if (!MK.trying) return;
  MK.trying = undefined;
  TH.trying = false;
  if (tryTimer) clearTimeout(tryTimer);
  tryTimer = undefined;
  const f = TH.frame;
  const active = f?.themes.find((r) => r.id === f.active);
  wear(active?.theme?.tokens ?? null);
  A.changed();
}

function startTry(x: { id: string; name: string; tokens: ThemeTokens; source?: string; installed: boolean }) {
  if (tryTimer) clearTimeout(tryTimer);
  MK.trying = { ...x, until: Date.now() + TRY_MS };
  TH.trying = true;
  wear(x.tokens);
  tryTimer = setTimeout(endTry, TRY_MS);
  A.changed();
}

function keepTry() {
  const x = MK.trying;
  if (!x) return;
  MK.trying = undefined;
  TH.trying = false;
  if (tryTimer) clearTimeout(tryTimer);
  tryTimer = undefined;
  MK.busy[x.id] = true;
  if (!x.installed && x.source) A.send({ t: "theme_install", source: x.source, id: x.id });
  else {
    const r = TH.frame?.themes.find((y) => y.id === x.id);
    A.send(r && !r.consented ? { t: "theme_consent", id: x.id } : { t: "theme_set", id: x.id });
  }
  A.changed();
}

/** A look's name in this language. */
const lookName = (n: { en: string; zh?: string }) => words(n as { en: string } & Record<string, string>, A.L.lang);

/** A look's character in a word or two, measured from its own light paper and accent, never its
 *  author's prose (D731): 深色 when even its light paper is dark, 素色 when its accent has
 *  little colour, else 暖色 or 冷色 by the accent's hue. The Mac's `lookChar`. */
export function lookChar(lightBg: string, accent: string): "dark" | "plain" | "warm" | "cool" {
  const rgb = (h: string) => {
    const x = h.replace("#", "");
    const f = x.length === 3 ? x.split("").map((c) => c + c).join("") : x.slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) / 255) as [number, number, number];
  };
  const [br, bg, bb] = rgb(lightBg);
  if (0.2126 * br + 0.7152 * bg + 0.0722 * bb < 0.35) return "dark";
  const [r, g, b] = rgb(accent);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  if (mx - mn < 0.15) return "plain";
  let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
  h *= 60;
  if (h < 0) h += 360;
  return h < 90 || h >= 330 ? "warm" : "cool";
}

/** A look's ground on its card: its own paper in the current mode, a shade toward its ink (the Mac's
 *  `lookStage`). */
function stageOf(tokens?: ThemeTokens): string {
  const m = (tokens ?? PEBBLE_TOKENS)[currentMode()];
  return `color-mix(in srgb, ${m.bg} 94%, ${m.ink})`;
}

/** lookChar in this language for a look's tokens (none: Pebble, with 默认). */
function charWords(tokens?: ThemeTokens): string {
  if (!tokens) return t("plugins.char.default", t(`plugins.char.${lookChar(PEBBLE_TOKENS.light.bg, PEBBLE_TOKENS.light.accent)}`));
  return t(`plugins.char.${lookChar(tokens.light.bg, tokens.light.accent)}`);
}

/** Batch E: the chosen look says 正在用 once; the ring in accent is the state, not a done check. */
function OnTag() {
  return (
    <span class="plug-on" role="status">
      {t("plugins.on")}
    </span>
  );
}

/** Batch E: a look's card is the Look pane's own conversation in that look's tokens — the partner's
 *  clay stone, the person's line, the reply and what it noted. The miniature is inset evenly on all
 *  four sides of the stage (the Mac's `lookArt`), so it is whole and centred, never cut off. */
function LookStage({ tokens, locked }: { tokens?: ThemeTokens; locked?: boolean }) {
  const sp = A.speakerFor();
  // D802: the same paper Look's tiles draw with (miniVars), so a look is shown one way.
  const v = miniVars(tokens);
  return (
    <>
      <div class="plug-preview" style={v} aria-hidden="true">
        <Stone look={sp.wear.look ?? "sand"} figure={sp.wear.figure} size={34} />
        <span class="pp-talk">
          <span class="pp-you">{t("settings.preview.user")}</span>
          <span class="pp-reply">{t("settings.preview.reply")}</span>
          <span class="pp-noted">
            <svg width="12" height="12" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 10.5l3.5 3.5L15 6.5" />
            </svg>
            {t("settings.preview.noted")}
          </span>
        </span>
      </div>
      {locked && <LockMark />}
    </>
  );
}

function LockMark() {
  return (
    <svg class="plug-lock" width="28" height="28" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="4.5" y="9" width="11" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" />
      <path d="M7 9V6.8a3 3 0 0 1 6 0V9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
}

/** D742 (research/257 #3): the key of one plugin's 回到上一个版本 in the D715 book. */
const backKey = (id: string) => `plugin-back:${id}`;

/** 回到上一个版本 / Go back to the previous version: busy in the frame it lands in (D715), until
 *  the answer, a no with its why, or the wait's gentle line. A second tap sends nothing. */
function goBack(id: string, look: boolean) {
  if (!A.acts.begin(backKey(id), Date.now())) return;
  setTimeout(() => A.changed(), ACT_WAIT_MS + 60);
  A.send(look ? { t: "theme_rollback", id } : { t: "import_rollback", id });
  A.changed();
}

/** A rollback's answer: the line says where it is now, or why it couldn't. */
function backAnswer(f: { id: string; ok: boolean; error?: string; version?: string }, look: boolean) {
  if (f.ok) {
    A.acts.done(backKey(f.id));
    const name = look ? lookName(TH.frame?.themes.find((r) => r.id === f.id)?.name ?? { en: f.id }) : (IM.frame?.sources.find((s) => s.id === f.id)?.app ?? f.id);
    say(look ? "plugins:looks" : "plugins:importers", t("plugins.rolledBack", name, f.version ?? ""));
    return;
  }
  const k = `plugins.rollback.why.${f.error ?? "failed"}`;
  A.acts.fail(backKey(f.id), t("plugins.rollback.failed", A.L.t(k) !== k ? t(k) : t("plugins.rollback.why.failed")));
}

/** The ⋯ on an installed card: where it came from, Import for an importer, 回到上一个版本 when an
 *  update kept the one before, and Remove. */
function CardMore({ id, name, url, importer, previous }: { id: string; name: string; url?: string; importer?: boolean; previous?: string }) {
  const at = useRef<HTMLSpanElement>(null);
  const open = MK.more === id;
  return (
    <span class={`plug-more${open ? " open" : ""}`} ref={at}>
      <MoreButton label={t("plugins.more")} open={open} onClick={() => ((MK.more = open ? undefined : id), A.changed())} />
      {open &&
        createPortal(
          <Menu class="pmenu plug-menu" label={name} anchor={at} onClose={() => ((MK.more = undefined), A.changed())}>
            {url && (
              <MenuHead>
                <span class="import-avail-url">{url}</span>
              </MenuHead>
            )}
            {importer && <MenuItem onClick={() => ((MK.more = undefined), landOn("import", [name]))}>{t("plugins.open.import")}</MenuItem>}
            {previous && (
              <MenuItem disabled={A.acts.busy(backKey(id))} onClick={() => ((MK.more = undefined), goBack(id, !importer))}>
                {t("plugins.rollback")}
              </MenuItem>
            )}
            {(url || importer || previous) && <MenuSep />}
            <MenuItem danger onClick={() => ((MK.more = undefined), (MK.removing = id), A.changed())}>
              {t("plugins.remove")}
            </MenuItem>
          </Menu>,
          document.body,
        )}
    </span>
  );
}

/** The two answers to a removal asked in place (the ask itself is the card's or the row's line). */
function RemoveAsk({ about, go }: { about: string; go: () => void }) {
  return (
    <span class="g-acts plug-ask" role="group" aria-label={about}>
      <Btn kind="text" size="sm" label={t("plugins.remove.no")} onClick={() => ((MK.removing = undefined), A.changed())} />
      <DangerButton label={t("plugins.remove")} about={about} onClick={go} />
    </span>
  );
}

const withdrawn = (id: string) => !!IM.frame?.withdrawn?.includes(id);
const repoUrl = (id?: string) => IM.frame?.repositories?.find((r) => r.id === id)?.url;

/** Pebble: always first, always installed, the way back. */
function PebbleCard() {
  const f = TH.frame;
  const on = !f || f.active === "pebble";
  return (
    <PluginCard
      id="pebble"
      name="Pebble"
      on={on}
      art={<LookStage />}
      stage={stageOf()}
      char={charWords()}
      foot={
        on ? (
          <OnTag />
        ) : (
          <span class="g-acts">
            <Btn kind="secondary" size="sm" label={t("plugins.wear")} about="Pebble" onClick={() => A.send({ t: "theme_set", id: "pebble" })} />
          </span>
        )
      }
    />
  );
}

/** An installed look: worn, or one tap to wear (and a try first). */
function InstalledLookCard({ r }: { r: ThemeRow }) {
  const name = lookName(r.name);
  const busy = !!MK.busy[r.id];
  const newer = IM.frame?.lookUpdates?.[r.id];
  const locked = r.problem === "hash_mismatch";
  const wearIt = () => {
    MK.busy[r.id] = true;
    A.send(r.consented ? { t: "theme_set", id: r.id } : { t: "theme_consent", id: r.id });
    A.changed();
  };
  let line: string | undefined;
  let bad = false;
  const going = A.acts.busy(backKey(r.id));
  const backErr = A.acts.err(backKey(r.id));
  if (locked) (line = t("plugins.locked")), (bad = true);
  else if (r.problem) (line = t("plugins.cant", t(`plugins.cant.${r.problem}`))), (bad = true);
  else if (backErr) (line = backErr), (bad = true);
  else if (withdrawn(r.id)) line = t("plugins.withdrawn");
  else if (newer) line = t("plugins.newer");
  let foot;
  if (going)
    foot = (
      <span class="g-acts">
        <Btn kind="secondary" size="sm" label={t("plugins.rollback.busy")} about={name} busy onClick={() => {}} />
      </span>
    );
  else if (MK.removing === r.id) {
    line = t(r.active ? "plugins.remove.look.on" : "plugins.remove.look", name);
    bad = false;
    foot = (
      <RemoveAsk
        about={name}
        go={() => {
          MK.removing = undefined;
          A.send({ t: "theme_remove", id: r.id });
          say("plugins:looks", t("plugins.removed", name));
          A.changed();
        }}
      />
    );
  } else if (!r.problem)
    foot = (
      <span class="g-acts">
        {r.active ? <OnTag /> : <Btn kind="text" size="sm" label={t("plugins.try")} about={name} onClick={() => r.theme && startTry({ id: r.id, name, tokens: r.theme.tokens, installed: true })} />}
        {newer && r.repoId ? (
          <Btn kind="secondary" size="sm" label={busy ? t("plugins.installing") : t("plugins.update")} about={name} busy={busy} fill onClick={() => ((MK.busy[r.id] = true), A.send({ t: "theme_install", source: r.repoId!, id: r.id }), A.changed())} />
        ) : (
          !r.active && <Btn kind="secondary" size="sm" label={t("plugins.wear")} about={name} busy={busy} onClick={wearIt} />
        )}
      </span>
    );
  return (
    <PluginCard
      id={r.id}
      name={name}
      on={r.active}
      locked={locked}
      art={<LookStage tokens={r.theme?.tokens} locked={locked} />}
      stage={locked ? undefined : stageOf(r.theme?.tokens)}
      char={r.theme ? charWords(r.theme.tokens) : ""}
      trust={locked ? "" : trustWord(!!r.official, !!r.reviewed, !!r.repoId)}
      line={line}
      bad={bad}
      more={<CardMore id={r.id} name={name} url={repoUrl(r.repoId)} previous={r.previous?.version} />}
      foot={foot}
    />
  );
}

/** A look a repository lists: try it, or install and wear it. A look reads nothing, so no sheet. */
function OfferedLookCard({ l }: { l: ImportAvailableLook }) {
  const name = lookName(l.name);
  const busy = !!MK.busy[l.id];
  const locked = l.problem === "hash_mismatch";
  const line = locked ? t("plugins.locked") : l.problem ? t("plugins.cant", t(`plugins.cant.${l.problem}`)) : MK.err[l.id];
  return (
    <PluginCard
      id={l.id}
      name={name}
      locked={locked}
      art={<LookStage tokens={l.theme?.tokens} locked={locked} />}
      stage={locked ? undefined : stageOf(l.theme?.tokens)}
      char={l.theme ? charWords(l.theme.tokens) : ""}
      trust={locked ? "" : trustWord(!!l.official, !!l.reviewed, true)}
      line={line}
      bad={!!line}
      foot={
        !l.problem && (
          <span class="g-acts">
            <Btn kind="text" size="sm" label={t("plugins.try")} about={name} disabled={busy} onClick={() => l.theme && startTry({ id: l.id, name, tokens: l.theme.tokens, source: l.source, installed: false })} />
            <Btn
              kind="secondary"
              size="sm"
              label={busy ? t("plugins.installing") : t("plugins.install")}
              about={name}
              busy={busy}
              fill
              onClick={() => {
                MK.busy[l.id] = true;
                delete MK.err[l.id];
                A.send({ t: "theme_install", source: l.source, id: l.id });
                A.changed();
              }}
            />
          </span>
        )
      }
    />
  );
}

/** An installed importer's one fact: how many conversations it brought in, or a fault in its place. */
function importerFact(r: ImportSourceRow): { line: string; bad: boolean } {
  if (r.problem === "hash_mismatch") return { line: t("plugins.locked"), bad: true };
  const backErr = A.acts.err(backKey(r.id));
  if (backErr) return { line: backErr, bad: true };
  // D742 (research/257 #3): the new version's first run didn't work; the way back is the row's action.
  if (r.firstRunFailed && r.previous) return { line: t("plugins.newFailed"), bad: true };
  if (r.state !== "ready" && r.state !== "looking") return { line: t(`imports.problem.${r.problem ?? "failed"}`), bad: true };
  if (withdrawn(r.id)) return { line: t("plugins.withdrawn"), bad: false };
  if (r.update) return { line: t("plugins.newer"), bad: false };
  if (!r.consented || !r.imported) return { line: t("plugins.imp.none"), bad: false };
  return { line: r.imported === 1 ? t("plugins.imp.count.one") : t("plugins.imp.count", r.imported), bad: false };
}

/** An installed importer as one row of the importers' card: its app's mark, its name, one fact, and
 *  已装 (or 更新, or 带进来) with its ⋯. The Mac's `installedImporterRow`. */
function InstalledImporterRow({ r }: { r: ImportSourceRow }) {
  const busy = !!IM.installing[r.id] || !!IM.updating[r.id] || !!r.running;
  const trust = trustWord(!!r.official, !!r.reviewed, !!(r.repo && IM.frame?.repositories?.some((x) => x.url === r.repo)));
  let { line, bad } = importerFact(r);
  const going = A.acts.busy(backKey(r.id));
  const failedNew = !!(r.firstRunFailed && r.previous);
  let acts;
  if (going || failedNew)
    acts = (
      <span class="g-acts plug-row-acts">
        {going ? (
          <Btn kind="secondary" size="sm" label={t("plugins.rollback.busy")} about={r.app} busy onClick={() => {}} />
        ) : (
          <Btn kind="secondary" size="sm" label={t("plugins.rollback")} about={r.app} onClick={() => goBack(r.id, false)} />
        )}
        <CardMore id={r.id} name={r.app} url={r.repo} importer previous={r.previous?.version} />
      </span>
    );
  else if (MK.removing === r.id) {
    line = t(r.imported === 0 ? "imports.remove.ask.none" : r.imported === 1 ? "imports.remove.ask.one" : "imports.remove.ask", r.imported);
    bad = false;
    acts = (
      <RemoveAsk
        about={r.app}
        go={() => {
          MK.removing = undefined;
          A.send({ t: "import_remove", id: r.id });
          say("plugins:importers", t("plugins.removed", r.app));
          A.changed();
        }}
      />
    );
  } else
    acts = (
      <span class="g-acts plug-row-acts">
        {trust && <Tag text={trust} />}
        {bad ? null : r.update ? (
          <Btn kind="secondary" size="sm" label={busy ? t("plugins.installing") : t("plugins.update")} about={r.app} busy={busy} fill onClick={() => ((IM.updating[r.id] = true), A.send({ t: "import_update", id: r.id }), A.changed())} />
        ) : !r.consented ? (
          <Btn kind="secondary" size="sm" label={t("plugins.imp.bring")} about={r.app} onClick={() => ((IM.sheet = r.id), (IM.ticked = false), A.changed())} />
        ) : (
          <small class="plug-installed">{t("plugins.installed")}</small>
        )}
        <CardMore id={r.id} name={r.app} url={r.repo} importer previous={r.previous?.version} />
      </span>
    );
  return (
    <GRow tile={<ImportTile app={r.app} icon={r.icon} faded={bad} />} title={r.app} line={line} tone={bad ? "bad" : undefined} cls="plug-row">
      {acts}
    </GRow>
  );
}

/** D-PENDING: the Sites shelf's own state: the rows as the home last said, and an install or a
 *  removal in flight (per id) until the next rows show it. */
export const SP: { rows?: SourcePluginRow[]; busy: Record<string, boolean>; err: Record<string, string> } = { busy: {}, err: {} };

function onSourcePluginsFrame(f: SourcePluginsServerFrame) {
  if (f.t === "source_plugins") {
    SP.rows = f.rows;
    for (const r of f.rows) if (SP.busy[r.id]) delete SP.busy[r.id];
  } else {
    delete SP.busy[f.id];
    const k = `plugins.cant.${f.error ?? "failed"}`;
    if (!f.ok) SP.err[f.id] = t("plugins.cant", A.L.t(k) !== k ? t(k) : t("plugins.cant.failed"));
    else {
      delete SP.err[f.id];
      const name = SP.rows?.find((r) => r.id === f.id)?.name.en ?? f.id;
      if (f.op === "install") say("plugins:sites", t("plugins.site.added", name));
    }
  }
  A.changed();
}
A.onSourcePluginsFrame = onSourcePluginsFrame;

/** D-PENDING: a public site's mark: its own colour and letter, drawn (a table by id; any other
 *  site its first letter on the raised surface). */
const SITE_MARKS: Record<string, { bg: string; ink: string; letter: string }> = { hackernews: { bg: "#FF6600", ink: "#FFFFFF", letter: "Y" } };
export function SiteMark({ id, name }: { id: string; name: string }) {
  const m = SITE_MARKS[id] ?? { bg: "var(--surface-raised)", ink: "var(--ink)", letter: name.slice(0, 1).toUpperCase() };
  return (
    <svg class="site-mark" width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="9" fill={m.bg} />
      <text x="18" y="24.5" text-anchor="middle" font-size="18" font-weight="700" fill={m.ink}>
        {m.letter}
      </text>
    </svg>
  );
}

/** D-PENDING: one public site on the Sites shelf: its mark, its name, the one line of what it may do,
 *  and 安装 (no sheet: the line is the whole consent), or 已装 with 删掉 behind its ⋯. */
function SiteRow({ r }: { r: SourcePluginRow }) {
  const name = r.name.en;
  const busy = !!SP.busy[r.id];
  const err = SP.err[r.id];
  let line = err ?? t("plugins.site.line", name);
  let acts;
  if (MK.removing === r.id) {
    line = t("plugins.site.remove.ask", name);
    acts = (
      <RemoveAsk
        about={name}
        go={() => {
          MK.removing = undefined;
          SP.busy[r.id] = true;
          A.send({ t: "source_plugin_remove", id: r.id });
          say("plugins:sites", t("plugins.removed", name));
          A.changed();
        }}
      />
    );
  } else if (r.installed)
    acts = (
      <span class="g-acts plug-row-acts">
        <small class="plug-installed">{t("plugins.installed")}</small>
        <CardMore id={r.id} name={name} url={r.host} />
      </span>
    );
  else
    acts = (
      <span class="g-acts plug-row-acts">
        <Btn
          kind="secondary"
          size="sm"
          label={busy ? t("plugins.installing") : t("plugins.install")}
          about={name}
          busy={busy}
          fill
          onClick={() => {
            SP.busy[r.id] = true;
            delete SP.err[r.id];
            A.send({ t: "source_plugin_install", id: r.id });
            A.changed();
          }}
        />
      </span>
    );
  return (
    <GRow tile={<SiteMark id={r.id} name={name} />} title={name} line={line} tone={err ? "bad" : undefined} cls="plug-row">
      {acts}
    </GRow>
  );
}

/** An importer a repository lists: whether its app is on this computer, and 装上, which opens the
 *  consent sheet first. The Mac's `availableImporterRow`. */
function OfferedImporterRow({ a }: { a: ImportAvailable }) {
  const busy = !!IM.installing[a.id];
  const locked = a.problem === "hash_mismatch";
  const trust = trustWord(!!a.official, !!a.reviewed, true);
  const err = IM.err[a.id];
  const line = locked ? t("plugins.locked") : err ? err : t(a.detected ? "imports.avail.detected" : "imports.avail.away");
  const can = importerCanInstall(a);
  return (
    <GRow tile={<ImportTile app={a.app} icon={a.icon} faded={locked} />} title={a.app} line={line} tone={locked || err ? "bad" : undefined} cls="plug-row">
      <span class="g-acts plug-row-acts">
        {trust && <Tag text={trust} />}
        {can && <Btn kind="secondary" size="sm" label={busy ? t("plugins.installing") : t("plugins.install")} about={a.app} busy={busy} fill onClick={() => ((IM.sheet = a.id), (IM.ticked = false), A.changed())} />}
      </span>
    </GRow>
  );
}

/** The consent sheet, for anything that reads or runs: the card's art, 它会 / 它不会, where it comes
 *  from, who made it, and 装上 / 先不装. An unreviewed online reader ticks its second line first. */
/** What is true on Plugins now (D475, D731): the look in use, then how many looks and importers
 *  can still be installed; or that the official repository can't be reached. Each fact its own
 *  sentence. The Mac's `pluginsSay`. */
export function marketSay(): string {
  const th = TH.frame;
  const im = IM.frame;
  if (!th) return "";
  const wearing = t("say.plugins.wearing", activeThemeName());
  const off = im?.repositories?.find((r) => r.official);
  if (off?.state === "failed") return t("say.plugins.two", wearing, t("say.plugins.market.offline"));
  if (!im) return wearing;
  if (!off || off.state === "looking") return t("say.plugins.two", wearing, t("say.plugins.looking"));
  const looks = (im.looks ?? []).filter((l) => !l.problem).length;
  const imps = (im.available ?? []).filter((a) => !a.problem && a.detected).length;
  const sites = (SP.rows ?? []).filter((r) => !r.installed).length;
  const n = (key: string, k: number) => (k === 1 ? t(`${key}.one`) : t(key, k));
  // Each kind that still has something to install, in the shelves' order (D-PENDING: and sites).
  const parts = [looks && n("plugins.n.looks", looks), imps && n("plugins.n.importers", imps), sites && n("plugins.n.sites", sites)].filter((x): x is string => !!x);
  const can = parts.length === 3 ? t("say.plugins.can.three", ...parts) : parts.length === 2 ? t("say.plugins.can.two", ...parts) : parts.length === 1 ? t("say.plugins.can.one", parts[0]) : t("say.plugins.can.none");
  return t("say.plugins.two", wearing, can);
}

/** D741: the dev look's line in this language: the local look's name, the look Stop goes back
 *  to. Undefined when `ducter plugin dev` isn't wearing anything. The Mac's `devLineWords`. */
export function devLineWords(): { title: string; note: string; stop: string } | undefined {
  const d = TH.frame?.dev;
  if (!d) return undefined;
  const was = d.was === "pebble" ? undefined : TH.frame?.themes.find((r) => r.id === d.was);
  return { title: t("plugins.dev.on", lookName(d.name)), note: t("plugins.dev.note", was ? lookName(was.name) : "Pebble"), stop: t("plugins.dev.stop") };
}

/** D741: while `ducter plugin dev` wears a local look, one quiet row above the looks says so,
 *  with 停止 / Stop (back to the look before). The dev look is never a card. */
export function DevLine() {
  const w = devLineWords();
  if (!w) return null;
  return (
    <div class="set-card chat-app g-group plug-dev" role="status">
      <GRow cls="flat" title={w.title} line={w.note}>
        <Btn kind="secondary" size="sm" label={w.stop} about={w.title} onClick={() => A.send({ t: "theme_dev_stop" })} />
      </GRow>
    </div>
  );
}

/** The try bar while a look is worn for a moment (Esc and 换回 put the worn look back). */
function Trying() {
  const x = MK.trying;
  useEffect(() => {
    if (!x) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && endTry();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [x?.id]);
  if (!x) return null;
  const m = x.tokens[currentMode()];
  return createPortal(
    <TryBar
      mark={<span class="try-pebble" style={{ background: m.accent }} />}
      title={t("plugins.try.on", x.name)}
      note={t("plugins.try.note")}
      ms={reduced() ? 0 : Math.max(0, x.until - Date.now())}
      back={t("plugins.try.back", activeThemeName())}
      keep={t("plugins.try.keep")}
      onBack={endTry}
      onKeep={keepTry}
    />,
    document.body,
  );
}

/** Settings › 插件 / Plugins (D731): the looks as one grid of equal cards, the importers as rows
 *  in one card, a line for what comes later, the repositories at the foot. */
export function Market() {
  const [, bump] = useState(0);
  // Leaving the pane ends a try: nothing installs that wasn't kept.
  useEffect(() => () => endTry(), []);
  // An install in flight ends when the frames show it installed (or its answer failed).
  useEffect(() => {
    for (const id of Object.keys(MK.busy)) {
      const installed = TH.frame?.themes.some((r) => r.id === id && (!IM.frame?.lookUpdates?.[id] || r.version === IM.frame.lookUpdates[id])) || IM.frame?.sources.some((s) => s.id === id && !s.running && !s.update);
      if (installed) delete MK.busy[id];
      // A failed install or bring-in says why on its card, once.
      if (IM.err[id]) {
        delete MK.busy[id];
        MK.err[id] = IM.err[id]!;
      }
    }
    bump((n) => n + 1);
  }, [TH.frame, IM.frame]);
  const th = TH.frame;
  const im = IM.frame;
  const lookCards = [<PebbleCard key="pebble" />, ...(th?.themes ?? []).filter((r) => !r.dev).map((r) => <InstalledLookCard key={r.id} r={r} />), ...(im?.looks ?? []).map((l) => <OfferedLookCard key={l.id} l={l} />)];
  const impIn = im?.sources ?? [];
  const impOut = im?.available ?? [];
  return (
    <section class="set market">
      <section class="set plug-shelf" aria-label={t("plugins.shelf.looks")} data-shelf="looks">
        <h3>{t("plugins.shelf.looks")}</h3>
        <p class="g-note">{t("plugins.shelf.looks.note")}</p>
        <DevLine />
        <div class={`plug-grid${lookCards.length < 2 ? " one" : ""}`}>{lookCards}</div>
        <Said k="plugins:looks" />
      </section>
      {impIn.length + impOut.length > 0 && (
        <section class="set plug-shelf" aria-label={t("plugins.shelf.importers")} data-shelf="importers">
          <h3>{t("plugins.shelf.importers")}</h3>
          <p class="g-note">{t("plugins.shelf.importers.note")}</p>
          <div class="set-card chat-app g-group plug-rows">
            {impIn.map((r) => (
              <InstalledImporterRow key={r.id} r={r} />
            ))}
            {impOut.map((a) => (
              <OfferedImporterRow key={a.id} a={a} />
            ))}
          </div>
          <Said k="plugins:importers" />
        </section>
      )}
      {!!SP.rows?.length && (
        <section class="set plug-shelf" aria-label={t("plugins.shelf.sites")} data-shelf="sites">
          <h3>{t("plugins.shelf.sites")}</h3>
          <p class="g-note">{t("plugins.shelf.sites.note")}</p>
          <div class="set-card chat-app g-group plug-rows">
            {SP.rows.map((r) => (
              <SiteRow key={r.id} r={r} />
            ))}
          </div>
          <Said k="plugins:sites" />
        </section>
      )}
      <p class="g-note market-coming">{t("plugins.coming.note")}</p>
      {im && <Repositories />}
      <ImportSheet />
      <Trying />
    </section>
  );
}

/** A theme answer for Plugins: an install that failed says why on its card; a rollback says
 *  where the look is now. */
export function marketThemeAnswer(f: { id: string; op: string; ok: boolean; error?: string; version?: string }) {
  if (f.op === "rollback") return backAnswer(f, true);
  if (f.op !== "install") return;
  delete MK.busy[f.id];
  if (!f.ok) {
    const k = `plugins.cant.${f.error ?? "failed"}`;
    MK.err[f.id] = t("plugins.cant", A.L.t(k) !== k ? t(k) : t("plugins.cant.failed"));
  }
}

MARKET.say = marketSay;
MARKET.pane = Market;
TH.answer = marketThemeAnswer;
IM.answer = (f) => backAnswer(f, false);

