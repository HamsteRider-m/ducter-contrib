// D-PENDING (D677 part 4): after an install from Settings › 插件 / Plugins the partner says one
// line in the conversation instead of a toast (D296's word after a change, said where the person
// will read it next). The words are tables (D292), both languages designed together.
import { fill, words, type LangTag } from "@ducter/protocol/src/lang.ts";

const LOOK = {
  en: "I'm wearing {name} now. To go back, tap Pebble in Settings › Plugins.",
  zh: "换上{name}了。想换回来，在设置 › 插件里点 Pebble 就行。",
};
const IMPORTER = {
  en: "{app}'s importer is in: {n} conversations brought into Past tasks, read only.",
  zh: "{app} 的导入装好了，带进来 {n} 段对话，放在「做过的事」里，只读。",
};
const IMPORTER_ONE = {
  en: "{app}'s importer is in: 1 conversation brought into Past tasks, read only.",
  zh: "{app} 的导入装好了，带进来 1 段对话，放在「做过的事」里，只读。",
};
const IMPORTER_NONE = {
  en: "{app}'s importer is in; there was nothing there to bring in yet.",
  zh: "{app} 的导入装好了，那边还没有能带进来的对话。",
};

/** The partner's one line after an importer was installed with its yes and its first run. */
export function importerInstalledLine(app: string, threads: number, lang: LangTag | undefined): string {
  const table = threads === 0 ? IMPORTER_NONE : threads === 1 ? IMPORTER_ONE : IMPORTER;
  return fill(words(table, lang), { app, n: threads });
}

/** The partner's one line after a look was installed and worn. */
export function lookInstalledLine(name: { en: string; zh?: string }, lang: LangTag | undefined): string {
  return fill(words(LOOK, lang), { name: words(name as { en: string } & Partial<Record<LangTag, string>>, lang) });
}
