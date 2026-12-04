// Doctor against a fake machine: no real CLIs, logins, or network.
import { describe, expect, test } from "bun:test";
import { formatReport, formatSummary, probeEnv, runDoctor, versionAtLeast, width, type Host, type RunResult } from "../src/doctor.ts";
import { STRINGS, commandsFor, detectLocale, translator } from "../src/i18n.ts";
import { helpText } from "../src/main.ts";

const en = translator("en");
const zh = translator("zh");
const opts = { port: 7783, dataDir: "/tmp/ducter-test" };

interface Machine {
  tools?: string[];
  out?: Record<string, RunResult>;
  read?: Record<string, string>;
  port?: "free" | "ducter" | "busy";
  writable?: boolean;
  compiled?: boolean;
  bunVersion?: string;
  platform?: string;
}

const ALL = ["git", "claude", "codex", "nmem", "cua-driver"];
const HAPPY: Record<string, RunResult> = {
  "git --version": { code: 0, stdout: "git version 2.50.1 (Apple Git-155)\n" },
  "claude --version": { code: 0, stdout: "2.1.319 (Claude Code)\n" },
  "claude auth status": { code: 0, stdout: JSON.stringify({ loggedIn: true, authMethod: "claude.ai" }) },
  "codex login status": { code: 0, stdout: "Logged in using ChatGPT\n" },
  "nmem --json status": { code: 0, stdout: JSON.stringify({ status: "healthy", mode: "local" }) },
  "cua-driver --version": { code: 0, stdout: "cua-driver 0.44.0\n" },
  "cua-driver list-tools": { code: 0, stdout: "browser_prepare: Prepare\nget_browser_state: State\nbrowser_navigate: Go\n" },
  "cua-driver permissions status --json": { code: 0, stdout: JSON.stringify({ accessibility: true, screen_recording: true }) },
};

function fake(m: Machine = {}): Host & { calls: string[] } {
  const tools = new Set(m.tools ?? ALL);
  const out = { ...HAPPY, ...m.out };
  const calls: string[] = [];
  return {
    calls,
    which: (c) => (tools.has(c) ? `/usr/local/bin/${c}` : null),
    async run(cmd) {
      const k = cmd.join(" ");
      calls.push(k);
      if (!tools.has(cmd[0]!)) throw new Error(`forbidden: ${k} is not installed`);
      return out[k] ?? { code: 1, stdout: "" };
    },
    read: (p) => m.read?.[p],
    port: async () => m.port ?? "free",
    writable: () => m.writable ?? true,
    compiled: m.compiled ?? false,
    bunVersion: m.bunVersion ?? "1.3.1",
    ...(m.platform ? { platform: m.platform } : {}),
  };
}

const byId = (r: Awaited<ReturnType<typeof runDoctor>>, id: string) => r.checks.find((c) => c.id === id)!;

describe("doctor", () => {
  test("a fully set-up Mac passes with no fixes", async () => {
    const r = await runDoctor(fake(), en, opts);
    expect(r.ok).toBe(true);
    expect(r.checks.map((c) => [c.id, c.status])).toEqual([
      ["bun", "ok"], ["git", "ok"], ["claude", "ok"], ["codex", "ok"], ["nmem", "ok"], ["cua", "ok"], ["port", "ok"], ["data", "ok"],
    ]);
    expect(r.checks.every((c) => c.fix === undefined)).toBe(true);
    expect(byId(r, "claude").detail).toBe("signed in (2.1.319)");
    expect(byId(r, "git").detail).toBe("2.50.1");
    expect(byId(r, "nmem").detail).toBe("connected (local)");
  });

  test("D135: a harness version outside the verified range gets one quiet warning, nothing fails", async () => {
    const r = await runDoctor(fake({ out: { "claude --version": { code: 0, stdout: "2.1.400 (Claude Code)\n" }, "codex --version": { code: 0, stdout: "codex-cli 0.167.0\n" } } }), en, opts);
    expect(r.ok).toBe(true);
    const warns = r.checks.filter((c) => c.id === "facts");
    expect(warns).toHaveLength(1); // codex 0.167.0 is the verified one
    expect(warns[0]).toMatchObject({ status: "warn", required: false, label: "Claude Code 2.1.400" });
    expect(warns[0]!.detail).toContain("2.1.319");
  });

  test("Windows (D684, #270): PowerShell and npm lines, no curl | bash, no cua, the worker task read", async () => {
    const h = fake({
      tools: ["git", "schtasks", "reg"],
      platform: "win32",
      out: {
        "git --version": { code: 0, stdout: "git version 2.51.2.windows.1\n" },
        "schtasks /Query /TN Ducter\\Worker /FO LIST /V": { code: 1, stdout: "" },
        "reg query HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v DucterWorker": { code: 1, stdout: "" },
      },
    });
    const r = await runDoctor(h, en, opts);
    expect(byId(r, "claude")).toMatchObject({ status: "missing", fix: 'powershell -c "irm https://claude.ai/install.ps1 | iex"' });
    expect(byId(r, "codex").fix).toBe("npm install -g @openai/codex");
    expect(byId(r, "git")).toMatchObject({ status: "ok", detail: "2.51.2" });
    expect(byId(r, "service")).toMatchObject({ status: "missing", fix: "ducter service install --worker" });
    expect(r.checks.some((c) => c.id === "cua")).toBe(false);
    for (const c of r.checks) expect(c.fix ?? "").not.toContain("curl");
  });

  test("a fresh Mac: nothing installed, every missing item has one fix", async () => {
    const h = fake({ tools: [] });
    const r = await runDoctor(h, en, opts);
    expect(r.ok).toBe(false);
    expect(r.harnessReady).toBe(false);
    expect(h.calls).toEqual([]); // nothing missing gets executed
    expect(byId(r, "git")).toMatchObject({ status: "missing", required: true, fix: "xcode-select --install" });
    expect(byId(r, "claude")).toMatchObject({ status: "missing", required: true, fix: "curl -fsSL https://claude.ai/install.sh | bash" });
    expect(byId(r, "codex")).toMatchObject({ status: "missing", required: false, fix: "curl -fsSL https://chatgpt.com/codex/install.sh | sh", action: "install" });
    expect(byId(r, "nmem")).toMatchObject({ status: "missing", required: false });
    expect(byId(r, "cua")).toMatchObject({ status: "missing", required: false });
    for (const c of r.checks) if (c.status !== "ok") expect(c.fix).toBeTruthy();
  });

  test("Claude Code installed but logged out", async () => {
    const r = await runDoctor(fake({ tools: ["git", "claude"], out: { "claude auth status": { code: 1, stdout: JSON.stringify({ loggedIn: false }) } } }), en, opts);
    expect(byId(r, "claude")).toMatchObject({ status: "missing", required: true, detail: "installed, not signed in", fix: "claude auth login" });
    expect(r.ok).toBe(false);
  });

  test("Codex alone is enough; Claude Code becomes optional", async () => {
    const r = await runDoctor(fake({ tools: ["git", "codex"] }), en, opts);
    expect(r.ok).toBe(true);
    expect(r.harnessReady).toBe(true);
    expect(byId(r, "claude")).toMatchObject({ status: "missing", required: false });
  });

  test("Codex says 'Not logged in'", async () => {
    const r = await runDoctor(fake({ out: { "codex login status": { code: 1, stdout: "Not logged in\n" } } }), en, opts);
    expect(byId(r, "codex")).toMatchObject({ status: "missing", detail: "installed, not signed in", fix: "codex login" });
    expect(r.ok).toBe(true);
  });

  test("Mem installed but unreachable is a warning, not a blocker", async () => {
    const r = await runDoctor(fake({ out: { "nmem --json status": { code: 1, stdout: "connection refused" } } }), en, opts);
    expect(byId(r, "nmem")).toMatchObject({ status: "warn", required: false, fix: "nmem status" });
    expect(r.ok).toBe(true);
  });

  test("DUCTER_MEMORY=off says off, never 'connected', and doesn't ask nmem; modes are translated", async () => {
    const host = fake();
    const r = await runDoctor(host, zh, { ...opts, memoryOff: true });
    expect(byId(r, "nmem").detail).toBe("关着（DUCTER_MEMORY=off）：不读身份，不回想，不记");
    expect(host.calls.some((c) => c.startsWith("nmem"))).toBe(false);
    const remote = await runDoctor(fake({ out: { "nmem --json status": { code: 0, stdout: JSON.stringify({ status: "healthy", mode: "remote" }) } } }), zh, { ...opts, memoryOff: false });
    expect(byId(remote, "nmem").detail).toBe("已连接（远程）");
  });

  test("issue #2: a local nmem 0.10.118 answers status \"ok\" (a remote one \"healthy\"): both are reachable", async () => {
    const local = await runDoctor(fake({ out: { "nmem --json status": { code: 0, stdout: JSON.stringify({ status: "ok", version: "0.10.118", server_version: "0.10.118", mode: "local", backend: "local", database: true }) } } }), zh, { ...opts, memoryOff: false });
    expect(byId(local, "nmem")).toMatchObject({ status: "ok", detail: "已连接（本机）" });
    const down = await runDoctor(fake({ out: { "nmem --json status": { code: 1, stdout: JSON.stringify({ status: "error" }) } } }), zh, { ...opts, memoryOff: false });
    expect(byId(down, "nmem").status).toBe("warn");
  });

  test("port: taken by another program blocks; taken by Ducter does not", async () => {
    const busy = await runDoctor(fake({ port: "busy" }), en, opts);
    expect(byId(busy, "port")).toMatchObject({ status: "missing", required: true, fix: "DUCTER_PORT=7784 ducter up" });
    expect(busy.ok).toBe(false);
    const ours = await runDoctor(fake({ port: "ducter" }), en, opts);
    expect(byId(ours, "port")).toMatchObject({ status: "ok", detail: "Ducter is already running here" });
    expect(ours.ok).toBe(true);
  });

  test("unwritable data dir blocks", async () => {
    const r = await runDoctor(fake({ writable: false }), en, opts);
    expect(byId(r, "data")).toMatchObject({ status: "missing", required: true });
    expect(byId(r, "data").fix).toContain("/tmp/ducter-test");
  });

  test("bun: built into the binary, or too old from source", async () => {
    expect(byId(await runDoctor(fake({ compiled: true, bunVersion: "1.4.4" }), en, opts), "bun").detail).toBe("built in (bun 1.4.4)");
    const old = await runDoctor(fake({ bunVersion: "1.2.9" }), en, opts);
    expect(byId(old, "bun")).toMatchObject({ status: "missing", required: true });
  });

  test("zh output uses the zh strings and lines up CJK labels", async () => {
    const r = await runDoctor(fake({ tools: ["git", "codex"] }), zh, opts);
    const text = formatReport(r, zh);
    expect(text).toContain("检查这台 Mac");
    expect(text).toContain("修复：");
    expect(text).toContain("一切就绪");
    const rows = text.split("\n").filter((l) => /^  [✓✗·] /.test(l));
    expect(rows.length).toBe(8);
    // Every detail starts at the same display column, even after 2-column CJK labels.
    const cols = rows.map((l, i) => width(l.slice(0, l.indexOf(r.checks[i]!.detail.slice(0, 3)))));
    expect(new Set(cols).size).toBe(1);
  });

  test("the app can run installers and sign-ins itself: each carries its action", async () => {
    const out = { "claude auth status": { code: 1, stdout: JSON.stringify({ loggedIn: false }) } };
    const r = await runDoctor(fake({ tools: ["git", "claude"], out }), en, opts);
    expect(byId(r, "claude")).toMatchObject({ fix: "claude auth login", action: "signin" });
    expect(byId(r, "codex").action).toBe("install");
    const cua = byId(r, "cua").fix!;
    expect(byId(r, "cua").action).toBe("install");
    expect(cua.includes("https://cua.ai/driver/install.sh")).toBe(true);
    expect(cua.includes("--no-connect")).toBe(true); // never wires itself into the person's other agents
    expect(byId(r, "nmem")).toMatchObject({ fix: "https://mem.nowledge.co" });
    expect(byId(r, "nmem").action).toBeUndefined(); // a page, not a command
    expect(byId(r, "git").action).toBeUndefined();
  });

  test("cua-driver: too old to browse, or the two macOS switches still off", async () => {
    const old = await runDoctor(fake({ out: { "cua-driver --version": { code: 0, stdout: "cua-driver 0.6.8\n" }, "cua-driver list-tools": { code: 0, stdout: "page: legacy\n" } } }), en, opts);
    expect(byId(old, "cua")).toMatchObject({ status: "warn", required: false, fix: "cua-driver update --apply", action: "update" });
    const h = Object.assign(fake({ out: { "cua-driver permissions status --json": { code: 0, stdout: JSON.stringify({ accessibility: true, screen_recording: false }) } } }), { platform: "darwin" });
    const off = await runDoctor(h, en, opts);
    expect(byId(off, "cua")).toMatchObject({ status: "warn", fix: "cua-driver permissions grant", action: "grant" });
    expect(off.ok).toBe(true); // optional
    // Found in /Applications, off PATH (the app's installer leaves the shell profile alone).
    const app = "/Applications/CuaDriver.app/Contents/MacOS/cua-driver";
    const h2 = fake({ tools: ["git", "claude", app], out: { [`${app} --version`]: { code: 0, stdout: "cua-driver 0.44.0" }, [`${app} list-tools`]: HAPPY["cua-driver list-tools"]! } });
    const r2 = await runDoctor(Object.assign(h2, { exists: (p: string) => p === app }), en, opts);
    expect(byId(r2, "cua").status).toBe("ok");
  });

  test("the report names what to fix, then how many", async () => {
    const text = formatReport(await runDoctor(fake({ tools: [] }), en, opts), en);
    expect(text).toContain("fix: curl -fsSL https://claude.ai/install.sh | bash");
    expect(text).toContain("any one is enough");
    expect(text).toContain("One thing to fix"); // git; the agent is not counted (up starts without one)
  });

  // research/264 finding 6: words for a person, not a developer tool.
  test("no agent: any one is enough, neither is required or optional on its own, and up starts without one", async () => {
    for (const [t, lang] of [[en, "en"], [zh, "zh"]] as const) {
      const r = await runDoctor(fake({ tools: ["git"] }), t, opts);
      const text = formatReport(r, t);
      const row = (label: string) => text.split("\n").find((l) => l.includes(` ${label} `))!;
      // The same quiet mark on both agents, and no "(optional)" on either.
      expect(row("Claude Code").trimStart().startsWith("·")).toBe(true);
      expect(row("Codex").trimStart().startsWith("·")).toBe(true);
      expect(row("Codex")).not.toContain(t("doctor.optional").trim());
      // The builder's names only behind --verbose.
      expect(text).not.toContain("DeepSeek Harness");
      expect(text).not.toMatch(/\bpi\b/);
      expect(formatReport(r, t, undefined, { verbose: true })).toContain("DeepSeek Harness");
      expect(text).toContain(t("doctor.agentStart"));
      expect(text).not.toContain(t("doctor.needsFix.one"));
      // One bracket pair, no doubled space before a full-width bracket.
      expect(text).not.toMatch(/\) \(|）（|\s（/);
      expect(text).toContain(lang === "en" ? "not installed (your partner starts without knowing you, optional)" : "未安装（伙伴先从零开始认识你，可选）");
    }
  });

  test("with one agent ready, the others are quiet ways, never 'optional' or a fix to count", async () => {
    const out = { "codex login status": { code: 0, stdout: "Logged in using ChatGPT" } };
    const r = await runDoctor(fake({ tools: ["git", "codex"], out }), en, opts);
    const text = formatReport(r, en);
    expect(r.harnessReady).toBe(true);
    expect(text.split("\n").find((l) => l.includes(" Claude Code "))).not.toContain("optional");
    expect(text).not.toContain("any one is enough");
  });
});

describe("helpers", () => {
  test("versionAtLeast", () => {
    expect(versionAtLeast("1.4.4", "1.3.0")).toBe(true);
    expect(versionAtLeast("1.3.0", "1.3.0")).toBe(true);
    expect(versionAtLeast("1.2.21", "1.3.0")).toBe(false);
    expect(versionAtLeast("1.10.0", "1.9.0")).toBe(true);
    expect(versionAtLeast("1.4.4-canary.1", "1.4.4")).toBe(true);
  });

  test("width counts CJK as two columns", () => {
    expect(width("git")).toBe(3);
    expect(width("端口 7783")).toBe(9);
  });
});

describe("i18n", () => {
  test("zh and en have the same keys and placeholders", () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
    expect(Object.keys(STRINGS.zh).sort()).toEqual(Object.keys(STRINGS.en).sort());
    for (const k of Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[]) expect([k, ph(STRINGS.zh[k])]).toEqual([k, ph(STRINGS.en[k])]);
  });

  test("detectLocale", () => {
    expect(detectLocale({})).toBe("en");
    expect(detectLocale({ LANG: "zh_CN.UTF-8" })).toBe("zh");
    expect(detectLocale({ LANG: "zh_CN.UTF-8", LC_ALL: "en_US.UTF-8" })).toBe("en");
    expect(detectLocale({ LANG: "en_US.UTF-8", DUCTER_LOCALE: "zh" })).toBe("zh");
    expect(detectLocale({ LC_ALL: "C", LANG: "zh_TW.UTF-8" })).toBe("zh");
    // D292: a language without a table falls back to English, through its chain.
    expect(detectLocale({ LANG: "ko_KR.UTF-8" })).toBe("en");
    expect(detectLocale({ LANG: "ko_KR.UTF-8", DUCTER_LOCALE: "zh-Hant" })).toBe("zh");
  });

  test("D292: the translator takes any tag: ko speaks English, zh-Hant Chinese", () => {
    expect(translator("ko")("doctor.optional")).toBe(STRINGS.en["doctor.optional"]);
    expect(translator("zh-Hant")("doctor.optional")).toBe(STRINGS.zh["doctor.optional"]);
    expect(translator("zh-TW")("doctor.optional")).toBe(STRINGS.zh["doctor.optional"]);
  });

  test("interpolation leaves unknown placeholders visible", () => {
    expect(en("check.port", { port: 7783 })).toBe("Port 7783");
    expect(en("check.port")).toBe("Port {port}");
  });
});

describe("doctor on a Linux server", () => {
  const server = (m: Machine & { devices?: number } = {}, extra: Record<string, RunResult> = {}) => {
    const h = fake({ ...m, tools: [...(m.tools ?? ALL), "systemctl", "loginctl"], out: { ...m.out, ...extra } });
    return Object.assign(h, { platform: "linux", pairedDevices: () => m.devices ?? 0 });
  };
  const user = process.env.USER || "$USER";
  const svc = (active: string, linger: string) => ({
    "systemctl --user is-active ducter.service": { code: active === "active" ? 0 : 3, stdout: active + "\n" },
    [`loginctl show-user ${user} -p Linger`]: { code: 0, stdout: `Linger=${linger}\n` },
  });

  test("logged-out harnesses get the headless commands; service and devices rows appear", async () => {
    const r = await runDoctor(
      server(
        { out: { "claude auth status": { code: 1, stdout: JSON.stringify({ loggedIn: false, authMethod: "none" }) }, "codex login status": { code: 1, stdout: "Not logged in\n" } } },
        svc("inactive", "no"),
      ),
      en,
      opts,
    );
    expect(byId(r, "claude").fix).toBe("claude auth login");
    expect(byId(r, "claude").detail).toContain("paste the code back");
    expect(byId(r, "codex").fix).toBe("codex login --device-auth");
    expect(byId(r, "service")).toMatchObject({ status: "missing", required: false, fix: "ducter service install" });
    expect(byId(r, "devices")).toMatchObject({ status: "missing", fix: "ducter pair" });
    expect(formatReport(r, en)).toContain("Checking this server for Ducter");
  });

  test("a set-up server: service on with linger, one device, token login counts", async () => {
    const r = await runDoctor(
      server({ devices: 1, out: { "claude auth status": { code: 0, stdout: JSON.stringify({ loggedIn: true, authMethod: "oauth_token" }) } } }, svc("active", "yes")),
      en,
      opts,
    );
    expect(r.ok).toBe(true);
    expect(byId(r, "claude").detail).toContain("long-lived sign-in");
    expect(byId(r, "service").status).toBe("ok");
    expect(byId(r, "devices").detail).toBe("1 connected");
  });

  test("a Claude key in keys.env counts as signed in even when auth status says logged out", async () => {
    const r = await runDoctor(
      server(
        { read: { "/tmp/ducter-test/keys.env": "ANTHROPIC_AUTH_TOKEN=sk-ant-fake\n" }, out: { "claude auth status": { code: 1, stdout: JSON.stringify({ loggedIn: false, authMethod: "none" }) } } },
        svc("active", "yes"),
      ),
      en,
      opts,
    );
    expect(byId(r, "claude")).toMatchObject({ status: "ok", detail: "signed in (2.1.319)" });
  });

  // D549 (hel, 2026-11-24): Ducter as root. It works, but Claude Code won't take a task there.
  test("as root: a Runs as row says so with the way off root, and Claude Code reads won't run as root", async () => {
    const signedIn = { "claude auth status": { code: 0, stdout: JSON.stringify({ loggedIn: true, authMethod: "claude.ai" }) } };
    const root = await runDoctor(Object.assign(server({ devices: 1, out: signedIn }, svc("active", "yes")), { uid: () => 0 }), en, opts);
    expect(byId(root, "user")).toMatchObject({ status: "warn", required: false, fix: "https://ducter.ai/docs/install#signed-in-as-root" });
    expect(byId(root, "user").detail).toContain("Claude Code won't run here");
    expect(byId(root, "claude")).toMatchObject({ status: "warn", detail: "installed, but it won't run as root (Ducter runs as root here)" });
    const zhRoot = await runDoctor(Object.assign(server({ devices: 1, out: signedIn }, svc("active", "yes")), { uid: () => 0 }), translator("zh"), opts);
    expect(byId(zhRoot, "user").label).toBe("运行身份");
    const w = await runDoctor(Object.assign(server({ devices: 1, out: signedIn }, svc("active", "yes")), { uid: () => 1000 }), en, opts);
    expect(byId(w, "user").status).toBe("ok");
    expect(byId(w, "claude").status).toBe("ok");
  });

  test("service on without linger is a warning with the sudo line", async () => {
    const r = await runDoctor(server({}, svc("active", "no")), en, opts);
    expect(byId(r, "service")).toMatchObject({ status: "warn", fix: `sudo loginctl enable-linger ${user}` });
  });

  test("a server gets commands only, never an action for an app", async () => {
    const r = await runDoctor(server({ tools: ["git", "claude"], out: { "claude auth status": { code: 1, stdout: "{}" } } } as any), en, opts);
    expect(r.checks.every((c) => c.action === undefined)).toBe(true);
  });

  test("D506: a server without Poppler gets the PDF row with its own package manager's line", async () => {
    const r = await runDoctor(server({ tools: [...ALL, "dnf"] }, svc("active", "yes")), en, opts);
    expect(byId(r, "pdf")).toMatchObject({ status: "missing", required: false, fix: "sudo dnf install poppler-utils" });
    const has = await runDoctor(server({ tools: [...ALL, "pdftotext", "pdftoppm"] }, svc("active", "yes")), en, opts);
    expect(byId(has, "pdf")).toMatchObject({ status: "ok" });
    expect(byId(has, "pdf").fix).toBeUndefined();
  });

  test("D524: an out-of-memory stop in the last day is said, with who was biggest, and an old unit gets the reinstall line", async () => {
    const at = new Date(Date.now() - 3_600_000).toISOString();
    const journal = {
      "journalctl --user -u ducter.service --since -24h --no-pager -o short-iso -g OOM killer": {
        code: 0,
        stdout: ["2026-11-24T07:26:01+0000 hel systemd[1115]: ducter.service: The kernel OOM killer killed some processes in this unit.", "2026-11-24T07:27:26+0000 hel systemd[1115]: ducter.service: The kernel OOM killer killed some processes in this unit.", "2026-11-24T07:30:15+0000 hel systemd[1115]: ducter.service: The kernel OOM killer killed some processes in this unit.", ""].join("\n"),
      },
    };
    const record = JSON.stringify([{ at, kind: "low", availableMb: 300, totalMb: 7782, top: [{ pid: 300, name: "MainThread", rssMb: 2662, cmd: "/root/.cache/node/bin/node --max-old-space-size=4096 /w/node_modules/typescript/bin/tsc --noEmit" }, { pid: 100, name: "ducter", rssMb: 130, cmd: "ducter up", home: true }] }]);
    const files: Record<string, string> = { "/u/ducter.service": "[Service]\nRestart=on-failure\n", [`${opts.dataDir}/memory-watch.json`]: record };
    const h = Object.assign(server({ tools: [...ALL, "journalctl"] }, { ...svc("active", "yes"), ...journal }), { read: (p: string) => files[p] });
    const r = await runDoctor(h, en, { ...opts, unitPath: "/u/ducter.service" });
    expect(byId(r, "memory")).toMatchObject({ status: "warn", required: false, fix: "ducter service install" });
    expect(byId(r, "memory").detail).toBe("this server ran out of memory 3 times in the last day (last at 07:30); the biggest then was a task's node --max-old-space-size=4096 tsc --noEmit (2662 MB)");
    expect(r.ok).toBe(true);
    // A unit written by this Ducter: the stop is still said, with nothing to run.
    files["/u/ducter.service"] = "[Service]\nOOMPolicy=continue\n";
    const now = await runDoctor(h, zh, { ...opts, unitPath: "/u/ducter.service" });
    expect(byId(now, "memory")).toMatchObject({ status: "warn" });
    expect(byId(now, "memory").fix).toBeUndefined();
    expect(byId(now, "memory").detail).toContain("内存用完 3 次");
  });

  test("D524: no stop and an old unit: the reinstall line; no stop and a new unit: fine", async () => {
    const files: Record<string, string> = { "/u/ducter.service": "[Service]\nRestart=on-failure\n" };
    const h = Object.assign(server({}, svc("active", "yes")), { read: (p: string) => files[p] });
    expect(byId(await runDoctor(h, en, { ...opts, unitPath: "/u/ducter.service" }), "memory")).toMatchObject({ status: "warn", fix: "ducter service install" });
    files["/u/ducter.service"] = "OOMPolicy=continue\n";
    expect(byId(await runDoctor(h, en, { ...opts, unitPath: "/u/ducter.service" }), "memory")).toMatchObject({ status: "ok" });
    // The home brought the unit up to date at its start after the update: the service row says so.
    files[`${opts.dataDir}/unit-refreshed.json`] = JSON.stringify({ at: new Date().toISOString() });
    expect(byId(await runDoctor(h, zh, { ...opts, unitPath: "/u/ducter.service" }), "service").detail).toContain("已更新服务配置");
  });

  test("a Mac shows no server rows", async () => {
    const r = await runDoctor(fake(), en, opts);
    expect(r.checks.some((c) => c.id === "service" || c.id === "devices" || c.id === "pdf" || c.id === "memory")).toBe(false);
  });
});

// Fresh-user QA (`up --port 7798 --data-dir <scratch>`): every hint dropped the flags, the
// first-run line called Mem ready with memory off, and --help ran an option into its text.
describe("hints carry the flags used", () => {
  test("commands keep --port and --data-dir; none given, the bare command", () => {
    const t = translator("en", commandsFor({ port: 7798, dataDir: "/tmp/qa data" }));
    expect(t("up.hintNoDesktop", { name: "Ducter" })).toContain("ducter status --port 7798 --data-dir '/tmp/qa data' shows");
    expect(t("status.notRunning", { port: 7798 })).toBe("Ducter isn't running on port 7798. Start it with: ducter up --port 7798 --data-dir '/tmp/qa data'");
    expect(t("up.reach.value")).toContain("ducter pair --port 7798");
    expect(en("doctor.allGood")).toBe("All set. Start with: ducter up");
    expect(translator("zh", commandsFor({ port: 7798 }))("doctor.allGood")).toBe("一切就绪。开始：ducter up --port 7798");
  });

  test("memory off is never listed as ready", async () => {
    const line = formatSummary(await runDoctor(fake(), en, { ...opts, memoryOff: true }), en);
    expect(line).toContain("Claude Code");
    expect(line).not.toContain("Nowledge Mem");
    expect(formatSummary(await runDoctor(fake(), en, { ...opts, memoryOff: false }), en)).toContain("Nowledge Mem");
  });

  test("--help: every option's text starts in the same column", () => {
    const rows = helpText(en).split("\n").filter((l) => l.startsWith("  --"));
    const col = (l: string) => l.search(/(?<=\S) {2,}\S/) + l.slice(l.search(/(?<=\S) {2,}\S/)).search(/\S/);
    expect(rows.length).toBeGreaterThan(5);
    expect(new Set(rows.map(col)).size).toBe(1);
  });
});

test("probes run with a scoped environment (D102): a harness sees its own keys, nothing else does", () => {
  const env = { PATH: "/usr/bin", HOME: "/h", ANTHROPIC_API_KEY: "sk-ant", OPENAI_API_KEY: "sk-oa", NMEM_API_KEY: "nm", DUCTER_MCP_SECRET: "m", AWS_SECRET_ACCESS_KEY: "a" };
  const claude = probeEnv(["claude", "auth", "status"], env);
  expect(claude.ANTHROPIC_API_KEY).toBe("sk-ant");
  expect(claude.OPENAI_API_KEY).toBeUndefined();
  expect(probeEnv(["/opt/bin/codex", "login", "status"], env).OPENAI_API_KEY).toBe("sk-oa");
  expect(probeEnv(["codex"], env).ANTHROPIC_API_KEY).toBeUndefined();
  expect(probeEnv(["nmem", "--json", "status"], env)).toEqual({ PATH: "/usr/bin", HOME: "/h", NMEM_API_KEY: "nm" });
  for (const cmd of ["git", "cua-driver", "systemctl"]) expect(probeEnv([cmd], env)).toEqual({ PATH: "/usr/bin", HOME: "/h" });
});
