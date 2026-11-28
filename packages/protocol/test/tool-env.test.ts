// D102: helpers Ducter runs itself (nmem, git, gh, the doctor's probes) get an allowlist, never
// the whole environment.
import { expect, test } from "bun:test";
import { ghEnv, gitEnv, nmemEnv, toolEnv } from "../src/tool-env.ts";

const inherited = {
  PATH: "/usr/bin", HOME: "/h", LANG: "en_US.UTF-8", LC_ALL: "C", HTTPS_PROXY: "http://p", SSH_AUTH_SOCK: "/s",
  ANTHROPIC_API_KEY: "sk-ant", OPENAI_API_KEY: "sk-oa", CLAUDE_CODE_OAUTH_TOKEN: "o", DUCTER_MCP_SECRET: "m", AWS_SECRET_ACCESS_KEY: "a",
  NMEM_API_KEY: "nm", NMEM_SPACE: "work", GIT_AUTHOR_NAME: "Wei", GIT_SSH_COMMAND: "ssh -i k", GIT_TOKEN: "t",
  GH_TOKEN: "ghp", GITHUB_TOKEN: "ght", GH_HOST: "github.com", RANDOM_SETTING: "1",
};
const SECRETS = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "DUCTER_MCP_SECRET", "AWS_SECRET_ACCESS_KEY"];

test("basics only: paths, locale, proxies; no keys, nothing unknown", () => {
  const e = toolEnv({ inherited });
  expect(e).toMatchObject({ PATH: "/usr/bin", HOME: "/h", LANG: "en_US.UTF-8", LC_ALL: "C", HTTPS_PROXY: "http://p" });
  for (const k of [...SECRETS, "NMEM_API_KEY", "GH_TOKEN", "RANDOM_SETTING", "SSH_AUTH_SOCK"]) expect(e[k]).toBeUndefined();
});

test("nmem: its own NMEM_* (its key too), nothing else secret", () => {
  const e = nmemEnv(inherited);
  expect(e).toMatchObject({ NMEM_API_KEY: "nm", NMEM_SPACE: "work", PATH: "/usr/bin" });
  for (const k of [...SECRETS, "GH_TOKEN", "GIT_AUTHOR_NAME"]) expect(e[k]).toBeUndefined();
});

test("git: GIT_* settings and the SSH agent, no secret-shaped GIT_*", () => {
  const e = gitEnv(inherited);
  expect(e).toMatchObject({ GIT_AUTHOR_NAME: "Wei", GIT_SSH_COMMAND: "ssh -i k", SSH_AUTH_SOCK: "/s" });
  for (const k of [...SECRETS, "GIT_TOKEN", "NMEM_API_KEY", "GH_TOKEN"]) expect(e[k]).toBeUndefined();
});

test("gh: git's plus gh's own token", () => {
  const e = ghEnv(inherited);
  expect(e).toMatchObject({ GH_TOKEN: "ghp", GITHUB_TOKEN: "ght", GH_HOST: "github.com", GIT_AUTHOR_NAME: "Wei" });
  for (const k of [...SECRETS, "NMEM_API_KEY"]) expect(e[k]).toBeUndefined();
});

test("Windows: the basics Ducter's helpers need stay, a key still doesn't (D684, #270)", () => {
  const win = {
    Path: "C:\\Windows\\System32;C:\\Users\\u\\.local\\bin", SystemRoot: "C:\\Windows", ComSpec: "C:\\Windows\\system32\\cmd.exe",
    USERPROFILE: "C:\\Users\\u", APPDATA: "C:\\Users\\u\\AppData\\Roaming", LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local",
    PATHEXT: ".COM;.EXE", GIT_AUTHOR_NAME: "Wei", ANTHROPIC_API_KEY: "sk-ant", RANDOM_SETTING: "1",
  };
  const e = toolEnv({ inherited: win, platform: "win32" });
  expect(e).toMatchObject({ Path: win.Path, SystemRoot: win.SystemRoot, ComSpec: win.ComSpec, USERPROFILE: win.USERPROFILE, APPDATA: win.APPDATA, LOCALAPPDATA: win.LOCALAPPDATA, PATHEXT: win.PATHEXT });
  for (const k of ["ANTHROPIC_API_KEY", "RANDOM_SETTING"]) expect(e[k]).toBeUndefined();
  const g = gitEnv(win, "win32");
  expect(g).toMatchObject({ Path: win.Path, SystemRoot: win.SystemRoot, GIT_AUTHOR_NAME: "Wei" });
  expect(g.ANTHROPIC_API_KEY).toBeUndefined();
  // POSIX is byte-for-byte the old rule: "Path" and "SystemRoot" are not names it knows.
  expect(toolEnv({ inherited: { PATH: "/bin", Path: "C:\\x", SYSTEMROOT: "C:\\W" }, platform: "linux" })).toEqual({ PATH: "/bin", SYSTEMROOT: "C:\\W" });
});

test("Windows git gets core.longpaths, continuing a count already set (D684, #270)", () => {
  const g = gitEnv({ Path: "C:\\Windows", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "user.name", GIT_CONFIG_VALUE_0: "Wei" }, "win32");
  expect(g.GIT_CONFIG_COUNT).toBe("2");
  expect(g.GIT_CONFIG_KEY_1).toBe("core.longpaths");
  expect(g.GIT_CONFIG_VALUE_1).toBe("true");
  expect(g.GIT_CONFIG_KEY_0).toBe("user.name");
  const fresh = gitEnv({ Path: "C:\\Windows" }, "win32");
  expect(fresh.GIT_CONFIG_COUNT).toBe("1");
  expect(fresh.GIT_CONFIG_KEY_0).toBe("core.longpaths");
  expect(gitEnv({ PATH: "/bin" }, "linux").GIT_CONFIG_COUNT).toBeUndefined();
});
