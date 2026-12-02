// issue #343 (supersedes D749): a demo core for the ACP agent plugin — 你的 agent / Your agents on
// Plugins, its 打开 / Turn on sheet, the agent in the New task's who list, and a task running on it
// with its degraded line. The agent plugin is a real folder in the demo's own ledger (installed,
// consented); nothing is ever launched to draw a shot.
//   DUCTER_PORT=7551 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-acp.ts
// Then http://127.0.0.1:7551/app#settings=plugins (or #task=t-acp).
import { cpSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentPlugins } from "@ducter/core/src/plugins/agent.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-acp-"));

// The plugin folder the manifest lives in (a real folder: the ledger pins its hash).
const pluginDir = join(dataDir, "kestrel-src");
mkdirSync(pluginDir, { recursive: true });
writeFileSync(
  join(pluginDir, "ducter-plugin.json"),
  JSON.stringify(
    {
      format: "ducter-plugin/1",
      id: "kestrel",
      kind: "agent",
      version: "0.9.2",
      name: { en: "Kestrel", zh: "Kestrel" },
      author: { name: "Ducter" },
      ducter: "^0.1",
      agent: {
        command: "kestrel",
        args: ["acp"],
        cwd: "task",
        env: ["KESTREL_TOKEN", "KESTREL_REGION"],
        secrets: ["KESTREL_TOKEN"],
        mcp: ["ducter"],
        acp: { prefer: "v2", fallback: true },
      },
    },
    null,
    2,
  ),
);
const agents = createAgentPlugins({ dataDir, keys: () => ({ KESTREL_TOKEN: "t0ken", KESTREL_REGION: "eu" }) });
const installed = await agents.install(pluginDir);
if (!installed.ok) throw new Error(`agent: ${installed.error} ${installed.detail}`);
agents.consent("kestrel", { env: ["KESTREL_TOKEN", "KESTREL_REGION"], secrets: ["KESTREL_TOKEN"], mcp: ["ducter"] });
// A second agent, added but not yet turned on: its row says 打开 / Turn on and the sheet is its Go.
const pendingDir = join(dataDir, "acme-acp-src");
mkdirSync(pendingDir, { recursive: true });
writeFileSync(
  join(pendingDir, "ducter-plugin.json"),
  JSON.stringify(
    {
      format: "ducter-plugin/1",
      id: "acme-acp",
      kind: "agent",
      version: "0.4.0",
      name: { en: "Acme ACP", zh: "Acme ACP" },
      author: { name: "Acme" },
      ducter: "^0.1",
      agent: { command: "acme-agent", args: ["--acp"], cwd: "task", env: ["ACME_TOKEN"], secrets: ["ACME_TOKEN"], mcp: ["ducter"], acp: { prefer: "v1", fallback: false } },
    },
    null,
    2,
  ),
);
const pending = await agents.install(pendingDir);
if (!pending.ok) throw new Error(`pending agent: ${pending.error} ${pending.detail}`);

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
  // A pretend home: the one agent that can take a task, plus the person's own ACP agent.
  deviceProbes: {
    harnesses: async () => [
      { harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan" as const },
      { harness: "kestrel", installed: true, loggedIn: true, name: "Kestrel", acp: true as const, canBePartner: false },
    ],
  },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });

// One task running on the agent: its opening event carries what the session negotiated (the
// task card's degraded line reads exactly this).
const title = zh ? "审一下 acp-rfc 的改动" : "Review the acp-rfc changes";
const brief = zh ? "把 acp-rfc 这个分支过一遍，看看协议层的改动有没有问题。" : "Go through the acp-rfc branch and check the protocol changes.";
core.log.append({ persona: "default", stream: "channel", origin: "user", kind: "user_msg", body: { text: brief } });
core.log.append({ persona: "default", stream: "task:t-acp", origin: "system", kind: "task_open", body: { taskId: "t-acp", title, brief, place: { kind: "none" }, harness: "kestrel", origin: "you" } });
core.log.append({ persona: "default", stream: "task:t-acp", origin: "system", kind: "body_selected", body: { taskId: "t-acp", harness: "kestrel", name: "Kestrel", why: { kind: "you" } } });
core.log.append({
  persona: "default",
  stream: "task:t-acp",
  origin: "task",
  kind: "task_event",
  body: {
    taskId: "t-acp",
    role: "system",
    text: "negotiated acp v2 (agentclientprotocol 2.0 (Preview) — the schema of @agentclientprotocol/sdk 1.9.0)",
    raw: { acp: { version: 2, spec: "agentclientprotocol 2.0 (Preview) — the schema of @agentclientprotocol/sdk 1.9.0", streaming: true, tools: true, resume: false, permission: false, permissionModes: [], mcp: ["http"], images: false, steer: false, degraded: ["steer", "resume", "mcp"] }, kind: "acp_negotiated" },
  },
});
core.log.append({ persona: "default", stream: "task:t-acp", origin: "task", kind: "task_event", body: { taskId: "t-acp", role: "assistant", text: zh ? "先读一遍协议层的改动。" : "Reading the protocol changes first." } });
core.tasks.setState("t-acp", "working", "hot");

console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=plugins (data: ${core.dataDir})`);