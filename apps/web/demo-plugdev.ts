// D-PENDING (research/257 #4): a demo core for the dev look's line on Settings › 插件 / Plugins.
// Midnight is installed and worn; `ducter plugin dev` then wears a local folder (Moss) over it, so
// the line reads 正在试本地外观：苔绿 with 停止, and Stop would go back to Midnight. The official
// repository is a local, empty one (nothing more to install); no network, nothing run.
//   DUCTER_PORT=7543 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-plugdev.ts
// Then http://127.0.0.1:7543/app#settings=plugins.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { GitExec } from "@ducter/core/src/imports/plugins.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-plugdev-"));
const pebble = JSON.parse(readFileSync(resolve(import.meta.dir, "../../packages/protocol/themes/pebble.json"), "utf8")) as { tokens: { light: Record<string, unknown>; dark: Record<string, unknown> } };

function look(dir: string, id: string, name: { en: string; zh: string }, light: Record<string, string>, dark: Record<string, string>) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "ducter-plugin.json"), JSON.stringify({ format: "ducter-plugin/2", id, kind: "theme", version: "0.1.0", name, summary: name, author: { name: "Wey" }, ducter: "^0.1", theme: { file: "theme.json" }, permissions: {} }, null, 2));
  writeFileSync(join(dir, "theme.json"), JSON.stringify({ format: "ducter-theme/1", name, tokens: { light: { ...pebble.tokens.light, ...light }, dark: { ...pebble.tokens.dark, ...dark } } }, null, 2));
  return dir;
}

const work = mkdtempSync(join(tmpdir(), "ducter-demo-looks-"));
const midnight = look(join(work, "midnight"), "midnight", { en: "Midnight", zh: "午夜" }, { bg: "#EEF2F7", surfaceRaised: "#F6F8FB", ink: "#1A2333", inkMuted: "#4A5870", accent: "#3F74C2", onAccent: "#FFFFFF", line: "#D3DCE8", userBubble: "#3F74C2", onUserBubble: "#FFFFFF" }, { bg: "#0E131B", surface: "#161D28", surfaceRaised: "#1C2431", ink: "#E8EDF5", inkMuted: "#9AA8BE", accent: "#7FB3FF", onAccent: "#0E131B", line: "#263142", userBubble: "#7FB3FF", onUserBubble: "#0E131B" });
const moss = look(join(work, "moss"), "moss", { en: "Moss", zh: "苔绿" }, { bg: "#F1F5EE", surfaceRaised: "#F7FAF5", ink: "#1F2A1C", inkMuted: "#55644F", accent: "#3D7330", onAccent: "#FFFFFF", line: "#D5E0CF", userBubble: "#3D7330", onUserBubble: "#FFFFFF" }, { bg: "#121812", surface: "#1B231A", surfaceRaised: "#222B21", ink: "#E6EEE2", inkMuted: "#A3B39C", accent: "#86C46F", onAccent: "#122010", line: "#2C3A2A", userBubble: "#86C46F", onUserBubble: "#122010" });

// The official repository: a local, empty index (every look it offers is already here).
const OFFICIAL_URL = "https://github.com/wey-gu/ducter-plugins";
const officialDir = join(work, "official");
mkdirSync(join(officialDir, "plugins"), { recursive: true });
writeFileSync(join(officialDir, "index.json"), JSON.stringify({ format: "ducter-plugins/1", plugins: [] }));
const git: GitExec = async (args) => {
  if (args[0] === "clone" && args.includes(OFFICIAL_URL)) {
    cpSync(officialDir, args[args.length - 1]!, { recursive: true });
    return { code: 0, stdout: "", stderr: "" };
  }
  if (args[0] === "rev-parse" || args[0] === "ls-remote") return { code: 0, stdout: "a1b2c3d4e5f6a7b8\n", stderr: "" };
  return { code: 0, stdout: "", stderr: "" };
};

const core = startCore({ dataDir, push: false, persona: { id: "default", name: "Ducter", identity: "" }, ooSource: noOo, importsOfficialUrl: OFFICIAL_URL, importsGit: git, importsPlugins: { git } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });

const a = await core.themes.install(midnight);
if (!a.ok) throw new Error(`midnight: ${a.error} ${a.detail}`);
core.themes.consent("midnight");
core.themes.activate("midnight");
const d = core.themes.devWear(moss);
if (!d.ok) throw new Error(`moss: ${d.error} ${d.detail}`);
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=plugins (data: ${core.dataDir})`);
