import assert from "node:assert/strict";
import { readJson } from "../lib/workspace.ts";
import { beforeAll, describe, expect, it } from "vitest";
import {
  createCriterionRegistry,
  CriterionRegistryError,
  RELEASE_REQUIREMENT_IDS,
  type QueueContract,
  type RegisteredSuiteContract,
  type SourceCoverage,
} from "./criterion-registry.ts";
import { registeredSuiteContracts } from "./registry.ts";

let queueContract: QueueContract;
let sourceCoverage: SourceCoverage;
let suites: RegisteredSuiteContract[];

beforeAll(async () => {
  [queueContract, sourceCoverage, suites] = await Promise.all([
    readJson<QueueContract>("docs/implementation/queue-contract.json"),
    readJson<SourceCoverage>("docs/implementation/source-coverage.json"),
    registeredSuiteContracts(),
  ]);
});

function expectRegistryError(action: () => unknown, code: string) {
  expect(action).toThrowError(CriterionRegistryError);
  try {
    action();
  } catch (error) {
    expect(error).toMatchObject({ code });
  }
}

describe("canonical acceptance-criterion registry", () => {
  it("indexes all release requirements, leaf criteria, evidence seams, and explicit exclusions", () => {
    const registry = createCriterionRegistry(queueContract, {
      sourceCoverage,
      suites,
    });

    expect(RELEASE_REQUIREMENT_IDS).toHaveLength(8);
    expect(registry.criteria.size).toBe(460);
    expect(Object.keys(registry.excludedSources)).toHaveLength(98);
    for (const requirement of RELEASE_REQUIREMENT_IDS) {
      expect(
        registry.criterionIdsForRequirement(requirement).length,
      ).toBeGreaterThan(0);
    }
    for (const criterion of registry.criteria.values()) {
      expect(criterion.contract.path).toMatch(
        /^docs\/implementation\/items\/.+\.md$/u,
      );
      expect(criterion.contract.sha256).toMatch(/^[a-f0-9]{64}$/u);
      expect(criterion.test.command).toContain(
        `pnpm verify:item --id ${criterion.itemId}`,
      );
      expect(criterion.evidence.acceptance).toBe(
        `.ralph/evidence/${criterion.itemId}/acceptance.json`,
      );
      expect([
        "implemented_foundation",
        "pending_foundation",
        "pending_domain",
      ]).toContain(criterion.coverageStatus);
    }
  });

  it("rejects missing release requirements and missing criterion evidence", () => {
    const withoutOperations = structuredClone(queueContract);
    for (const graphItem of withoutOperations.execution_graph.items) {
      graphItem.requirements = graphItem.requirements.filter(
        (requirement) => requirement !== "R1-OPS-001",
      );
    }
    expectRegistryError(
      () => createCriterionRegistry(withoutOperations),
      "REQUIREMENT_UNTRACED",
    );

    const missingCriterion = structuredClone(queueContract);
    const check = missingCriterion.items["R1-FND-004-B"]?.checks.find(
      ({ id }) => id === "item",
    );
    assert(check?.acceptance_ids);
    check.acceptance_ids.pop();
    expectRegistryError(
      () => createCriterionRegistry(missingCriterion),
      "CRITERION_EVIDENCE_MISSING",
    );
  });

  it("rejects stale suite hashes and a selected suite that substitutes a subset", () => {
    const stale = structuredClone(suites);
    const [staleSuite] = stale;
    assert(staleSuite);
    staleSuite.contractSha256 = "stale";
    expectRegistryError(
      () => createCriterionRegistry(queueContract, { suites: stale }),
      "STALE_CONTRACT_DIGEST",
    );

    const subset = structuredClone(suites);
    const selected = subset.find(({ itemId }) => itemId === "R1-FND-004-B");
    assert(selected);
    selected.acceptanceIds.pop();
    expectRegistryError(
      () => createCriterionRegistry(queueContract, { suites: subset }),
      "CRITERION_EVIDENCE_MISSING",
    );
  });

  it("rejects a deferred source row unless its exclusion is explicit", () => {
    const invalidCoverage = structuredClone(sourceCoverage);
    const excluded = invalidCoverage.rows.find(
      ({ disposition }) => disposition === "deferred_or_superseded",
    );
    assert(excluded);
    excluded.reason = "";
    expectRegistryError(
      () =>
        createCriterionRegistry(queueContract, {
          sourceCoverage: invalidCoverage,
        }),
      "SOURCE_EXCLUSION_INVALID",
    );
  });
});
