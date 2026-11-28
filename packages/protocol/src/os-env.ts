// D684: one small platform module for the places Ducter used to assume a POSIX machine.
// Every function is pure and takes the platform (default process.platform), so a Windows shape can
// be tested on macOS and Linux CI. `platform` is a NodeJS.Platform, but "win32" is the only value
// that changes the answer; everything else is POSIX.
// This file is also in the web client's bundle (a file link, a port number), so it uses no Node
// built-ins and no `process` type: the platform is a string, and the path rules are its own.
export type OsPlatform = string;

/** The platform this code runs on, without needing Node's type declarations. */
export function currentPlatform(): OsPlatform {
  return (globalThis as { process?: { platform?: string } }).process?.platform ?? "linux";
}

/** ";" on Windows, ":" everywhere else. */
export function delimiterOf(platform: OsPlatform = currentPlatform()): ";" | ":" {
  return platform === "win32" ? ";" : ":";
}

const sepOf = (platform: OsPlatform) => (platform === "win32" ? "\\" : "/");

/**
 * The key as it is in `env` for a name. Windows environment names are case-insensitive, so "PATH"
 * may be `Path`, `path` or `PATH`; POSIX is exact. Absent: the name as asked.
 */
export function envKey(env: Record<string, string | undefined>, name: string, platform: OsPlatform = currentPlatform()): string {
  if (platform !== "win32") return name;
  const lower = name.toLowerCase();
  for (const k of Object.keys(env)) if (k.toLowerCase() === lower) return k;
  return name;
}

/** The value of a name, matched the platform's way. */
export function envGet(env: Record<string, string | undefined>, name: string, platform: OsPlatform = currentPlatform()): string | undefined {
  return env[envKey(env, name, platform)];
}

/**
 * Sets a name, leaving exactly one key: on Windows every case-variant is deleted first, and an
 * existing key keeps its own spelling (`Path` stays `Path`). Returns the key written.
 */
export function envSet(env: Record<string, string | undefined>, name: string, value: string, platform: OsPlatform = currentPlatform()): string {
  const key = envKey(env, name, platform);
  if (platform === "win32") {
    const lower = name.toLowerCase();
    for (const k of Object.keys(env)) if (k.toLowerCase() === lower) delete env[k];
  }
  env[key] = value;
  return key;
}

/** PATH's directories, split the platform's way; empty entries dropped. */
export function pathDirs(env: Record<string, string | undefined>, platform: OsPlatform = currentPlatform()): string[] {
  return (envGet(env, "PATH", platform) ?? "").split(delimiterOf(platform)).filter(Boolean);
}

/**
 * Directories joined the platform's way, deduped (case-insensitively on Windows) and in order:
 * the first place a directory appears wins.
 */
export function joinPathDirs(dirs: readonly string[], platform: OsPlatform = currentPlatform()): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of dirs) {
    if (!d) continue;
    const k = platform === "win32" ? d.toLowerCase().replace(/[\\/]+$/, "") : d;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(d);
  }
  return out.join(delimiterOf(platform));
}

/** PATH with these directories after the ones it has (deduped the platform's way). */
export function withPathDirs(env: Record<string, string | undefined>, dirs: readonly string[], platform: OsPlatform = currentPlatform()): string {
  return joinPathDirs([...pathDirs(env, platform), ...dirs], platform);
}

/** An absolute path on this platform (a Windows drive, a UNC share, a POSIX `/…`). */
export function isAbs(p: string, platform: OsPlatform = currentPlatform()): boolean {
  if (platform === "win32") return /^([A-Za-z]:[\\/]|\\\\|[\\/])/.test(p);
  return p.startsWith("/");
}

/** The root of a path ("C:\", "\\server\share\", "\", "/"; "" for a relative one). */
function splitRoot(p: string, platform: OsPlatform): { root: string; rest: string } {
  if (platform !== "win32") return p.startsWith("/") ? { root: "/", rest: p.replace(/^\/+/, "") } : { root: "", rest: p };
  let m = /^([A-Za-z]:)[\\/]?/.exec(p);
  if (m) return { root: `${m[1]}\\`, rest: p.slice(m[0].length) };
  m = /^[\\/]{2}([^\\/]+)[\\/]([^\\/]+)[\\/]?/.exec(p);
  if (m) return { root: `\\\\${m[1]}\\${m[2]}\\`, rest: p.slice(m[0].length) };
  if (/^[\\/]/.test(p)) return { root: "\\", rest: p.replace(/^[\\/]+/, "") };
  return { root: "", rest: p };
}

/** The path with "." and ".." resolved, the platform's separators and root, no trailing separator. */
export function normalizePath(p: string, platform: OsPlatform = currentPlatform()): string {
  const { root, rest } = splitRoot(p, platform);
  const sep = sepOf(platform);
  const out: string[] = [];
  for (const s of rest.split(/[\\/]+/)) {
    if (!s || s === ".") continue;
    if (s === "..") {
      if (out.length && out[out.length - 1] !== "..") out.pop();
      else if (!root) out.push("..");
    } else out.push(s);
  }
  const joined = out.join(sep);
  if (root) return joined ? root.replace(/[\\/]+$/, sep) + joined : root;
  return joined || ".";
}

/** The root of a path, for the "never the filesystem root" rules: "/", "C:\", "\\server\share\". */
export function pathRoot(p: string, platform: OsPlatform = currentPlatform()): string {
  return splitRoot(p, platform).root;
}

/** `child` is `parent` or inside it, by the platform's own paths (case-insensitive on Windows). */
export function isInside(child: string, parent: string, platform: OsPlatform = currentPlatform()): boolean {
  let a = normalizePath(child, platform);
  let b = normalizePath(parent, platform);
  if (platform === "win32") {
    a = a.toLowerCase();
    b = b.toLowerCase();
  }
  if (a === b) return true;
  const sep = sepOf(platform);
  return a.startsWith(b.endsWith(sep) ? b : b + sep);
}

/** A path made absolute against `base` (lexical, no filesystem): used by the check rules. */
export function resolvePath(p: string, base: string, platform: OsPlatform = currentPlatform()): string {
  if (isAbs(p, platform)) return normalizePath(p, platform);
  return normalizePath(`${base}${base.endsWith(sepOf(platform)) ? "" : sepOf(platform)}${p}`, platform);
}

/** `~`, `~/x`, and on Windows `~\x`, as a real path; anything else unchanged. */
export function expandTilde(p: string, home: string, platform: OsPlatform = currentPlatform()): string {
  if (p === "~") return home;
  if (p.startsWith("~/") || (platform === "win32" && p.startsWith("~\\"))) return home.replace(/[\\/]+$/, "") + sepOf(platform) + p.slice(2);
  return p;
}

/**
 * What a program on Windows needs that a POSIX one does not: its Path, the system folders, the
 * profile folders, the command processor and its shims, the user and machine, the temp folder.
 * Matched case-insensitively through `nameIn`; never a secret (keys are granted separately).
 */
export const WINDOWS_BASICS: ReadonlySet<string> = new Set([
  "Path", "PATHEXT", "SystemRoot", "SystemDrive", "windir", "ComSpec",
  "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "ProgramData",
  "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "CommonProgramFiles", "CommonProgramFiles(x86)", "CommonProgramW6432",
  "PUBLIC", "ALLUSERSPROFILE", "USERNAME", "USERDOMAIN", "COMPUTERNAME", "OS",
  "PROCESSOR_ARCHITECTURE", "PROCESSOR_IDENTIFIER", "NUMBER_OF_PROCESSORS", "TEMP", "TMP", "PSModulePath",
]);

/** Whether a set holds a name: exact on POSIX, case-insensitive on Windows. */
export function nameIn(set: ReadonlySet<string>, name: string, platform: OsPlatform = currentPlatform()): boolean {
  if (set.has(name)) return true;
  if (platform !== "win32") return false;
  const lower = name.toLowerCase();
  for (const s of set) if (s.toLowerCase() === lower) return true;
  return false;
}
