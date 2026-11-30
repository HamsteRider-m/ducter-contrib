// D690 (#280): the one line to run on a computer whose Ducter can't be updated from here, and which
// computers the one 更新 can update itself (Batch C: a row speaks only when it differs from the
// hero). The Mac's twin is devupdate.go's updateLine / updateFromHere / installerLines.
import type { DeviceView } from "@ducter/protocol";
import { behind } from "./format.ts";

export const UPDATE_LINE_SH = "curl -fsSL https://ducter.ai/install.sh | sh";
export const UPDATE_LINE_PS1 = `powershell -NoProfile -Command "irm https://ducter.ai/install.ps1 | iex"`;
export const UPDATE_LINE_GIT = "git pull";
export const isWin = (dv: DeviceView) => /^win/i.test(dv.platform ?? "");

export function updateLine(dv: DeviceView): string {
  const u = dv.update;
  if (!u) return "";
  if (u.how === "manual" || (u.how === "source" && isWin(dv))) return isWin(dv) ? UPDATE_LINE_PS1 : UPDATE_LINE_SH;
  if (u.how === "source") return UPDATE_LINE_GIT;
  if (u.how === "app") return UPDATE_LINE_SH;
  return "";
}

/** The hero's one 更新 updates this computer: how self awake, or an app that asks its app from here. */
export function updatableFromHere(dv: DeviceView): boolean {
  if (!behind(dv.update)) return false;
  const u = dv.update!;
  if (dv.state !== "awake") return false;
  return u.how === "self" || (u.how === "app" && !!u.fromHere);
}

/** The computers that can't be updated from here, one entry per distinct line to run (Batch C: one block). */
export function installerLines(devices: DeviceView[]): { line: string; names: string[] }[] {
  const out: { line: string; names: string[] }[] = [];
  for (const dv of devices) {
    if (!behind(dv.update) || updatableFromHere(dv)) continue;
    const line = updateLine(dv);
    if (!line) continue;
    const g = out.find((x) => x.line === line);
    if (g) g.names.push(dv.name);
    else out.push({ line, names: [dv.name] });
  }
  return out;
}
