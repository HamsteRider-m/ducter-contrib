// D-PENDING: the push gate in a marked task's own environment, with real git (no network: a bare
// repository on disk is the remote) and a fake gh. Its push is refused with the way to ask; the
// repository's own hooks still run; without the mark git behaves as before; gh pr create/merge/ready
// are refused and everything else reaches the real gh.
import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureGate, gateEnv, HOOK_NAMES } from "../src/push-gate.ts";
import { harnessEnv } from "../src/oar.ts";

const root = mkdtempSync(join(tmpdir(), "ducter-gate-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function run(cmd: string[], cwd: string, env: Record<string, string | undefined>) {
  const p = Bun.spawnSync(cmd, { cwd, env: env as Record<string, string>, stdout: "pipe", stderr: "pipe" });
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
}

const base: Record<string, string | undefined> = {
  PATH: process.env.PATH,
  HOME: join(root, "home"),
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.invalid",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.invalid",
};
mkdirSync(join(root, "home"), { recursive: true });

function repo(name: string) {
  const remote = join(root, `${name}.git`);
  const work = join(root, name);
  run(["git", "init", "--bare", "-q", remote], root, base);
  run(["git", "init", "-q", "-b", "main", work], root, base);
  run(["git", "remote", "add", "origin", remote], work, base);
  writeFileSync(join(work, "a.txt"), "a\n");
  run(["git", "add", "a.txt"], work, base);
  run(["git", "commit", "-q", "-m", "a"], work, base);
  return { remote, work };
}

const dirs = ensureGate(join(root, "data"));
const marked = { ...base, DUCTER_UNTRUSTED: "web,account", ...gateEnv(base, dirs, "darwin") };

test("a marked task's git push is refused, says why and how to ask, and nothing reaches the remote", () => {
  const { remote, work } = repo("marked");
  const r = run(["git", "push", "-u", "origin", "main"], work, marked);
  expect(r.code).not.toBe(0);
  expect(r.err).toContain("doesn't push by itself");
  expect(r.err).toContain("web,account");
  expect(r.err).toContain("step branch_push");
  expect(run(["git", "branch", "--list"], remote, base).out.trim()).toBe("");
});

test("without the mark the same push goes through", () => {
  const { remote, work } = repo("plain");
  expect(run(["git", "push", "-q", "-u", "origin", "main"], work, base).code).toBe(0);
  expect(run(["git", "branch", "--list"], remote, base).out).toContain("main");
});

test("the repository's own hooks still run through the gate (its pre-commit can still refuse)", () => {
  const { work } = repo("hooks");
  const hook = join(work, ".git", "hooks", "pre-commit");
  writeFileSync(hook, "#!/bin/sh\necho own-hook-ran >&2\nexit 1\n");
  chmodSync(hook, 0o755);
  writeFileSync(join(work, "b.txt"), "b\n");
  run(["git", "add", "b.txt"], work, marked);
  const r = run(["git", "commit", "-m", "b"], work, marked);
  expect(r.code).not.toBe(0);
  expect(r.err).toContain("own-hook-ran");
  // A repository with its own hooks folder (core.hooksPath, as husky sets it) is followed too.
  mkdirSync(join(work, ".hooks"));
  writeFileSync(join(work, ".hooks", "pre-commit"), "#!/bin/sh\necho husky-ran >&2\nexit 0\n");
  chmodSync(join(work, ".hooks", "pre-commit"), 0o755);
  run(["git", "config", "core.hooksPath", ".hooks"], work, base);
  const ok = run(["git", "commit", "-m", "b"], work, marked);
  expect(ok.code).toBe(0);
  expect(ok.err).toContain("husky-ran");
});

test("gh: pr create, merge and ready are refused for a marked task; everything else reaches the real gh", () => {
  const real = join(root, "realbin");
  mkdirSync(real, { recursive: true });
  writeFileSync(join(real, "gh"), '#!/bin/sh\necho "real gh: $*"\n');
  chmodSync(join(real, "gh"), 0o755);
  const env = { ...marked, ...gateEnv({ ...base, PATH: `${real}:${base.PATH}` }, dirs, "darwin") };
  for (const args of [["pr", "create", "--fill"], ["-R", "o/r", "pr", "merge", "7"], ["pr", "ready"], ["pr", "new"]]) {
    const r = run(["gh", ...args], root, env);
    expect(r.code).toBe(1);
    expect(r.err).toContain("step pr_open");
  }
  expect(run(["gh", "pr", "view", "7"], root, env).out).toBe("real gh: pr view 7\n");
  expect(run(["gh", "auth", "status"], root, env).out).toBe("real gh: auth status\n");
  const { DUCTER_UNTRUSTED: _, ...unmarked } = env;
  expect(run(["gh", "pr", "create", "--fill"], root, unmarked).out).toBe("real gh: pr create --fill\n");
});

test("gateEnv appends after git config the person already set, and harnessEnv turns it on only for a marked spec", () => {
  const e = gateEnv({ GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.longpaths", PATH: "/usr/bin" }, dirs, "darwin");
  expect(e).toMatchObject({ GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_1: "core.hooksPath", GIT_CONFIG_VALUE_1: dirs.hooks, PATH: `${dirs.bin}:/usr/bin` });
  expect(gateEnv({}, dirs, "win32").PATH).toBeUndefined();
  expect(HOOK_NAMES).toContain("pre-commit");
  const inherited = { PATH: "/usr/bin", HOME: "/h" };
  const on = harnessEnv("codex", { dataDir: join(root, "data2"), inherited }, { DUCTER_UNTRUSTED: "chat" });
  expect(on.DUCTER_UNTRUSTED).toBe("chat");
  expect(on.GIT_CONFIG_KEY_0).toBe("core.hooksPath");
  expect(on.PATH?.startsWith(join(root, "data2", "push-gate", "bin"))).toBe(true);
  const off = harnessEnv("codex", { dataDir: join(root, "data3"), inherited }, {});
  expect(off.GIT_CONFIG_KEY_0).toBeUndefined();
  expect(off.PATH).toBeUndefined();
});

test("the brief of a marked task says it started from untrusted content and how its branch goes out; others' don't", async () => {
  const { taskBrief } = await import("../src/brief.ts");
  const b = { partnerName: "Ducter", taskId: "t1", title: "x", brief: "fix it", place: { kind: "none" as const }, cwd: "/w", mcpServerName: "ducter" };
  const marked = taskBrief({ ...b, untrusted: { from: ["web", "chat"] } });
  expect(marked).toContain("## Started from untrusted content");
  expect(marked).toContain("a web page, other people's messages in a chat");
  expect(marked).toContain('`step` "branch_push"');
  expect(taskBrief(b)).not.toContain("Started from untrusted content");
});
