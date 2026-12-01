// (private research, 2026-11-28) phase 1 (D673): Settings › 外观和声音 / Look and sound lists the installed
// themes with a live preview tile each, and 换回 Pebble / Back to Pebble is always one tap away.
// The same rows appear in Settings › 插件 / Plugins. The consent card says the host's own literal
// lines, one fact each (D291). Each tile shows its own theme in the paper the window is in now.
import { PEBBLE_TOKENS, type ThemesServerFrame, type ThemesView, type ThemeRow, type ThemeTokens } from "@ducter/protocol";
import { words } from "@ducter/protocol/src/lang.ts";
import { useEffect } from "preact/hooks";
import { A } from "./app.ts";
import { AddRow, Btn, LinkBtn } from "./controls.tsx";
import { GFoot, GRow, Waiting } from "./set-grid.tsx";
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

/** Five of a paper's colours, as a theme's mark (D622's clay tile). */
function Swatches({ m }: { m: { bg: string; accent: string; ink: string; decide: { surface: string }; ok: { surface: string } } }) {
  return (
    <span class="theme-tile" aria-hidden="true">
      <i style={{ background: m.bg }} />
      <i style={{ background: m.decide.surface }} />
      <i style={{ background: m.accent }} />
      <i style={{ background: m.ok.surface }} />
      <i style={{ background: m.ink }} />
    </span>
  );
}

/** A theme's mark in the current paper. */
function ThemeTile({ r }: { r: ThemeRow }) {
  const m = r.theme?.tokens[currentMode()];
  if (!m) return <span class="theme-tile" aria-hidden="true" />;
  return <Swatches m={m} />;
}

/** Pebble's mark in the current paper. */
function PebbleTile() {
  return <Swatches m={PEBBLE_TOKENS[currentMode()]} />;
}

/** One theme's row: its mark, its name, its state, and the one tap that applies it. */
function ThemeRowRow({ r }: { r: ThemeRow }) {
  const showConsent = TH.consent[r.id];
  const apply = () => {
    TH.busy[r.id] = true;
    A.send({ t: "theme_set", id: r.id });
    A.changed();
  };
  return (
    <section class="theme-row">
      <GRow cls="flat" tile={<ThemeTile r={r} />} title={words(r.name, A.L.lang)} line={r.active ? t("theme.active") : r.author ? t("theme.author", r.author) : ""}>
        {!r.active && r.consented && <Btn kind="secondary" size="sm" label={t("theme.use")} onClick={apply} />}
        {!r.active && !r.consented && <Btn kind="secondary" size="sm" label={t("theme.install")} onClick={() => (TH.consent[r.id] = true, A.changed())} />}
      </GRow>
      {showConsent && (
        <div class="theme-consent" role="group" aria-label={r.name.en}>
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
      )}
    </section>
  );
}

/** The docs page that says how a look is added (`ducter plugin add`), for the pane's one way forward. */
const PLUGINS_DOCS = "https://ducter.ai/docs/plugins";

/** Pebble's row: in use, or 换回 Pebble / Back to Pebble as the one tap. */
function PebbleRow({ on }: { on: boolean }) {
  return (
    <GRow cls="flat" tile={<PebbleTile />} title="Pebble" line={on ? t("theme.active") : t("settings.look.back.note")}>
      {!on && <Btn kind="secondary" size="sm" label={t("settings.look.back")} onClick={() => A.send({ t: "theme_set", id: "pebble" })} />}
    </GRow>
  );
}

/** The looks as one group (D673), titled above its card as every group is (D582, the Mac's
 *  Look): Pebble first, then each installed look; with none installed, the card's foot says where
 *  one will appear and how one is added. */
function ThemesGroup({ foot, title }: { foot: boolean; title: string }) {
  const f = TH.frame;
  const rows = (f?.themes ?? []).filter((r) => !r.dev);
  return (
    <section class="set themes-set">
      <h3>{t(title)}</h3>
      {/* Batch E: the trust line belongs to an installed look, never to the built-in Pebble. */}
      {rows.length > 0 && <p class="g-note">{t("settings.look.themes.note")}</p>}
      <div class="set-card chat-app g-group themes-card">
        <PebbleRow on={!f || f.active === "pebble"} />
        {rows.map((r) => (
          <ThemeRowRow key={r.id} r={r} />
        ))}
        {foot && rows.length === 0 && (
          <GFoot note={t("plugins.none")}>
            <LinkBtn kind="text" size="sm" href={PLUGINS_DOCS} label={t("plugins.how")} />
          </GFoot>
        )}
        <AddRow label={t("settings.look.more")} onClick={() => ((A.sheet = { kind: "settings", page: "plugins" }), A.changed())} />
      </div>
    </section>
  );
}

/** The installed themes, Pebble first (换回 Pebble always one tap away). */
export function LookThemes() {
  useEffect(() => {
    if (A.S.welcomed) A.send({ t: "themes" });
  }, [A.S.welcomed]);
  return <ThemesGroup foot={false} title="settings.look.themes" />;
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
      A.send({ t: "agents" });
    }
  }, [A.S.welcomed]);
  const Pane = MARKET.pane;
  if (!TH.frame || !Pane) return <Waiting text={t("imports.state.looking")} />;
  return <Pane />;
}
