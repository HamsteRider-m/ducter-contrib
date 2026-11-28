import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { translator } from "../src/i18n.ts";
import { agentLabel, bundleIdAround, dataDirIsOurs, executeUninstall, formatPlan, planUninstall, RC_BEGIN, RC_END, stripRcBlock, type Runner } from "../src/uninstall.ts";
import { caddyBlock } from "../src/domain.ts";

const t = translator("en");
const git = (dir: string, ...args: string[]) => {
  const r = Bun.spawnSync(["git", "-C", dir, ...args], { stdout: "pipe", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.toString();
};

let home: string;
let dataDir: string;
let repo: string;
const label = "co.nowledge.ducter.test.agent";

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "ducter-uninstall-"));
  dataDir = join(home, ".ducter");
  mkdirSync(join(dataDir, "browser-profiles", "default"), { recursive: true });
  writeFileSync(join(dataDir, "ducter.db"), "log");
  writeFileSync(join(dataDir, "persona.json"), "{}");
  mkdirSync(join(home, "Library", "LaunchAgents"), { recursive: true });
  writeFileSync(join(home, "Library", "LaunchAgents", `${label}.plist`), "<plist/>");
  writeFileSync(join(home, "Library", "LaunchAgents", "com.other.agent.plist"), "<plist/>");
  mkdirSync(join(home, "Library", "Application Support", "Ducter", "updates"), { recursive: true }); // the real app's
  mkdirSync(join(home, "Library", "Application Support", "co.nowledge.ducter.test", "updates"), { recursive: true });
  mkdirSync(join(home, "Library", "Caches", "co.nowledge.ducter.test"), { recursive: true });
  mkdirSync(join(home, "Library", "Caches", "com.other"), { recursive: true });
  // A real repo with a task worktree on a ducter/* branch and an uncommitted change in it.
  repo = join(home, "dev", "app");
  mkdirSync(repo, { recursive: true });
  git(repo, "init", "-q", "-b", "main");
  git(repo, "-c", "user.email=t@e.st", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init");
  mkdirSync(join(dataDir, "worktrees"), { recursive: true });
  git(repo, "worktree", "add", "-q", "-b", "ducter/fix-tests", join(dataDir, "worktrees", "t1"));
  writeFileSync(join(dataDir, "worktrees", "t1", "wip.txt"), "unsaved");
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const plan = (all: boolean, extra: Partial<Parameters<typeof planUninstall>[0]> = {}) =>
  planUninstall({ home, dataDir, platform: "darwin", agentLabel: label, execPath: "/usr/local/bin/ducter", all, t, env: {}, ...extra });

/** D204: the Ducter folder (~/ducter) as Ducter leaves it: marked, a task's worktree, maybe projects. */
function ducterFolderWith(o: { projects?: string[]; unsaved?: boolean } = {}) {
  const folder = join(home, "ducter");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, ".ducter-folder"), "Ducter's\n");
  const wt = join(folder, "worktrees", "app", "add-search");
  git(repo, "worktree", "add", "-q", "-b", "ducter/add-search", wt);
  if (o.unsaved) writeFileSync(join(wt, "wip.txt"), "unsaved");
  for (const n of o.projects ?? []) {
    mkdirSync(join(folder, "projects", n, ".git"), { recursive: true });
    writeFileSync(join(folder, "projects", n, "mine.txt"), "the user's");
  }
  return { folder, wt };
}

function fakeRunner(healthy = false) {
  const calls: string[][] = [];
  const r: Runner = { uid: 501, run: async (c) => (calls.push(c), { code: 0, stdout: "" }), healthy: async () => healthy, sleep: async () => {} };
  return { r, calls };
}

describe("planUninstall", () => {
  test("without --all: only the background item, data kept", () => {
    const p = plan(false);
    expect(p.remove.map((x) => x.kind)).toEqual(["agent"]);
    expect(p.remove[0]!.path).toBe(join(home, "Library", "LaunchAgents", `${label}.plist`));
    expect(p.keep.map((k) => k.what)).toContain(t("uninstall.keep.data"));
    expect(p.warnings).toEqual([]);
    // The app's Remove page names its own choice, not a terminal flag.
    const app = plan(false, { fromApp: true }).keep.map((k) => k.what).join(" ");
    expect(app).toContain(t("uninstall.keep.data.fromApp"));
    expect(app).not.toContain("--all");
  });

  test("--all: data, worktree warning, app link, Library folders of this bundle only", () => {
    mkdirSync(join(home, ".local", "bin"), { recursive: true });
    symlinkSync(join(home, "Gone", "Ducter.app", "Contents", "Helpers", "ducter"), join(home, ".local", "bin", "ducter")); // an app since deleted
    const p = plan(true);
    const paths = p.remove.map((x) => x.path);
    expect(paths).toContain(dataDir);
    expect(paths).toContain(join(home, ".local", "bin", "ducter"));
    expect(paths).toContain(join(home, "Library", "Application Support", "co.nowledge.ducter.test"));
    expect(paths).not.toContain(join(home, "Library", "Application Support", "Ducter"));
    expect(paths).toContain(join(home, "Library", "Caches", "co.nowledge.ducter.test"));
    expect(paths.some((x) => x.includes("com.other"))).toBe(false);
    expect(p.remove.find((x) => x.kind === "data")!.bytes).toBeGreaterThan(0);
    expect(p.warnings.map((w) => w.id)).toEqual(["unsaved-worktree"]);
    expect(p.repos!.map((r) => r.replace("/private", ""))).toEqual([repo.replace("/private", "")]);
    expect(p.keep.map((k) => k.what)).toEqual(expect.arrayContaining(["Your repos and their ducter/* branches", "Nowledge Mem", "cua-driver", "Ducter.app"]));
    expect(formatPlan(p, t, home)).toContain("~/.ducter");
  });

  test("D198: a worktree at <repo>/<slug> counts and warns like one at <taskId>", () => {
    const nested = join(dataDir, "worktrees", "app", "fix-login");
    git(repo, "worktree", "add", "-q", "-b", "ducter/fix-login", nested);
    writeFileSync(join(nested, "wip.txt"), "unsaved");
    const p = plan(true);
    expect(p.warnings.filter((w) => w.id === "unsaved-worktree").map((w) => w.path).sort()).toEqual([join(dataDir, "worktrees", "app", "fix-login"), join(dataDir, "worktrees", "t1")].sort());
    expect(p.remove.find((x) => x.kind === "data")!.what).toContain("2");
  });

  test("D204: the Ducter folder's worktrees go (counted, an unsaved one warned); the projects Ducter cloned stay, and the listing says so", () => {
    const { folder, wt } = ducterFolderWith({ projects: ["ducter", "con"], unsaved: true });
    const p = plan(true);
    expect(p.remove.find((x) => x.path === join(folder, "worktrees"))).toMatchObject({ kind: "worktree", what: t("uninstall.item.worktrees", { n: 1 }) });
    expect(p.remove.some((x) => x.path === folder || x.path.startsWith(join(folder, "projects")))).toBe(false);
    expect(p.warnings.filter((w) => w.id === "unsaved-worktree").map((w) => w.path)).toContain(wt);
    expect(p.keep).toContainEqual({ what: t("uninstall.keep.projects", { n: 2 }), detail: t("uninstall.keep.projects.detail", { dir: join(folder, "projects") }) });
    const text = formatPlan(p, t, home);
    expect(text).toContain("~/ducter/worktrees");
    expect(text).toContain("The 2 projects Ducter cloned for you: ~/ducter/projects, yours: uninstall never removes them");
    expect(p.repos?.some((r) => r.endsWith("/dev/app"))).toBe(true);
  });

  test("D204: with no projects in it, the whole Ducter folder goes; someone else's ~/ducter is never listed", () => {
    const { folder } = ducterFolderWith();
    expect(plan(true).remove.find((x) => x.path === folder)).toMatchObject({ kind: "folder", what: t("uninstall.item.folder", { n: 1 }) });
    // Without --all nothing of it is listed.
    expect(plan(false).remove.some((x) => x.path.startsWith(folder))).toBe(false);
    // A ~/ducter Ducter didn't mark (a clone of the ducter repo): untouched, and the fallback is empty.
    rmSync(join(folder, ".ducter-folder"));
    writeFileSync(join(folder, "README.md"), "theirs");
    const p = plan(true);
    expect(p.remove.some((x) => x.path.startsWith(folder))).toBe(false);
  });

  test("the keep lines name only the AI agents found, as they are; none found, none named", () => {
    const keepOf = (agents?: { name: string; signedIn: boolean }[]) => plan(false, { agents }).keep;
    expect(keepOf(undefined).some((k) => /Claude Code|Codex/.test(k.what))).toBe(false);
    expect(keepOf([]).some((k) => /Claude Code|Codex/.test(k.what))).toBe(false);
    const k = keepOf([{ name: "Claude Code", signedIn: true }, { name: "Codex", signedIn: false }]);
    expect(k).toContainEqual({ what: "Claude Code", detail: "stays installed and signed in" });
    expect(k).toContainEqual({ what: "Codex", detail: "stays installed" });
  });

  test("a link to another copy of Ducter.app that still exists is that copy's, and stays", () => {
    const other = join(home, "Other", "Ducter.app", "Contents", "Helpers");
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, "ducter"), "binary");
    mkdirSync(join(home, ".local", "bin"), { recursive: true });
    symlinkSync(join(other, "ducter"), join(home, ".local", "bin", "ducter"));
    expect(plan(true).remove.some((x) => x.kind === "link")).toBe(false);
    expect(plan(true).keep.some((k) => k.detail.includes("another copy"))).toBe(true);
    expect(plan(true, { execPath: join(other, "ducter") }).remove.some((x) => x.kind === "link")).toBe(true);
  });

  test("a copied ducter in ~/.local/bin is kept, with how to remove it", () => {
    mkdirSync(join(home, ".local", "bin"), { recursive: true });
    writeFileSync(join(home, ".local", "bin", "ducter"), "binary");
    const p = plan(true);
    expect(p.remove.some((x) => x.kind === "link")).toBe(false);
    expect(p.keep.some((k) => k.detail.includes("rm "))).toBe(true);
  });

  test("safety: a data dir set to $HOME or / is never removed", () => {
    for (const d of [home, "/"]) {
      const p = plan(true, { dataDir: d });
      expect(p.remove.some((x) => x.kind === "data")).toBe(false);
      expect(p.warnings.map((w) => w.id)).toContain("unsafe-data-dir");
    }
    const other = join(home, "Documents");
    mkdirSync(other);
    expect(dataDirIsOurs(other, home)).toBe(false);
    expect(dataDirIsOurs(dataDir, home)).toBe(true);
  });

  test("linux: the systemd unit", () => {
    const unit = join(home, ".config", "systemd", "user", "ducter.service");
    mkdirSync(join(unit, ".."), { recursive: true });
    writeFileSync(unit, "[Unit]");
    const p = plan(false, { platform: "linux" });
    expect(p.remove).toEqual([{ path: unit, what: t("uninstall.item.service"), kind: "service" }]);
    expect(p.keep.some((k) => k.what === "Ducter.app")).toBe(false);
  });

  // Fresh-user QA: `uninstall --all --data-dir <scratch>` also took the real LaunchAgent and the
  // app's Library folders. One instance at a time.
  test("--data-dir of another instance: its data only; the background item and app files stay", () => {
    const scratch = join(home, "scratch", "data");
    mkdirSync(scratch, { recursive: true });
    writeFileSync(join(scratch, "ducter.db"), "log");
    const agent = join(home, "Library", "LaunchAgents", `${label}.plist`);
    writeFileSync(agent, `<plist><dict><key>EnvironmentVariables</key><dict><key>DUCTER_DATA_DIR</key>\n\t<string>${dataDir}</string></dict></dict></plist>`);
    mkdirSync(join(home, ".local", "bin"), { recursive: true });
    symlinkSync(join(home, "Gone", "Ducter.app", "Contents", "Helpers", "ducter"), join(home, ".local", "bin", "ducter"));
    const p = plan(true, { dataDir: scratch });
    expect(p.remove.map((x) => x.path)).toEqual([scratch]);
    const kept = p.keep.map((k) => `${k.what}: ${k.detail}`).join("\n");
    expect(kept).toContain(`${t("uninstall.item.agent")}: ${t("uninstall.keep.otherInstance", { dir: dataDir })}`);
    expect(kept).toContain(t("uninstall.item.appdata"));
    expect(kept).toContain(join(home, ".local", "bin", "ducter"));
    // Without --all nothing at all: the background item is the other instance's.
    expect(plan(false, { dataDir: scratch }).remove).toEqual([]);
    // The default instance still takes everything it owns.
    expect(plan(true).remove.map((x) => x.kind)).toEqual(expect.arrayContaining(["agent", "data", "link", "appdata"]));
  });

  test("a background item that runs the given data folder goes with it", () => {
    const scratch = join(home, "scratch", "data");
    mkdirSync(scratch, { recursive: true });
    writeFileSync(join(scratch, "ducter.db"), "log");
    writeFileSync(join(home, "Library", "LaunchAgents", `${label}.plist`), `<key>DUCTER_DATA_DIR</key><string>${scratch}</string>`);
    expect(plan(true, { dataDir: scratch }).remove.map((x) => x.kind)).toEqual(expect.arrayContaining(["agent", "data", "appdata"]));
    // With no background item at all, only ~/.ducter owns the app's files.
    rmSync(join(home, "Library", "LaunchAgents", `${label}.plist`));
    expect(plan(true, { dataDir: scratch }).remove.map((x) => x.kind)).toEqual(["data"]);
    const unit = join(home, ".config", "systemd", "user", "ducter.service");
    mkdirSync(join(unit, ".."), { recursive: true });
    writeFileSync(unit, `[Service]\nEnvironment="DUCTER_DATA_DIR=${dataDir}"\n`);
    expect(plan(false, { platform: "linux", dataDir: scratch }).remove).toEqual([]);
    expect(plan(false, { platform: "linux" }).remove.map((x) => x.kind)).toEqual(["service"]);
  });
});

describe("executeUninstall", () => {
  test("D204: the worktrees in the Ducter folder go; the projects stay, even in a data folder that goes", async () => {
    const { folder } = ducterFolderWith({ projects: ["ducter"] });
    const { r } = fakeRunner();
    const res = await executeUninstall(plan(true), { runner: r, port: 1, label, t });
    expect(res.failed).toEqual([]);
    expect(existsSync(join(folder, "worktrees"))).toBe(false);
    expect(readFileSync(join(folder, "projects", "ducter", "mine.txt"), "utf8")).toBe("the user's");
    expect(git(repo, "worktree", "list")).not.toContain("add-search");
    // A Ducter with a data folder of its own keeps its Ducter folder inside it: the data goes, the projects stay.
    const own = join(home, "own-data");
    mkdirSync(join(own, "ducter", "projects", "api"), { recursive: true });
    writeFileSync(join(own, "ducter", ".ducter-folder"), "x");
    writeFileSync(join(own, "ducter", "projects", "api", "a.txt"), "keep");
    mkdirSync(join(own, "ducter", "worktrees", "api", "x"), { recursive: true });
    writeFileSync(join(own, "ducter.db"), "log");
    const p2 = plan(true, { dataDir: own });
    expect(p2.spare).toEqual([join(own, "ducter", "projects")]);
    await executeUninstall(p2, { runner: r, port: 1, label, t });
    expect(readFileSync(join(own, "ducter", "projects", "api", "a.txt"), "utf8")).toBe("keep");
    expect(existsSync(join(own, "ducter.db"))).toBe(false);
    expect(existsSync(join(own, "ducter", "worktrees"))).toBe(false);
  });

  test("--all removes only Ducter's paths; the repo and its branch stay; worktree pruned", async () => {
    const p = plan(true);
    const { r, calls } = fakeRunner();
    const res = await executeUninstall(p, { runner: r, port: 1, label, t });
    expect(res.failed).toEqual([]);
    expect(calls[0]).toEqual(["/bin/launchctl", "bootout", `gui/501/${label}`]);
    expect(existsSync(dataDir)).toBe(false);
    expect(existsSync(join(home, "Library", "LaunchAgents", `${label}.plist`))).toBe(false);
    expect(existsSync(join(home, "Library", "LaunchAgents", "com.other.agent.plist"))).toBe(true);
    expect(existsSync(join(home, "Library", "Caches", "com.other"))).toBe(true);
    expect(existsSync(join(repo, ".git"))).toBe(true);
    expect(git(repo, "branch", "--list", "ducter/*")).toContain("ducter/fix-tests");
    // The pruned worktree by its own path (a random temp name like "o1At13" can contain "t1" itself).
    expect(git(repo, "worktree", "list")).not.toContain(join("worktrees", "t1"));
  });

  test("without --all: the background item only", async () => {
    const { r } = fakeRunner();
    const res = await executeUninstall(plan(false), { runner: r, port: 1, label, t });
    expect(res.removed).toEqual([join(home, "Library", "LaunchAgents", `${label}.plist`)]);
    expect(existsSync(join(dataDir, "ducter.db"))).toBe(true);
  });

  test("a Ducter still answering stops it before any data is touched", async () => {
    const { r } = fakeRunner(true);
    const res = await executeUninstall(plan(true), { runner: r, port: 1, label, t });
    expect(res.warnings.map((w) => w.id)).toContain("running-elsewhere");
    expect(existsSync(join(dataDir, "ducter.db"))).toBe(true);
  }, 15_000);

  test("linux service: disable --now, remove, daemon-reload", async () => {
    const unit = join(home, ".config", "systemd", "user", "ducter.service");
    mkdirSync(join(unit, ".."), { recursive: true });
    writeFileSync(unit, "[Unit]");
    const { r, calls } = fakeRunner();
    await executeUninstall(plan(false, { platform: "linux" }), { runner: r, port: 1, label, t });
    expect(calls).toEqual([
      ["systemctl", "--user", "disable", "--now", "ducter.service"],
      ["systemctl", "--user", "daemon-reload"],
    ]);
    expect(existsSync(unit)).toBe(false);
  });
});

describe("a clean reinstall on a Linux server (uninstall --all as root)", () => {
  test("the unit, this binary, the /usr/local/bin link, the PATH lines and Ducter's Caddy site go; other sites, Caddy and the rest of the profile stay", async () => {
    const unit = join(home, ".config", "systemd", "user", "ducter.service");
    mkdirSync(join(unit, ".."), { recursive: true });
    writeFileSync(unit, "[Unit]");
    const bin = join(home, ".local", "bin");
    mkdirSync(bin, { recursive: true });
    const self = join(bin, "ducter");
    writeFileSync(self, "binary");
    const global = join(home, "usr-local-bin");
    mkdirSync(global);
    symlinkSync(self, join(global, "ducter"));
    const profile = `alias ll='ls -l'\n\n${RC_BEGIN} (ducter uninstall --all removes these lines)\nexport PATH="$HOME/.local/bin:$PATH"\n${RC_END}\n`;
    writeFileSync(join(home, ".bashrc"), profile);
    const other = "shop.example.com {\n\treverse_proxy 127.0.0.1:3000\n}\n";
    const caddyfile = { path: "/etc/caddy/Caddyfile", text: other + "\n" + caddyBlock("ducter.example.com", 7777) + "\n" };
    const p = plan(true, { platform: "linux", execPath: self, globalBin: global, caddyfile });
    expect(p.remove.map((x) => x.kind).sort()).toEqual(["caddy", "data", "link", "link", "rc", "service"]);
    expect(p.remove.find((x) => x.kind === "caddy")!.what).toBe("Ducter's site in Caddy (ducter.example.com)");
    expect(p.keep.some((k) => k.what === "Caddy")).toBe(true);
    const sites: string[] = [];
    const { r } = fakeRunner();
    r.removeCaddySite = async (path) => (sites.push(path), { ok: true });
    const res = await executeUninstall(p, { runner: r, port: 1, label, t, git: () => "" });
    expect(res.failed).toEqual([]);
    for (const gone of [unit, self, join(global, "ducter"), dataDir]) expect(existsSync(gone)).toBe(false);
    expect(readFileSync(join(home, ".bashrc"), "utf8")).toBe("alias ll='ls -l'\n");
    expect(sites).toEqual(["/etc/caddy/Caddyfile"]);
  });
  test("the profile lines come out once, whatever else is there; a link to someone else's ducter stays", () => {
    const block = `${RC_BEGIN}\nexport PATH="$HOME/.local/bin:$PATH"\n${RC_END}`;
    expect(stripRcBlock(`a\n${block}\nb\n`)).toBe("a\nb\n");
    expect(stripRcBlock("a\nb\n")).toBe("a\nb\n");
    const global = join(home, "usr-local-bin");
    mkdirSync(global);
    symlinkSync("/opt/other/ducter", join(global, "ducter"));
    expect(plan(true, { platform: "linux", globalBin: global }).remove.some((x) => x.path === join(global, "ducter"))).toBe(false);
  });
});

describe("agent label", () => {
  test("env, then the bundle around the helper, then the default", () => {
    const app = join(home, "X.app", "Contents");
    mkdirSync(join(app, "Helpers"), { recursive: true });
    writeFileSync(join(app, "Info.plist"), "<dict><key>CFBundleIdentifier</key>\n\t<string>co.nowledge.ducter.scratch</string></dict>");
    const exe = join(app, "Helpers", "ducter");
    expect(bundleIdAround(exe)).toBe("co.nowledge.ducter.scratch");
    expect(agentLabel({}, exe)).toBe("co.nowledge.ducter.scratch.agent");
    expect(agentLabel({ DUCTER_AGENT_LABEL: "x.agent" }, exe)).toBe("x.agent");
    expect(agentLabel({}, "/usr/local/bin/ducter")).toBe("co.nowledge.ducter.agent");
  });
});
