// D-PENDING: source plugins, public places Ducter reads for the person with no account and no key
// (Hacker News first). On Settings › 插件 / Plugins they are rows on the 网站 / Sites shelf: the
// place's mark, the one line of what it may do (only reads, never signs in or posts), and 装上 /
// Install or, once installed, 已装 / Installed with 移除 / Remove behind its ⋯. Installed, the
// partner and every task (a routine's run included) can read it like a connection, reads only.
import type { PluginName } from "./plugins.ts";

/** One source on the shelf. */
export interface SourcePluginRow {
  id: string;
  /** The plugin's own name (a place's proper name, the same in every language). */
  name: PluginName;
  /** The one public host it reads (shown as is in the ⋯ menu). */
  host: string;
  installed: boolean;
  /** Ships with Ducter (its trust mark), rather than a repository's. */
  builtIn: boolean;
}

export type SourcePluginsClientFrame =
  | { t: "source_plugins" }
  | { t: "source_plugin_install"; id: string }
  | { t: "source_plugin_remove"; id: string };

export type SourcePluginsServerFrame =
  | { t: "source_plugins"; rows: SourcePluginRow[] }
  | { t: "source_plugin_answer"; id: string; op: "install" | "remove"; ok: boolean; error?: string };
