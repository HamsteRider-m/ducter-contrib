// D-PENDING: a demo core for a computer's own ACP agents on Your devices › this computer. The home
// "finds" agents from the verified registry by a pretend PATH (the files never exist and nothing is
// run). DEMO_ACP_FOUND=none finds nothing; DEMO_ACP_ADDED=off adds Gemini CLI (its tile off, its
// panel the sheet with 打开 / Turn on); DEMO_ACP_ADDED=on also turns it on.
//   DUCTER_PORT=7553 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-acp-devices.ts
// Then http://127.0.0.1:7553/app#settings=devices
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentPlugins } from "@ducter/core/src/plugins/agent.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-acp-devices-"));

// Where the person's agents would be: Homebrew, their own installer's folder, an nvm node.
const PATH: Record<string, string> =
  process.env.DEMO_ACP_FOUND === "none"
    ? {}
    : {
        gemini: "/opt/homebrew/bin/gemini",
        goose: "/Users/you/.local/bin/goose",
        qwen: "/Users/you/.nvm/versions/node/v22.11.0/bin/qwen",
      };

const added = process.env.DEMO_ACP_ADDED;
if (added === "off" || added === "on") {
  const agents = createAgentPlugins({ dataDir, keys: () => ({}) });
  agents.make({ name: { en: "Gemini CLI" }, command: "/opt/homebrew/bin/gemini", args: ["--acp"], made: "found" });
  if (added === "on") agents.consent("gemini-cli", {});
}

// The home's own agents: the ones a person usually has, signed in.
const signedIn = (harness: string) => ({ harness, installed: true, loggedIn: true, canBePartner: harness === "claude-code" || harness === "codex", billing: "plan" as const });
const core = startCore({
  dataDir,
  push: false,
  persona: { id: "default", name: "Ducter", identity: "" },
  ooSource: noOo,
  agentWhich: (cmd) => PATH[cmd] ?? null,
  deviceProbes: {
    // The ACP agents as the real probe says them (harness-probe.ts): installed, on after the Go.
    harnesses: async () => [
      signedIn("claude-code"),
      signedIn("codex"),
      signedIn("pi"),
      { harness: "cursor", installed: false, loggedIn: false, canBePartner: false },
      ...createAgentPlugins({ dataDir, keys: () => ({}) })
        .list()
        .map((a) => ({ harness: a.id, installed: true, loggedIn: !!a.grant, name: a.name.en, acp: true as const, canBePartner: false })),
    ],
  },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=devices (data: ${core.dataDir})`);
