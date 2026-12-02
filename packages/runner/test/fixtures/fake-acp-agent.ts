// A fake ACP agent for Ducter's tests (packages/runner/test/acp.test.ts). It speaks the wire by
// hand, the way the real agents do: newline-delimited JSON-RPC 2.0 on stdin/stdout.
//
// Usage: bun fake-acp-agent.ts <mode> [envDumpPath]
//   both        answers whichever protocolVersion is asked (1 or 2)
//   v1-only     answers protocolVersion 1, whatever was asked
//   v2-only     answers protocolVersion 2, whatever was asked
//   silent      reads initialize and never answers
//   permission  v2, and asks session/request_permission before its first answer
//   slow        v2, streams a chunk, then waits for session/cancel
//   resume      v2, advertises session.resume; records which lifecycle call came
//   noresume    v2, advertises no session.resume
//   commands    v1, announces its slash commands after session/new, and a new list during a turn
//   v1-resume   v1, advertises loadSession (agentCapabilities, as the v1 schema names it)
//
// v1 is held to the v1 schema (SDK 1.9.0): the initialize answer's capabilities are
// `agentCapabilities`, and session/new and session/load must carry `mcpServers` (a list), or the
// call is refused with -32602 the way a real agent's validation refuses it.
//
// The environment dump (when a path is given as the second argument) is the list of variable names
// the child really saw, so a test can hold the allowlist to account.
import { writeFileSync } from "node:fs";

const mode = process.argv[2] ?? "both";
const dump = process.argv[3];
const methods: string[] = [];
const writeDump = () => {
  if (!dump) return;
  writeFileSync(dump, JSON.stringify({ env: Object.keys(process.env).sort(), methods }), { mode: 0o600 });
};
writeDump();

let nextId = 1000;
const send = (o: unknown) => process.stdout.write(`${JSON.stringify(o)}\n`);
const result = (id: number, r: unknown) => send({ jsonrpc: "2.0", id, result: r });
const request = (method: string, params: unknown) => {
  const id = nextId++;
  send({ jsonrpc: "2.0", id, method, params });
  return id;
};
const notify = (method: string, params: unknown) => send({ jsonrpc: "2.0", method, params });

const capsFor = (version: number) =>
  version === 2
    ? {
        session: {
          resume: mode === "resume" ? {} : undefined,
          mcp: { http: {} },
          prompt: { image: {} },
        },
      }
    : { loadSession: mode === "resume" || mode === "v1-resume", promptCapabilities: { image: true }, mcpCapabilities: { http: true } };
// A JSON stringify drops undefined keys; that is what the wire expects (omit = none).
const clean = (v: unknown) => JSON.parse(JSON.stringify(v));

let version = 1;
let sessionId = "s1";
const toolCall = "t1";
let permissionAsks = 0;
const askPermission = () => mode === "permission" || (mode === "permission-once" && permissionAsks++ === 0);
let permissionAnswered: number | undefined;
let promptReqId = 1;
let cancelled = false;

const chunk = (text: string) => {
  if (version === 2) {
    notify("session/update", { sessionId, update: { sessionUpdate: "agent_message_chunk", messageId: "m1", content: { type: "text", text } } });
  } else {
    notify("session/update", { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } });
  }
};
const tool = () => {
  notify("session/update", {
    sessionId,
    update:
      version === 2
        ? { sessionUpdate: "tool_call_update", toolCallId: toolCall, title: "Read a file", name: "read", status: "completed", rawOutput: "ok" }
        : { sessionUpdate: "tool_call", toolCallId: toolCall, title: "Read a file", name: "read", status: "completed", rawOutput: "ok" },
  });
};

const finish = (id: number, stopReason = "end_turn") => {
  if (version === 2) {
    if (stopReason === "cancelled") notify("session/update", { sessionId, update: { sessionUpdate: "state_update", state: "idle", stopReason: "cancelled" } });
    else notify("session/update", { sessionId, update: { sessionUpdate: "state_update", state: "idle", stopReason } });
  } else {
    result(id, { stopReason });
  }
};

const runTurn = (id: number) => {
  if (version === 2) {
    // The v2 prompt response is only an ack; the turn ends at state_update idle.
    notify("session/update", { sessionId, update: { sessionUpdate: "state_update", state: "running" } });
  }
  if (mode === "slow") {
    chunk("working");
    return; // waits for session/cancel
  }
  if (askPermission()) {
    const pid = request("session/request_permission", {
      sessionId,
      ...(version === 2 ? { title: "Run a command", description: "bun test" } : { toolCall: { toolCallId: toolCall, title: "Run a command" } }),
      options: [
        { optionId: "allow", name: "Allow", kind: "allow_once" },
        { optionId: "deny", name: "Don't", kind: "reject_once" },
      ],
    });
    permissionAnswered = pid;
    return;
  }
  if (mode === "commands") notify("session/update", { sessionId, update: { sessionUpdate: "available_commands_update", availableCommands: [{ name: "review", description: "Review again" }] } });
  chunk("Hello ");
  chunk("from the fake agent.");
  tool();
  finish(id);
};

const onPromptResult = (id: number) => {
  promptReqId = id;
  if (version === 2) result(id, { messageId: "u1" });
  runTurn(id);
};

const reader = Bun.stdin.stream().getReader();
const decoder = new TextDecoder();
let buf = "";
for (;;) {
  const { value, done } = await reader.read();
  if (done) break;
  buf += decoder.decode(value, { stream: true });
  for (;;) {
    const at = buf.indexOf("\n");
    if (at < 0) break;
    const line = buf.slice(0, at).trim();
    buf = buf.slice(at + 1);
    if (!line) continue;
    let m: any;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    if (m.method) {
      methods.push(m.method);
      writeDump();
    }
    if (m.method === "initialize") {
      if (mode === "silent") continue;
      const asked = m.params?.protocolVersion;
      version = mode === "v1-only" || mode === "commands" || mode === "v1-resume" ? 1 : mode === "v2-only" ? 2 : asked === 2 ? 2 : 1;
      const info = { name: "fake-acp", version: "0.1.0" };
      result(
        m.id,
        version === 2
          ? { protocolVersion: 2, info, capabilities: clean(capsFor(2)) }
          : { protocolVersion: 1, agentInfo: info, agentCapabilities: clean(capsFor(1)) },
      );
      continue;
    }
    if (m.method === "session/new" || m.method === "session/resume" || m.method === "session/load") {
      if (version === 1 && (m.method === "session/new" || m.method === "session/load") && !Array.isArray(m.params?.mcpServers)) {
        send({ jsonrpc: "2.0", id: m.id, error: { code: -32602, message: "Invalid params: mcpServers is required" } });
        continue;
      }
      sessionId = m.params?.sessionId ?? "s1";
      result(m.id, m.method === "session/load" ? null : { sessionId });
      if (mode === "commands")
        notify("session/update", {
          sessionId,
          update: {
            sessionUpdate: "available_commands_update",
            availableCommands: [
              { name: "review", description: "Review the changes in this folder" },
              { name: "plan", description: "Write a plan first", input: { hint: "what to plan" } },
              { name: "has space", description: "not a command name" },
              { description: "no name" },
            ],
          },
        });
      if (mode === "resume") notify("session/update", { sessionId, update: version === 2 ? { sessionUpdate: "state_update", state: "idle" } : { sessionUpdate: "session_info_update" } });
      continue;
    }
    if (m.method === "session/prompt") {
      if (mode === "commands") chunk(`[got] ${String(m.params?.prompt?.[0]?.text ?? "").split("\n")[0]} `);
      onPromptResult(m.id);
      continue;
    }
    if (m.method === "session/cancel") {
      cancelled = true;
      if (mode === "slow") finish(0, "cancelled");
      continue;
    }
    if (m.method === "session/close") {
      result(m.id, {});
      continue;
    }
    // A response to our permission request: finish the turn now.
    if (permissionAnswered !== undefined && m.id === permissionAnswered) {
      const claimed = m.result?.outcome;
      chunk(claimed === "selected" ? "Allowed." : "Cancelled.");
      if (version === 2) {
        // End the turn, after the tool line.
        tool();
        notify("session/update", { sessionId, update: { sessionUpdate: "state_update", state: "idle", stopReason: "end_turn" } });
      } else {
        tool();
        result(promptReqId, { stopReason: "end_turn" });
      }
      continue;
    }
    if (m.id !== undefined && m.method === undefined) {
      // some other response: ignore
      continue;
    }
  }
}