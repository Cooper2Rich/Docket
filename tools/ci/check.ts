import path from "node:path";
import { pathToFileURL } from "node:url";
import { errorMessage } from "../lib/workspace.ts";
import { CiPolicyError, validateRequiredWorkflowFile } from "./policy.ts";

export async function runCiCheck(
  workspaceRoot: string,
  {
    stdout = (message: string) => console.log(message),
    stderr = (message: string) => console.error(message),
  } = {},
) {
  try {
    const result = await validateRequiredWorkflowFile(workspaceRoot);
    stdout(
      `CI_POLICY_OK: ${result.checkNames.length} exact required contexts; ${result.actionPins.length} immutable action uses`,
    );
    return 0;
  } catch (error) {
    const code =
      error instanceof CiPolicyError ? error.code : "CI_CHECK_FAILED";
    stderr(`${code}: ${errorMessage(error)}`);
    return 1;
  }
}

if (
  import.meta.url ===
  pathToFileURL(process.argv[1] ? path.resolve(process.argv[1]) : "").href
) {
  process.exitCode = await runCiCheck(process.cwd());
}
