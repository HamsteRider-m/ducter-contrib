// (private research, 2026-11-28) phase 1 (D673): Settings › 外观和声音 / Look and sound lists the installed
// looks as tiles, each its own window in miniature (D802), and Pebble is always one tap away.
// Settings › 插件 / Plugins shows the same window larger. The consent card says the host's own literal
// lines, one fact each (D291). Each tile shows its own theme in the paper the window is in now.
import { PEBBLE_TOKENS, type ThemesServerFrame, type ThemesView, type ThemeRow, type ThemeTokens } from "@ducter/protocol";
import { words } from "@ducter/protocol/src/lang.ts";
import { useEffect } from "preact/hooks";
import { A } from "./app.ts";
import { AddRow, Btn, LookTiles, type LookTile } from "./controls.tsx";
import { Waiting } from "./set-grid.tsx";
import { Stone } from "./partners.tsx";
import { applyThemeTokens, currentMode, savedPaper, saveTheme, themeCss, wornCss } from "./theme.ts";
import { tellLook, tellPaper } from "./native.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** What Look and sound and Plugins know; the home's frames keep it current. */
export const TH: {
  frame?: Extract<ThemesServerFrame, { t: "themes" }>;
  consent: Record<string, boolean>;
  busy: Record<string, boolean>;
  /** D678 (D677 part 4): a look is being tried on Plugins; the home's frames don't undo it. */
  trying?: boolean;
  /** Plugins' own reading of a theme answer (an install that failed says why on its card). */
  answer?: (f: Extract<ThemesServerFrame, { t: "theme_answer" }>) => void;
} = { consent: {}, busy: {} };

/** Puts a look on the whole window, with a short cross-fade of the colours (none under reduced
 *  motion: the swap is instant). */
export function wear(tokens: ThemeTokens | null) {
  const root = typeof document !== "undefined" ? document.documentElement : undefined;
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (root && !still) {
    root.classList.add("theme-fade");
    setTimeout(() => root.classList.remove("theme-fade"), 420);
  }
  applyThemeTokens(tokens);
}

function applyActive(f: ThemesView) {
  if (TH.trying) return;
  const active = f.themes.find((r) => r.id === f.active);
  applyThemeTokens(active?.theme?.tokens ?? null);
}

function onThemesFrame(f: ThemesServerFrame) {
  if (f.t === "themes") {
    TH.frame = f;
    // #302: the home's look, kept for the next open's first frame (a look being tried isn't kept).
    const kept = f.themes.find((r) => r.id === f.active)?.theme?.tokens ?? null;
    // D741: a look `ducter plugin dev` wears for now is worn, never kept for the next open.
    if (!f.dev) {
      saveTheme(kept);
      tellLook(kept ? { light: kept.light.bg, dark: kept.dark.bg } : null); // and the app's own paper (Android, iPhone)
      tellPaper(savedPaper()); // D758: the app's bars follow the paper this device chose
    }
    // The page changes look only when the home's differs from what it wears: a cross-fade then (a
    // switch on another device, or a kept copy the home has since replaced), nothing when the kept
    // copy already matches (#302: no flash on open).
    const differs = (kept ? themeCss(kept) : null) !== wornCss();
    if (differs && !TH.trying) wear(kept);
    else applyActive(f);
    A.changed();
    return;
  }
  if (f.t !== "theme_answer") return; // plugin_dev_answer goes to the CLI only
  delete TH.busy[f.id];
  TH.answer?.(f);
  A.changed();
}

// Other modules import this one; app.ts is still building its one A as this file loads.
queueMicrotask(() => {
  A.onThemesFrame = onThemesFrame;
});

/** The active theme's own name (Pebble, or an installed look's), in this language. */
export function activeThemeName(): string {
  const f = TH.frame;
  if (!f || f.active === "pebble") return "Pebble";
  const r = f.themes.find((x) => x.id === f.active);
  return r ? words(r.name, A.L.lang) : "Pebble";
}

/** The consent lines in this language, one fact each, from the host's own words (i18n tables). */
function lines(r: ThemeRow): string[] {
  return [
    t("theme.consent.look"),
    t("theme.consent.layout"),
    t("theme.consent.made", r.author ?? ""),
    r.reviewed ? t("theme.reviewed") : t("theme.unreviewed"),
  ];
}

/** A look's miniature paper as the `--mw-*` vars Plugins' card and Look's tiles both draw with
 *  (`.plug-preview`, `.lt-mini`): its own tokens in the current paper, never the worn look's. */
export function miniVars(tokens?: ThemeTokens | null): Record<string, string> {
  const m = (tokens ?? PEBBLE_TOKENS)[currentMode()];
  return {
    "--mw-bg": m.bg,
    "--mw-muted": m.inkMuted,
    "--mw-line": m.line,
    "--mw-user": m.userBubble,
    "--mw-on-user": m.onUserBubble,
    "--mw-partner": m.partnerBubble,
    "--mw-on-partner": m.onPartnerBubble,
  };
}

/** The consent card under the tiles, for a look not yet agreed to. */
function ThemeConsent({ r }: { r: ThemeRow }) {
  return (
    <div class="theme-consent" role="group" aria-label={words(r.name, A.L.lang)}>
      {lines(r).map((l) => (
        <p class="small" key={l}>
          {l}
        </p>
      ))}
      <div class="row">
        <Btn kind="secondary" size="sm" label={t("theme.install")} onClick={() => ((TH.busy[r.id] = true), A.send({ t: "theme_consent", id: r.id }), A.changed())} />
        <Btn kind="text" size="sm" label={t("theme.notnow")} onClick={() => (delete TH.consent[r.id], A.changed())} />
      </div>
    </div>
  );
}

/** The looks as one group (D673), titled above its card as every group is (D582, the Mac's
 *  Look): D802, one row of tiles (LookTiles), Pebble first, then each installed look, each its
 *  own window in miniature with the one in use ringed; a look not yet agreed to opens its consent
 *  card under the tiles; 更多外观 opens Plugins. */
function ThemesGroup({ title, onWear }: { title: string; onWear: () => void }) {
  const f = TH.frame;
  const rows = (f?.themes ?? []).filter((r) => !r.dev).filter((r) => !!r.theme);
  const active = f?.active ?? "pebble";
  const sp = A.speakerFor();
  const looks: LookTile[] = [
    { id: "pebble", name: "Pebble", spoken: active !== "pebble" ? t("settings.look.back") : undefined, on: active === "pebble", vars: miniVars(null) },
    ...rows.map((r) => ({
      id: r.id,
      name: words(r.name, A.L.lang),
      on: r.id === active,
      line: r.problem === "broken" ? t("theme.broken") : r.problem === "needs_newer" ? t("theme.needsNewer") : undefined,
      vars: miniVars(r.theme?.tokens),
    })),
  ];
  const pick = (id: string) => {
    if (id === "pebble") {
      Object.keys(TH.consent).forEach((k) => delete TH.consent[k]);
      A.send({ t: "theme_set", id: "pebble" });
      onWear();
      A.changed();
      return;
    }
    const r = rows.find((x) => x.id === id);
    if (!r || r.problem || TH.busy[id]) return;
    if (!r.consented) {
      const open = !TH.consent[id];
      Object.keys(TH.consent).forEach((k) => delete TH.consent[k]);
      if (open) TH.consent[id] = true;
      A.changed();
      return;
    }
    TH.busy[id] = true;
    A.send({ t: "theme_set", id });
    onWear();
    A.changed();
  };
  const asking = rows.find((r) => TH.consent[r.id] && !r.consented);
  return (
    <section class="set themes-set">
      <h3>{t(title)}</h3>
      {/* Batch E: the trust line belongs to an installed look, never to the built-in Pebble. */}
      {rows.length > 0 && <p class="g-note">{t("settings.look.themes.note")}</p>}
      <div class="set-card chat-app g-group themes-card">
        <div class="look-tiles-row">
          <LookTiles label={t(title)} looks={looks} stone={<Stone look={sp.wear.look ?? "sand"} figure={sp.wear.figure} size={30} />} onPick={pick} />
          {asking && <ThemeConsent r={asking} />}
        </div>
        <AddRow label={t("settings.look.more")} onClick={() => ((A.sheet = { kind: "settings", page: "plugins" }), A.changed())} />
      </div>
    </section>
  );
}

/** The installed themes, Pebble first (换回 Pebble always one tap away). */
export function LookThemes({ onWear }: { onWear: () => void }) {
  useEffect(() => {
    if (A.S.welcomed) A.send({ t: "themes" });
  }, [A.S.welcomed]);
  return <ThemesGroup title="settings.look.themes" onWear={onWear} />;
}

/** What is true on Plugins now (D475: the head is the state, never what the pane is for). */
export function pluginsSay(): string {
  return MARKET.say?.() ?? "";
}

/** D678 (D677 part 4): Settings › 插件 / Plugins is the marketplace (market.tsx), which
 *  registers itself here so this module (read by Look and sound) never imports it back. */
export const MARKET: { say?: () => string; pane?: () => preact.JSX.Element } = {};

export function PluginsSettings() {
  useEffect(() => {
    if (A.S.welcomed) {
      A.send({ t: "themes" });
      A.send({ t: "imports" });
      A.send({ t: "source_plugins" });
    }
  }, [A.S.welcomed]);
  const Pane = MARKET.pane;
  if (!TH.frame || !Pane) return <Waiting text={t("imports.state.looking")} />;
  return <Pane />;
}
