import { createHash, randomUUID } from "node:crypto";
import { execFileSync, type ExecFileException } from "node:child_process";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export async function readJson<T = unknown>(
  filePath: string | URL,
): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

export function sha256(value: string | NodeJS.ArrayBufferView) {
  return createHash("sha256").update(value).digest("hex");
}

export async function sha256File(filePath: string) {
  return sha256(await readFile(filePath));
}

export function applicationEnvironment(environment: NodeJS.ProcessEnv) {
  const childEnvironment = { ...environment };
  delete childEnvironment.DOCKET_PR_NUMBER;
  delete childEnvironment.DOCKET_VERIFY_ITEM;
  return childEnvironment;
}

export function verificationEnvironment(environment: NodeJS.ProcessEnv) {
  const childEnvironment = { ...environment };
  delete childEnvironment.DOCKET_PR_NUMBER;
  return childEnvironment;
}

export function gitHead(workspaceRoot: string) {
  return execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: workspaceRoot,
    encoding: "utf8",
  }).trim();
}

export async function writeJsonAtomic(filePath: string, value: unknown) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporaryPath, filePath);
}

export function repositoryRoot(importMetaUrl: string) {
  return path.resolve(path.dirname(fileURLToPath(importMetaUrl)), "../..");
}

export interface PackageManifest {
  name: string;
  type?: string;
  packageManager?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  exports?: Record<string, string | { import?: string; types?: string }>;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function commandFailure(error: unknown) {
  const failure = error as
    | (ExecFileException & { stdout?: string; stderr?: string })
    | undefined;
  return {
    code: failure?.code ?? 1,
    stdout: failure?.stdout ?? "",
    stderr: failure?.stderr ?? "",
  };
}
