// D699: the CLI's output boundary on Windows. Everything Ducter prints is UTF-8; cmd.exe's
// console at code page 437 renders "…" (and 「」) as mojibake, and a redirected file must still be
// UTF-8, with no BOM. So: an attached console is asked for UTF-8 (SetConsoleOutputCP(65001)),
// redirected stdout/stderr are written as raw UTF-8 bytes, and if the console refuses the code
// page the progress ellipsis falls back to ASCII "..." rather than a replacement character.
import { writeSync } from "node:fs";
import { format } from "node:util";
import { dlopen } from "bun:ffi";

export type WinOutputMode = "native" | "utf8" | "console" | "ascii";

export interface WinOutputDeps {
  platform?: NodeJS.Platform;
  /** stdout attached to a console (process.stdout.isTTY). */
  stdoutTTY?: boolean;
  /** SetConsoleOutputCP(65001): true when the console took it. */
  setConsoleCP?: () => boolean;
  console?: Pick<Console, "log" | "info" | "warn" | "error" | "debug">;
  stdout?: { write(chunk: unknown): boolean };
  stderr?: { write(chunk: unknown): boolean };
  /** Raw bytes to a file descriptor; tests collect them instead. */
  write?: (fd: number, bytes: Uint8Array) => void;
}

const UTF8 = (s: string) => new TextEncoder().encode(s);
const BOM = [0xef, 0xbb, 0xbf];

/** kernel32's SetConsoleOutputCP; false anywhere it isn't available or didn't take. */
function realSetConsoleCP(): boolean {
  try {
    const lib = dlopen("kernel32.dll", { SetConsoleOutputCP: { args: ["u32"], returns: "int" } });
    return lib.symbols.SetConsoleOutputCP(65001) !== 0;
  } catch {
    return false;
  }
}

/**
 * Installs the Windows boundary; a no-op elsewhere (returns "native"). Only strings/textual
 * streams are touched, so a Uint8Array written by a protocol client passes through unchanged.
 * Windows' console code page is not touched when stdout is redirected: the file gets UTF-8 bytes.
 */
export function installWinOutput(d: WinOutputDeps = {}): WinOutputMode {
  const platform = d.platform ?? process.platform;
  if (platform !== "win32") return "native";
  const tty = d.stdoutTTY ?? Boolean(process.stdout.isTTY);
  const setCP = d.setConsoleCP ?? realSetConsoleCP;
  const accepted = (() => {
    if (!tty) return false;
    try {
      return setCP();
    } catch {
      return false;
    }
  })();
  const mode: WinOutputMode = !tty ? "utf8" : accepted ? "console" : "ascii";
  const write = d.write ?? ((fd: number, bytes: Uint8Array) => {
    try {
      writeSync(fd, bytes);
    } catch {}
  });
  const safe = (s: string) => (mode === "ascii" ? s.replace(/…/g, "...") : s);
  const emit = (fd: number, text: string) => {
    const bytes = UTF8(safe(text));
    // Never prepend a BOM: a redirected file is plain UTF-8.
    if (bytes.length >= 3 && bytes[0] === BOM[0] && bytes[1] === BOM[1] && bytes[2] === BOM[2]) write(fd, bytes.subarray(3));
    else write(fd, bytes);
  };

  const c = d.console ?? console;
  const out = (fd: number) => (...args: unknown[]) => emit(fd, format(...args) + "\n");
  c.log = out(1);
  c.info = out(1);
  c.debug = out(1);
  c.warn = out(2);
  c.error = out(2);

  const patch = (stream: { write(chunk: unknown): boolean } | undefined, fd: number) => {
    if (!stream) return;
    const original = stream.write.bind(stream);
    stream.write = (chunk: unknown, encoding?: unknown, done?: unknown): boolean => {
      if (typeof chunk === "string") {
        emit(fd, chunk);
        if (typeof encoding === "function") encoding();
        else if (typeof done === "function") done();
        return true;
      }
      if (chunk instanceof Uint8Array) return (original as (...a: unknown[]) => boolean)(chunk, encoding, done);
      emit(fd, String(chunk));
      if (typeof encoding === "function") encoding();
      else if (typeof done === "function") done();
      return true;
    };
  };
  patch(d.stdout ?? (process.stdout as unknown as { write(chunk: unknown): boolean }), 1);
  patch(d.stderr ?? (process.stderr as unknown as { write(chunk: unknown): boolean }), 2);
  return mode;
}
