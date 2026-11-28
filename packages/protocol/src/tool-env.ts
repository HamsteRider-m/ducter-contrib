// The environment of a helper Ducter runs itself (D102): nmem, git in the user's repo, the
// doctor's probes. Built from an allowlist, never inherited whole: Ducter's own process may hold
// keys, and a helper gets only the basics every program needs plus its own settings. Harness
// sessions have their own, richer list (packages/runner/src/child-env.ts).
import { isSecretName } from "./keys.ts";
import { WINDOWS_BASICS, nameIn, type OsPlatform } from "./os-env.ts";

/** What every program needs: paths, user, locale, terminal, temp folder, proxies, CA bundles. */
const BASICS = new Set([
  "PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "LANGUAGE", "TERM", "TMPDIR", "TMP", "TEMP", "TZ",
  "SYSTEMROOT", "APPDATA", "LOCALAPPDATA", "USERPROFILE", "__CF_USER_TEXT_ENCODING",
  "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "no_proxy", "all_proxy",
  "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE", "SSL_CERT_DIR", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE",
]);
const BASIC_PREFIX = /^(?:LC_|XDG_)/;

export interface ToolEnvOptions {
  /** The helper's own settings (NMEM_* for nmem, GIT_* for git). */
  own?: RegExp;
  /** Its own settings may include its own credential (nmem's NMEM_API_KEY). Default false. */
  ownSecrets?: boolean;
  /** More basics by name (SSH_AUTH_SOCK for git). */
  extra?: readonly string[];
  /** The environment Ducter runs with (default process.env). */
  inherited?: Record<string, string | undefined>;
  /** The platform whose names are matched (default process.platform; tests pass "win32"). */
  platform?: OsPlatform;
}

export function toolEnv(o: ToolEnvOptions = {}): Record<string, string> {
  const out: Record<string, string> = {};
  const extra = new Set(o.extra ?? []);
  const platform = o.platform ?? process.platform;
  const windowsBasic = (k: string) => platform === "win32" && nameIn(WINDOWS_BASICS, k, platform);
  for (const [k, v] of Object.entries(o.inherited ?? process.env)) {
    if (typeof v !== "string") continue;
    // git's GIT_CONFIG_KEY_n is a config *name*, not a credential: the secret-shaped rule must not
    // drop a config the person or D684's long-paths line set.
    const gitConfig = /^GIT_CONFIG_(?:COUNT|KEY_\d+|VALUE_\d+)$/.test(k);
    if (o.own?.test(k) && (o.ownSecrets || gitConfig || !isSecretName(k))) out[k] = v;
    else if ((BASICS.has(k) || windowsBasic(k) || extra.has(k) || BASIC_PREFIX.test(k)) && !isSecretName(k)) out[k] = v;
  }
  return out;
}

/**
 * D684 (#270): git in a Windows worktree refuses paths over 260 characters unless
 * `core.longpaths=true`. Pass it through GIT_CONFIG_COUNT/KEY_n/VALUE_n, continuing a count the
 * person already set (the environment route works for every git Ducter starts and every child it
 * hands the environment to).
 */
export function withGitLongPaths<T extends Record<string, string | undefined>>(env: T, platform: OsPlatform = process.platform): T {
  if (platform !== "win32") return env;
  const e = env as Record<string, string | undefined>;
  const raw = e.GIT_CONFIG_COUNT;
  const count = raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : 0;
  e.GIT_CONFIG_COUNT = String(count + 1);
  e[`GIT_CONFIG_KEY_${count}`] = "core.longpaths";
  e[`GIT_CONFIG_VALUE_${count}`] = "true";
  return env;
}

/** nmem: the basics and its own NMEM_* settings, its API key among them; nothing of Ducter's. */
export const nmemEnv = (inherited?: Record<string, string | undefined>, platform?: OsPlatform) => toolEnv({ own: /^NMEM_/, ownSecrets: true, inherited, ...(platform ? { platform } : {}) });

const GIT_EXTRA = ["SSH_AUTH_SOCK", "GNUPGHOME", "GPG_TTY", "EDITOR", "VISUAL"];

/** git: the basics, git's own GIT_* settings and the SSH agent, so a merge signs and pushes as the user's own git does. */
export const gitEnv = (inherited?: Record<string, string | undefined>, platform?: OsPlatform) => withGitLongPaths(toolEnv({ own: /^GIT_/, extra: GIT_EXTRA, inherited, ...(platform ? { platform } : {}) }), platform ?? process.platform);

/** gh: git's, plus gh's own settings and its own token (GH_TOKEN / GITHUB_TOKEN) when the user set one. */
export const ghEnv = (inherited?: Record<string, string | undefined>, platform?: OsPlatform) => ({
  ...gitEnv(inherited, platform),
  ...toolEnv({ own: /^(?:GH_|GITHUB_TOKEN$)/, ownSecrets: true, inherited, ...(platform ? { platform } : {}) }),
});
