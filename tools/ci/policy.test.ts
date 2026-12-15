import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readJson, type PackageManifest } from "../lib/workspace.ts";
import {
  createRequiredWorkflow,
  loadRequiredWorkflow,
  REQUIRED_CHECKS,
  validateRequiredWorkflow,
  validateRequiredWorkflowFile,
} from "./policy.ts";

const workspaceRoot = process.cwd();

describe("required-check workflow policy", () => {
  it("keeps isolated test jobs build-complete from a frozen workspace", async () => {
    const [packageManifest, nxConfiguration, playwrightConfiguration] =
      await Promise.all([
        readJson<PackageManifest>(path.join(workspaceRoot, "package.json")),
        readJson<{ targetDefaults: { typecheck: { dependsOn: string[] } } }>(
          path.join(workspaceRoot, "nx.json"),
        ),
        readFile(path.join(workspaceRoot, "playwright.config.ts"), "utf8"),
      ]);

    expect(nxConfiguration.targetDefaults.typecheck.dependsOn).toEqual([
      "^build",
      "^typecheck",
    ]);
    expect(packageManifest.scripts?.["test:unit"]).toBe(
      "node tools/run-check.ts unit pnpm run test:unit:workspace",
    );
    expect(packageManifest.scripts?.["test:unit:workspace"]).toBe(
      "pnpm exec nx run-many -t build --all && pnpm exec vitest run --reporter=verbose",
    );
    expect(packageManifest.scripts?.["test:integration"]).toBe(
      "node tools/run-check.ts integration pnpm run test:integration:workspace",
    );
    expect(packageManifest.scripts?.["test:integration:workspace"]).toBe(
      "pnpm exec nx run-many -t build --all && pnpm exec vitest run --config vitest.integration.config.mts --reporter=verbose",
    );
    expect(playwrightConfiguration).toContain(
      '"pnpm exec nx run @docket/api:build && node apps/api/dist/e2e-server.js"',
    );
  });

  it("publishes every exact context with frozen local-command parity", async () => {
    const result = await validateRequiredWorkflowFile(workspaceRoot);

    expect(result.checkNames).toEqual(REQUIRED_CHECKS.map(({ name }) => name));
    expect(result.commands).toEqual(
      REQUIRED_CHECKS.map(({ command }) => command),
    );
  });

  it("rejects each omitted required context with REQUIRED_CHECK_MISSING", async () => {
    const fixture = await readJson<{
      missing_checks: string[];
      parity_checks: string[];
    }>(
      path.join(workspaceRoot, "tools/fixtures/ci-policy/negative-cases.json"),
    );
    expect(fixture.missing_checks).toEqual(REQUIRED_CHECKS.map(({ id }) => id));

    for (const jobId of fixture.missing_checks) {
      const workflow = createRequiredWorkflow();
      workflow.jobs = Object.fromEntries(
        Object.entries(workflow.jobs).filter(([id]) => id !== jobId),
      );
      expect(() => validateRequiredWorkflow(workflow), jobId).toThrowError(
        expect.objectContaining({ code: "REQUIRED_CHECK_MISSING" }),
      );
    }
  });

  it("rejects each substituted local command with CI_LOCAL_PARITY_FAILED", async () => {
    const fixture = await readJson<{
      missing_checks: string[];
      parity_checks: string[];
    }>(
      path.join(workspaceRoot, "tools/fixtures/ci-policy/negative-cases.json"),
    );
    expect(fixture.parity_checks).toEqual(REQUIRED_CHECKS.map(({ id }) => id));

    for (const jobId of fixture.parity_checks) {
      const workflow = createRequiredWorkflow();
      const check = REQUIRED_CHECKS.find(({ id }) => id === jobId);
      assert(check);
      const commandStep = workflow.jobs[jobId]?.steps.find(
        ({ run }) => run === check.command,
      );
      assert(commandStep);
      commandStep.run = `${check.command} --permissive`;
      expect(() => validateRequiredWorkflow(workflow), jobId).toThrowError(
        expect.objectContaining({ code: "CI_LOCAL_PARITY_FAILED" }),
      );
    }
  });

  it("rejects mutable actions, broader permissions, unsafe caches, and weakened artifacts", () => {
    const mutableAction = createRequiredWorkflow();
    const checkout = mutableAction.jobs.build?.steps[0];
    assert(checkout);
    checkout.uses = "actions/checkout@v4";
    expect(() => validateRequiredWorkflow(mutableAction)).toThrowError(
      expect.objectContaining({ code: "CI_ACTION_NOT_PINNED" }),
    );

    const broadPermissions = createRequiredWorkflow();
    broadPermissions.permissions.contents = "write";
    expect(() => validateRequiredWorkflow(broadPermissions)).toThrowError(
      expect.objectContaining({ code: "CI_PERMISSIONS_INVALID" }),
    );

    const unsafeCache = createRequiredWorkflow();
    const setup = unsafeCache.jobs.unit?.steps.find(({ uses }) =>
      uses?.startsWith("actions/setup-node@"),
    );
    assert(setup?.with);
    setup.with.cache = "npm";
    expect(() => validateRequiredWorkflow(unsafeCache)).toThrowError(
      expect.objectContaining({ code: "CI_CACHE_POLICY_INVALID" }),
    );

    const weakArtifact = createRequiredWorkflow();
    const upload = weakArtifact.jobs.artifacts?.steps.find(({ uses }) =>
      uses?.startsWith("actions/upload-artifact@"),
    );
    assert(upload?.with);
    upload.with["retention-days"] = 90;
    upload.with["include-hidden-files"] = true;
    expect(() => validateRequiredWorkflow(weakArtifact)).toThrowError(
      expect.objectContaining({ code: "CI_ARTIFACT_POLICY_INVALID" }),
    );
  });

  it("matches the generated workflow byte-for-byte", async () => {
    const { workflow } = await loadRequiredWorkflow(workspaceRoot);
    expect(workflow).toEqual(createRequiredWorkflow());
  });
});
