// D-PENDING: a demo core for 添加 ACP agent / Add an ACP agent on Plugins. The home "finds" three
// agents from the verified registry by a pretend PATH (the files never exist and nothing is run);
// DEMO_ACP_ADDED=1 starts with one of them already added (its row says 打开 / Turn on) and one
// typed agent turned on.
//   DUCTER_PORT=7552 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-acp-add.ts
// Then http://127.0.0.1:7552/app#settings=plugins
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentPlugins } from "@ducter/core/src/plugins/agent.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-acp-add-"));

// Where the person's agents would be: Homebrew, their own installer's folder, an nvm node.
const PATH: Record<string, string> = {
  gemini: "/opt/homebrew/bin/gemini",
  goose: "/Users/you/.local/bin/goose",
  qwen: "/Users/you/.nvm/versions/node/v22.11.0/bin/qwen",
};

if (process.env.DEMO_ACP_ADDED === "1") {
  const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
  agents.make({ name: { en: "Gemini CLI" }, command: PATH.gemini!, args: ["--acp"], made: "found" });
  agents.make({ name: { en: "Kestrel" }, command: "/Users/you/bin/kestrel", args: ["acp", "--profile", "work"], made: "typed" });
  agents.consent("kestrel", {});
}

// The Plugins pane's other shelves stay short: an empty official repository, no network.
const OFFICIAL_URL = "https://github.com/wey-gu/ducter-plugins";
const officialDir = join(dataDir, "official");
mkdirSync(join(officialDir, "plugins"), { recursive: true });
writeFileSync(join(officialDir, "index.json"), JSON.stringify({ format: "ducter-plugins/1", plugins: [] }));
const git = async (args: string[]) => {
  if (args[0] === "clone" && args.includes(OFFICIAL_URL)) {
    cpSync(officialDir, args[args.length - 1]!, { recursive: true });
    return { code: 0, stdout: "", stderr: "" };
  }
  if (args[0] === "rev-parse" || args[0] === "ls-remote") return { code: 0, stdout: "a1b2c3d4e5f6a7b8\n", stderr: "" };
  return { code: 0, stdout: "", stderr: "" };
};
const core = startCore({
  dataDir,
  importsOfficialUrl: OFFICIAL_URL,
  importsGit: git,
  importsPlugins: { git },
  push: false,
  persona: { id: "default", name: "Ducter", identity: "" },
  ooSource: noOo,
  agentWhich: (cmd) => PATH[cmd] ?? null,
  deviceProbes: { harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan" as const }] },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=plugins (data: ${core.dataDir})`);
