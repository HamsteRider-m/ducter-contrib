// The first hour (research/264): `ducter up` on a bare computer starts when the only thing missing
// is an AI agent (the window installs one or takes a key, D440), and still stops for anything else.
import { expect, test } from "bun:test";
import type { DoctorReport } from "../src/doctor.ts";
import { translator } from "../src/i18n.ts";
import { onlyNoAgent } from "../src/main.ts";

const k = (id: string, status: "ok" | "missing", required: boolean) => ({ id, label: id, status, required, detail: "" });
const report = (checks: ReturnType<typeof k>[], harnessReady = false) => ({ checks, ok: checks.every((c) => !c.required || c.status === "ok"), harnessReady }) as unknown as DoctorReport;

test("only an AI agent missing: start anyway", () => {
  expect(onlyNoAgent(report([k("bun", "ok", true), k("git", "ok", true), k("claude", "missing", true), k("codex", "missing", false)]))).toBe(true);
});

test("anything else missing, or an agent ready: no", () => {
  expect(onlyNoAgent(report([k("git", "missing", true), k("claude", "missing", true)]))).toBe(false);
  expect(onlyNoAgent(report([k("port", "missing", true)]))).toBe(false);
  expect(onlyNoAgent(report([k("claude", "ok", true)], true))).toBe(false);
});

test("its words, zh and en", () => {
  for (const lang of ["zh", "en"] as const) expect(translator(lang)("up.noAgent")).not.toBe("up.noAgent");
});
