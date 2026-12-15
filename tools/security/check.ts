import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { applicationEnvironment, errorMessage } from "../lib/workspace.ts";
import {
  auditSummary,
  type AuditReport,
  SecurityPolicyError,
  validateStaticSecurity,
} from "./policy.ts";

async function dependencyAudit(workspaceRoot: string) {
  const pnpmCli = process.env.npm_execpath;
  const command = pnpmCli
    ? process.execPath
    : process.platform === "win32"
      ? "pnpm.cmd"
      : "pnpm";
  const arguments_ = ["audit", "--audit-level", "high", "--json"];
  const child = spawn(
    command,
    pnpmCli ? [pnpmCli, ...arguments_] : arguments_,
    {
      cwd: workspaceRoot,
      env: applicationEnvironment(process.env),
      shell: process.platform === "win32" && !pnpmCli,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk: Buffer) => {
    stdout += chunk.toString();
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve(code ?? 1));
  });
  let report;
  try {
    report = JSON.parse(stdout) as AuditReport;
  } catch {
    throw new SecurityPolicyError(
      "SECURITY_AUDIT_UNAVAILABLE",
      stderr.trim() || "pnpm audit returned no JSON report",
    );
  }
  const summary = auditSummary(report);
  if (summary.blocked > 0 || exitCode !== 0) {
    throw new SecurityPolicyError(
      "VULNERABLE_DEPENDENCY",
      `${summary.high} high and ${summary.critical} critical findings`,
    );
  }
  return summary;
}

export async function runSecurityCheck(
  workspaceRoot: string,
  {
    audit = dependencyAudit,
    stdout = (message: string) => console.log(message),
    stderr = (message: string) => console.error(message),
  } = {},
) {
  try {
    await validateStaticSecurity(workspaceRoot);
    const summary = await audit(workspaceRoot);
    stdout(
      `SECURITY_OK: credential and immutable-action scans passed; dependency audit found ${summary.high} high and ${summary.critical} critical vulnerabilities`,
    );
    return 0;
  } catch (error) {
    const code =
      error instanceof SecurityPolicyError
        ? error.code
        : error instanceof Error &&
            "code" in error &&
            typeof error.code === "string"
          ? error.code
          : "SECURITY_CHECK_FAILED";
    stderr(`${code}: ${errorMessage(error)}`);
    return 1;
  }
}

if (
  import.meta.url ===
  pathToFileURL(process.argv[1] ? path.resolve(process.argv[1]) : "").href
) {
  process.exitCode = await runSecurityCheck(process.cwd());
}
