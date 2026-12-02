// McpHub: role-scoped Ducter tools served over stateless Streamable HTTP at /mcp.
// Tokens are self-describing and HMAC-signed (secret in <dataDir>/mcp.secret), so a task
// session resumed after a restart keeps working. Tokens are never logged.
import { createHmac, timingSafeEqual } from "node:crypto";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import type { McpHub, ToolHandler } from "@ducter/protocol/src/internal.ts";
import { CLAUDE_SWITCHES } from "@ducter/protocol/src/harness-facts.ts";
import { actAs } from "./acting.ts";

type Role = "partner" | "task";
interface Tool {
  description: string;
  inputSchema: object | (() => object);
  handler: ToolHandler;
  /** Listed only when this says so (checked on each tools/list); calls are checked by the handler. */
  visible?: (ctx: Ctx) => boolean;
}
export interface Ctx {
  role: Role;
  taskId?: string;
  /** D312: another partner than the default (its own partner role), or the partner a task is for. */
  persona?: string;
  /**
   * D-PENDING (fencing): the task's session generation its token was minted for. It goes up each
   * time the task moves to another agent or computer; a session from before (absent = 0) is refused.
   */
  gen?: number;
}

export interface CoreMcpHub extends McpHub {
  handle(req: Request): Promise<Response>;
  setPort(port: number): void;
  verify(token: string): Ctx | undefined;
  tools(role: Role): string[];
  /** What tools/list answers this caller now (a tool's `visible` decides). */
  listed(ctx: Ctx): string[];
  /**
   * D479: every tool's schema as an agent would be handed it, listed or not, other partners' own
   * included: what the schema-limits test checks against every agent's model (harness-facts).
   */
  schemas(): { role: Role; name: string; inputSchema: object }[];
  /** A tool listed only while `visible` holds for the caller (e.g. connection tools for tasks). */
  registerWhen(role: Role, name: string, description: string, inputSchema: object | (() => object), handler: ToolHandler, visible: (ctx: Ctx) => boolean): void;
  /** Calls a tool in-process, exactly as an MCP client would (tests, stubs). */
  call(ctx: Ctx, name: string, args: unknown): Promise<unknown>;
  /**
   * D312: the hub as another partner sees it: the tools it registers are its own (a partner-role
   * tool of the same name as the default's is that partner's; a task-role one serves its tasks),
   * and its partner role has a token of its own. Core's shared tools serve every partner.
   */
  forPersona(persona: string): McpHub;
  /** D312: whose a task is (another partner's id; undefined for the default's). */
  setTaskPersona(fn: (taskId: string) => string | undefined): void;
}

/**
 * Minimal argument check against the tool's JSON schema: required keys present, and required
 * string keys non-empty. Models do guess names (seen live: task_send called with `message`
 * instead of `text`), and a silent undefined would reach the task as an empty turn.
 */
export function checkArgs(tool: string, schema: object, args: unknown) {
  const s = schema as { required?: string[]; properties?: Record<string, { type?: string }> };
  if (!s.required?.length) return;
  const a = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  const bad = s.required.filter((k) => {
    const v = a[k];
    if (v === undefined || v === null) return true;
    // D479: a JSON-text field (tool-schema.ts jsonText) may come as the object itself.
    return s.properties?.[k]?.type === "string" && (typeof v === "string" ? !v.trim() : typeof v !== "object");
  });
  if (!bad.length) return;
  const expected = Object.keys(s.properties ?? {}).map((k) => (s.required!.includes(k) ? k : `${k}?`));
  const got = Object.keys(a);
  throw new Error(`${tool}: missing or empty ${bad.join(", ")}. Expected arguments: ${expected.join(", ")}; got: ${got.join(", ") || "none"}.`);
}

/** A tool's schema now (D205: one that is a function is read on every list and call). */
const schemaOf = (t: Tool): object => (typeof t.inputSchema === "function" ? t.inputSchema() : t.inputSchema);

const b64 = (s: string) => Buffer.from(s).toString("base64url");

/**
 * Every Ducter tool is loaded up front, in every session Ducter starts. Claude Code defers MCP
 * tools behind its tool search by default; a deferred tool's schema isn't in the prompt, so a
 * task called checkpoint with `{}` ("This tool's input schema was not in your prompt") and then
 * guessed report_to_main's shape (fresh-user QA, haiku). This per-tool `_meta` key is Claude
 * Code's own opt-out (2.1.319: same as defer_loading: false on the API); OAR's MCP config has no
 * per-server alwaysLoad, and ENABLE_TOOL_SEARCH=false would load the user's own servers up front
 * too. Codex and pi load MCP tools directly; other clients ignore the key.
 */
const ALWAYS_LOAD = { [CLAUDE_SWITCHES.alwaysLoadMeta]: true } as const;

export function createMcpHub(opts: { secret: string; port?: number; version?: string }): CoreMcpHub {
  let port = opts.port ?? 7777;
  const registry: Record<Role, Map<string, Tool>> = { partner: new Map(), task: new Map() };
  // D312: tools another partner registered itself, by its id: they win over the shared ones for it.
  const own = new Map<string, Record<Role, Map<string, Tool>>>();
  const ownOf = (persona: string) => {
    let r = own.get(persona);
    if (!r) own.set(persona, (r = { partner: new Map(), task: new Map() }));
    return r;
  };
  let taskPersona: (taskId: string) => string | undefined = () => undefined;
  // D-PENDING (fencing): the runner's word on a task-role call over HTTP: a refusal for a session
  // the task has moved on from, else undefined.
  let taskFence: (taskId: string, gen: number, tool: string) => string | undefined = () => undefined;
  /** A task's token payload: `task:<id>`, or `task:<id>@<gen>` for a session after a move. */
  const taskPayload = (role: { taskId: string; gen?: number }) => `task:${role.taskId}${role.gen ? `@${role.gen}` : ""}`;
  /** Every tool this caller may have: its partner's own over the shared ones. */
  const toolsFor = (ctx: Ctx): Map<string, Tool> => {
    const mine = ctx.persona ? own.get(ctx.persona)?.[ctx.role] : undefined;
    return mine?.size ? new Map([...registry[ctx.role], ...mine]) : registry[ctx.role];
  };
  /** A task's calls carry its partner, read when the call comes (a task opened by another partner). */
  const withPersona = (ctx: Ctx): Ctx => {
    if (ctx.role !== "task" || !ctx.taskId || ctx.persona) return ctx;
    const p = taskPersona(ctx.taskId);
    return p ? { ...ctx, persona: p } : ctx;
  };
  const mac = (payload: string) => createHmac("sha256", opts.secret).update(payload).digest("base64url");
  const tokenFor = (payload: string) => `dtk.${b64(payload)}.${mac(payload)}`;

  const verify = (token: string): Ctx | undefined => {
    const [p, enc, sig] = token.split(".");
    if (p !== "dtk" || !enc || !sig) return;
    const payload = Buffer.from(enc, "base64url").toString();
    const want = Buffer.from(mac(payload));
    const got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return;
    if (payload === "partner") return { role: "partner" };
    if (payload.startsWith("partner:") && payload.length > 8) return { role: "partner", persona: payload.slice(8) };
    if (payload.startsWith("task:") && payload.length > 5) {
      const m = /^(.+)@(\d+)$/.exec(payload.slice(5));
      return m ? { role: "task", taskId: m[1]!, gen: Number(m[2]) } : { role: "task", taskId: payload.slice(5) };
    }
  };

  const call = async (raw: Ctx, name: string, args: unknown) => {
    const ctx = withPersona(raw);
    const tool = toolsFor(ctx).get(name);
    if (!tool) throw new Error(`tool ${name} is not available to role ${ctx.role}`);
    checkArgs(name, schemaOf(tool), args ?? {});
    // D312: what core writes while it handles another partner's call is that partner's.
    return actAs(ctx.persona, () => tool.handler(args ?? {}, ctx));
  };

  const serverFor = (raw: Ctx, sandboxed = false) => {
    const ctx = withPersona(raw);
    const server = new Server({ name: "ducter", version: opts.version ?? "0.0.1" }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => {
      // Codex runs the partner in its read-only sandbox (principle 6, runner/oar.ts), where it
      // declines any MCP call not marked read-only, having no one to ask. Ducter's tools leave
      // the partner's environment alone (their effects go through Ducter's own cards), so for a
      // session that says it is sandboxed (?sandbox=read-only) they say so. Not otherwise:
      // Claude Code would run read-only tools in parallel. A read-only task too (2026-11-11: a
      // Codex task asked to diagnose, read-only, had report_to_main, checkpoint and log_search all
      // declined, "approval policy is never", and could never report).
      const hint = sandboxed ? { annotations: { readOnlyHint: true } } : {};
      return {
        tools: [...toolsFor(ctx)]
          .filter(([, t]) => !t.visible || t.visible(ctx))
          .map(([name, t]) => ({ name, description: t.description, inputSchema: schemaOf(t) as any, _meta: ALWAYS_LOAD, ...hint })),
      };
    });
    server.setRequestHandler(CallToolRequestSchema, async (req) => {
      try {
        // A session the task moved on from (another agent or computer took it) is refused on
        // every call: its late report or event never lands as the task's (the runner logs it once).
        const fenced = ctx.role === "task" && ctx.taskId ? taskFence(ctx.taskId, ctx.gen ?? 0, req.params.name) : undefined;
        if (fenced) return { content: [{ type: "text", text: `Error: ${fenced}` }], isError: true };
        const out = await call(ctx, req.params.name, req.params.arguments);
        // D217: a tool may answer with MCP content itself (text and a picture of the phone's screen).
        if (out && typeof out === "object" && Array.isArray((out as { content?: unknown }).content)) return out as { content: any[] };
        const text = typeof out === "string" ? out : JSON.stringify(out ?? { ok: true });
        return { content: [{ type: "text", text }] };
      } catch (err) {
        return { content: [{ type: "text", text: `Error: ${(err as Error).message}` }], isError: true };
      }
    });
    return server;
  };

  return {
    register(role, name, description, inputSchema, handler) {
      registry[role].set(name, { description, inputSchema, handler });
    },
    registerWhen(role, name, description, inputSchema, handler, visible) {
      registry[role].set(name, { description, inputSchema, handler, visible });
    },
    configFor(role) {
      const payload = role === "partner" ? "partner" : taskPayload(role);
      return {
        name: "ducter",
        url: `http://127.0.0.1:${port}/mcp`,
        headers: { Authorization: `Bearer ${tokenFor(payload)}` },
      };
    },
    setPort: (p) => void (port = p),
    verify,
    tools: (role) => [...registry[role].keys()],
    listed: (raw) => {
      const ctx = withPersona(raw);
      return [...toolsFor(ctx)].filter(([, t]) => !t.visible || t.visible(ctx)).map(([name]) => name);
    },
    schemas: () => {
      const out: { role: Role; name: string; inputSchema: object }[] = [];
      for (const reg of [registry, ...own.values()]) for (const role of ["partner", "task"] as const) for (const [name, t] of reg[role]) out.push({ role, name, inputSchema: schemaOf(t) });
      return out;
    },
    call,
    setTaskPersona: (fn) => void (taskPersona = fn),
    setTaskFence: (fn) => void (taskFence = fn),
    forPersona(persona) {
      return {
        register(role, name, description, inputSchema, handler) {
          ownOf(persona)[role].set(name, { description, inputSchema, handler });
        },
        registerWhen(role, name, description, inputSchema, handler, visible) {
          ownOf(persona)[role].set(name, { description, inputSchema, handler, visible });
        },
        configFor(role) {
          const payload = role === "partner" ? `partner:${persona}` : taskPayload(role);
          return { name: "ducter", url: `http://127.0.0.1:${port}/mcp`, headers: { Authorization: `Bearer ${tokenFor(payload)}` } };
        },
      };
    },
    async handle(req) {
      const auth = req.headers.get("authorization") ?? "";
      const ctx = auth.startsWith("Bearer ") ? verify(auth.slice(7).trim()) : undefined;
      if (!ctx) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
      if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
      const server = serverFor(ctx, new URL(req.url).searchParams.get("sandbox") === "read-only");
      const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      await server.connect(transport);
      try {
        const res = await transport.handleRequest(req);
        // Materialize the body before closing the per-request server.
        const body = res.body ? await res.arrayBuffer() : null;
        return new Response(body, { status: res.status, headers: res.headers });
      } finally {
        await server.close().catch(() => {});
      }
    },
  };
}
