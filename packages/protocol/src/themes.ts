// (private research, 2026-11-28) phase 1 (D673): Settings › 外观和声音 / Look and sound lists the installed
// themes, one live preview tile each, and 换回 Pebble / Back to Pebble is always one tap away.
// The same frame also feeds Settings › 插件 / Plugins' theme rows. The active theme is shared on
// the home, so the web and the Mac agree; `pebble` is the shipped default and is never installed.
import type { ThemeManifest } from "./theme.ts";

/** One installed theme's row: its mark (a drawn tile of its colours), name, and its own facts. */
export interface ThemeRow {
  id: string;
  name: { en: string; zh?: string };
  author?: string;
  version: string;
  /** The person said yes once; switching back to it doesn't ask again. */
  consented: boolean;
  /** This theme is applied now. */
  active: boolean;
  reviewed: boolean;
  unreviewed: boolean;
  /** D678 (D677 part 4): hash_mismatch — its files changed after they were pinned. */
  problem?: "broken" | "needs_newer" | "contrast" | "hash_mismatch";
  detail?: string;
  /** D678 (D677 part 4): the manifest's one plain line, for Plugins' card. */
  summary?: { en: string; zh?: string };
  /** Installed from Ducter's official repository (the card's 官方 / Official mark). */
  official?: boolean;
  /** Installed from a repository (its id), so Plugins can say whether it was withdrawn. */
  repoId?: string;
  /** The resolved theme (missing tokens already fall back to Pebble), for the preview and apply. */
  theme?: ThemeManifest;
  /** D742 (research/257 #3): the version before the last update is kept, so the card's ⋯
   *  offers 回到上一个版本 / Go back to the previous version. */
  previous?: { version: string };
  /** D741: the look `ducter plugin dev` wears from a local folder: worn like any row (its id
   *  is `active`), never installed, never on a shelf; Plugins shows it as one quiet line instead. */
  dev?: boolean;
}

/** D741: the local look `ducter plugin dev <dir>` wears for now, and the look it returns to. */
export interface ThemeDevLook {
  /** The dev row's id (`dev:<manifest id>`), also the view's `active` while it is on. */
  id: string;
  name: { en: string; zh?: string };
  /** The folder it is worn from (the author's own, on the home's computer). */
  dir: string;
  /** The look in use before ("pebble" or an installed id); Stop returns to it. */
  was: string;
}

/** What Look and sound and Plugins read, one frame, kept current on every change. */
export interface ThemesView {
  /** "pebble", or an installed theme's id; the dev look's id while `ducter plugin dev` runs. */
  active: string;
  themes: ThemeRow[];
  /** D741: a local look worn by `ducter plugin dev`, nothing installed. */
  dev?: ThemeDevLook;
}

export type ThemesClientFrame =
  // Subscribe; answered with a themes frame and again on every change.
  | { t: "themes" }
  // 换回 Pebble / Back to Pebble, or pick an installed theme (the person's tap).
  | { t: "theme_set"; id: string }
  // The consent card's 装上 / Install: keep the consent, then apply.
  | { t: "theme_consent"; id: string }
  // 删掉这个主题 / Remove this theme (a removal reverts to Pebble).
  | { t: "theme_remove"; id: string }
  // D678 (D677 part 4): Plugins' 装上 / Install (or 留着 / Keep after 试试 / Try it) on a look a
  // repository lists: install at the index's pin, keep the consent (a look reads nothing; the card
  // said so), and wear it. On an installed look whose repository lists a newer version, it updates.
  | { t: "theme_install"; source: string; id: string }
  // D742 (research/257 #3): 回到上一个版本 / Go back to the previous version, from the card's ⋯.
  | { t: "theme_rollback"; id: string }
  // D741: `ducter plugin dev <dir>` wears a local look (the home re-reads it on every save) or
  // stops it. Only the CLI on the home's own computer, holding the home's dev key, may send it; a
  // paired device, an app's page or a plugin is refused.
  | { t: "plugin_dev"; op: "wear" | "stop"; dir?: string; key: string }
  // D741: Plugins' 停止 / Stop on the dev look's line: back to the look in use before. Any
  // client may stop it (it only takes something temporary off).
  | { t: "theme_dev_stop" };

export type ThemesServerFrame =
  | ({ t: "themes" } & ThemesView)
  // The answer to a set, consent or remove; the themes frame that follows carries the new rows.
  | { t: "theme_answer"; id: string; op: "set" | "consent" | "remove" | "install" | "rollback"; ok: boolean; active?: string; error?: string; detail?: string; /** rollback: the version now in place, and the one gone back from. */ version?: string; from?: string }
  // D741: to the CLI running `plugin dev`: worn (wear), worn again after a save (reload), a
  // save that didn't pass (ok false: the last good look stays on), or stopped (by Settings, by
  // `--stop`, by another dev run, or by a look picked in Settings).
  | { t: "plugin_dev_answer"; op: "wear" | "reload" | "stop" | "stopped"; ok: boolean; name?: { en: string; zh?: string }; error?: string; detail?: string; by?: "settings" | "cli" | "another" | "look" };
