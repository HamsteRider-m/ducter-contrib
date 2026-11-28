// D684 (#270): one code, the line each kind of computer pastes.
import { expect, test } from "bun:test";
import { lendCheck, lendLine } from "../src/lend.ts";

test("a Mac or Linux server gets the sh line; a Windows PC gets PowerShell", () => {
  expect(lendLine("https://h.example.com", "K7QM-4XPA")).toBe("curl -fsSL https://ducter.ai/install.sh | sh -s -- worker https://h.example.com --code K7QM-4XPA");
  expect(lendLine("https://h.example.com", "K7QM-4XPA", "windows")).toBe("& ([scriptblock]::Create((irm https://ducter.ai/install.ps1))) worker https://h.example.com --code K7QM-4XPA");
  expect(lendCheck("https://h.example.com")).toBe("curl -sS -m 10 https://h.example.com/health");
  // Windows PowerShell 5.1's curl is Invoke-WebRequest; curl.exe is the real one.
  expect(lendCheck("https://h.example.com", "windows")).toBe("curl.exe -sS -m 10 https://h.example.com/health");
});
