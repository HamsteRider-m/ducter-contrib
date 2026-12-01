# 259: Which local agents speak ACP, by what command, and what they announce

Read 2026-12-01 for Settings › 插件 / Plugins › 添加 ACP agent / Add an ACP agent (D-PENDING): the
home offers the ACP agents it finds on PATH, each with the exact command that starts it as an ACP
agent on stdio. Nothing was installed or run; every fact below was read from a page or a source
file. Tags: **VERIFIED** read in the agent's own repository, docs or source; **DOCUMENTED** read
only in a third party (the ACP site or registry, an editor's docs); **INFERRED** reasoned, not read.

## 1. Where the list comes from

- The ACP site's agent page (`agentclientprotocol.com/get-started/agents`, the same as
  `/overview/agents`) lists about fifty agents, from Gemini CLI, goose, OpenCode and Qwen Code to
  adapters for Claude Code, Codex and pi. DOCUMENTED.
- The ACP Registry (`github.com/agentclientprotocol/registry`, commit 92b4e7a, 2026-11-30) gives each
  agent an `agent.json` whose `distribution` names its launch: `npx {package, args}`, `uvx {…}` or
  `binary {cmd, args}`. It calls itself "a curated set of agents, including only the ones that support
  authentication", and its `quarantine.json` flags five (agoragentic-acp, deepagents, fast-agent,
  minion-code, vtcode). Zed's docs (`zed.dev/docs/ai/external-agents`) call the registry "the primary
  way to install common External Agents". DOCUMENTED.

## 2. The registry Ducter ships (core/src/plugins/acp-known.ts)

Only agents whose ACP command was read in the agent's **own** docs or source, and only agents Ducter
does not already run natively.

| Agent | On PATH | ACP command | Source | Tag |
|---|---|---|---|---|
| Gemini CLI | `gemini` | `gemini --acp` | `google-gemini/gemini-cli` `packages/cli/src/config/config.ts`: `.option('acp', { description: 'Starts the agent in ACP mode' })`; `experimental-acp` is "deprecated, use --acp instead" | VERIFIED |
| goose | `goose` | `goose acp` | `block/goose` `documentation/docs/guides/goose-cli-commands.md`: "`goose acp` starts goose as an ACP server over stdio" | VERIFIED |
| Qwen Code | `qwen` | `qwen --acp` | `QwenLM/qwen-code` `docs/users/integration-zed.md` (`"command": "qwen", "args": ["--acp"]`) and `packages/cli/src/config/config.ts`; `--experimental-acp` deprecated | VERIFIED |
| GitHub Copilot CLI | `copilot` | `copilot --acp` | docs.github.com, Copilot CLI reference › ACP server: "Use the `--acp` option … If no transport mode is specified, the server defaults to stdio mode." | VERIFIED |
| Auggie | `auggie` | `auggie --acp` | docs.augmentcode.com/cli/acp: "you need to pass the `--acp` flag when starting Auggie" | VERIFIED |
| Cline | `cline` | `cline --acp` | docs.cline.bot, ACP page: "ACP mode is started with the `--acp` flag" | VERIFIED |
| Kiro CLI | `kiro-cli` | `kiro-cli acp` | kiro.dev/docs/cli/acp | VERIFIED |
| Mistral Vibe | `vibe-acp` | `vibe-acp` | `mistralai/mistral-vibe` `pyproject.toml [project.scripts]` and `docs/acp-setup.md`: "Mistral Vibe includes the `vibe-acp` tool" (`vibe` itself is the TUI) | VERIFIED |
| OpenHands | `openhands` | `openhands acp` | docs.openhands.dev, run OpenHands › ACP | VERIFIED |

The renamed flags still parse in Gemini CLI and Qwen Code, but `--acp` is current; the date of the
rename was not visible in what was read.

## 3. Left out, and why

- **Agents Ducter runs natively:** Claude Code, Codex, Kimi Code (`kimi acp`, VERIFIED), OpenCode
  (`opencode acp`, VERIFIED), Cursor, Devin, Antigravity, pi, DeepSeek Harness, Dim. Their ACP forms
  (and the adapters `claude-agent-acp`, `codex-acp`, `pi-acp`, now under `@agentclientprotocol/*`, the
  `@zed-industries/*` packages deprecated) would be the same agent with less next to the full one:
  no mid-turn steer (D763 phase 1), no model list, no partner isolation (`harnesses.ts`
  IsolationMethod), and Ducter's own skills and `/` catalogs read through OAR. INFERRED from Ducter's
  own code; the adapters' existence is VERIFIED.
- **Same binary name as another program:** Grok Build's `grok agent stdio` (VERIFIED in xAI's docs)
  shares `grok` with community CLIs; nothing on the file system tells them apart without running
  them, so it is left to "by its command". goose shares `goose` with a database migration tool; that
  one is Homebrew's `goose` formula (`/Cellar/goose/`), Block's agent is `block-goose-cli` or its own
  installer, so the found row skips a file whose real path is under `/Cellar/goose/` (INFERRED from
  the formula names; not checked against every install path).
- **Needs an argument a person must choose:** fast-agent (`fast-agent-acp --model <m>`, and
  quarantined in the registry); Docker Agent (`docker-agent serve acp [config]`; the standalone binary
  form only INFERRED from its README).
- **Registry only (DOCUMENTED, not read in the agent's own docs):** Cursor (`cursor-agent acp`; its
  docs URL now serves Grok Build's page), Factory Droid (`droid exec --output-format acp-daemon`),
  Qoder (`qodercli --acp`), Kilo (`kilo acp`), IBM Bob (`bob acp`), Codebuddy (`codebuddy --acp`),
  Junie (`junie --acp=true`). Each can still be added by its command.

## 4. The wire facts this change rests on (ACP v1, the SDK 1.9.0 schema)

Read in `@agentclientprotocol/sdk` 1.9.0's `schema/schema.json` (v1) and `schema/v2/schema.unstable.json`
(v2), already in Ducter's dependency tree through OAR. VERIFIED.

- v1 `InitializeResponse`: `protocolVersion` (required), `agentCapabilities`, `authMethods`,
  `agentInfo`. v2 names the same object `capabilities`. **Ducter's client read only `capabilities`, so
  a real v1 agent's load-session, image and MCP capabilities were never seen** (the test fake used
  the v2 name on v1). Fixed here.
- v1 `NewSessionRequest` requires `cwd` **and `mcpServers`** (a list); `LoadSessionRequest` requires
  `mcpServers`, `cwd`, `sessionId`. v2 makes `mcpServers` optional. **Ducter sent no `mcpServers` when
  it had none to offer**, which a v1 agent's validation refuses; it also resumed v1 with v2's
  `session/resume` instead of v1's `session/load`. Both fixed here; the fake agent now refuses as a
  real one does.
- Slash commands (`agentclientprotocol.com/protocol/v1/slash-commands`): "After creating a session,
  the Agent MAY send a list of available commands via the `available_commands_update` session
  notification"; `availableCommands: [{ name, description, input?: { hint } }]`; "The Agent can update
  the list of available commands at any time during a session by sending another
  `available_commands_update` notification"; "Commands are included as regular user messages in
  prompt requests" (a `/name args` text block in `session/prompt`). v2 adds `type: "command"`, says
  the list is "the complete replacement list, not a delta", that `name` is "without the leading `/` …
  MUST NOT contain whitespace", and that the commands also ride the `session/new` and
  `session/resume` responses. VERIFIED (spec pages).
- Agents that send it, per their own source or docs: Gemini CLI (`packages/cli/src/acp/acpSession.ts`),
  goose (`crates/goose/src/acp/server/slash_commands.rs`), OpenCode, Qwen Code, Kimi Code, Mistral
  Vibe (`vibe/acp/commands/registry.py`), Docker Agent (`pkg/acp/commands.go`), fast-agent, Copilot
  CLI ("sent after a session is created or loaded, and again whenever the set changes"), and both
  adapters. VERIFIED. Kiro uses its own `_kiro.dev/commands/*` methods; whether it also sends the
  standard notification was not confirmed. Auggie, Cline, OpenHands: not checked.

## 5. Finding an agent without running it

The home resolves each registry command on its widened agent PATH (`agent-path.ts`: the login
shell's PATH, nvm/fnm/volta/asdf/mise/bun, Homebrew) and shows the file it found. An npm-installed
agent is a `#!/usr/bin/env node` script whose `node` sits in the same folder (nvm, Homebrew); the ACP
child's fixed PATH (`/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin`) would not find an nvm node, so
the child's PATH now starts with the absolute command's own folder and nothing else of the
person's. INFERRED from how npm lays out global bins; covered by a test of the env shape.

## Implications for Ducter

- Offer the nine agents above, found by file only, each one tap to a manifest Ducter writes and the
  D763 sheet; leave the native ones and the name-sharing ones out; everything else goes "by its
  command".
- A found or typed agent is asked for **ACP v1** with no fallback: it is the published protocol every
  agent above speaks; v2 is a Preview.
- The v1 wire needed three fixes before any real agent could start (capabilities' name,
  `mcpServers` always, `session/load`).
- `available_commands_update` gives Ducter an honest `/` list for an ACP agent: only what the agent
  announced, replaced on each update, typed as `/name args`.

**Summary:** nine local agents start in ACP by a command read in their own docs; Ducter finds them
by file, never runs them to look, and offers none it already runs natively. Reading the v1 schema
showed Ducter's client could not have started a real v1 agent (missing `mcpServers`, wrong
capability name, wrong resume call); this change fixes it and plugs the agents' own slash commands
into `/`.
