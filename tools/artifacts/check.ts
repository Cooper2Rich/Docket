import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { applicationEnvironment, errorMessage } from "../lib/workspace.ts";
import { ArtifactPolicyError, createArtifactBundle } from "./policy.ts";

async function runBuild(workspaceRoot: string) {
  const pnpmCli = process.env.npm_execpath;
  const command = pnpmCli
    ? process.execPath
    : process.platform === "win32"
      ? "pnpm.cmd"
      : "pnpm";
  const arguments_ = ["build"];
  const child = spawn(
    command,
    pnpmCli ? [pnpmCli, ...arguments_] : arguments_,
    {
      cwd: workspaceRoot,
      env: applicationEnvironment(process.env),
      shell: process.platform === "win32" && !pnpmCli,
      windowsHide: true,
      stdio: "inherit",
    },
  );
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve(code ?? 1));
  });
  if (exitCode !== 0)
    throw new ArtifactPolicyError("ARTIFACT_BUILD_FAILED", `${exitCode}`);
}

export async function runArtifactCheck(
  workspaceRoot: string,
  {
    build = runBuild,
    stdout = (message: string) => console.log(message),
    stderr = (message: string) => console.error(message),
  } = {},
) {
  try {
    await build(workspaceRoot);
    const manifest = await createArtifactBundle(workspaceRoot);
    stdout(
      `ARTIFACTS_OK: ${manifest.files.length} deployable files hashed in build-artifacts/sha256-manifest.json`,
    );
    return 0;
  } catch (error) {
    const code =
      error instanceof ArtifactPolicyError
        ? error.code
        : error instanceof Error &&
            "code" in error &&
            typeof error.code === "string"
          ? error.code
          : "ARTIFACT_CHECK_FAILED";
    stderr(`${code}: ${errorMessage(error)}`);
    return 1;
  }
}

if (
  import.meta.url ===
  pathToFileURL(process.argv[1] ? path.resolve(process.argv[1]) : "").href
) {
  process.exitCode = await runArtifactCheck(process.cwd());
}
