import { describe, expect, it, vi } from "vitest";
import { REQUIRED_LOCAL_COMMANDS, runFullCi } from "./full.ts";

describe("serial full CI", () => {
  it("runs the frozen install and all ten required local gates in order", async () => {
    const observed: (typeof REQUIRED_LOCAL_COMMANDS)[number][] = [];
    await expect(
      runFullCi("workspace", {
        run: (_root, command) => {
          observed.push(command);
          return Promise.resolve(0);
        },
        stdout: vi.fn(),
      }),
    ).resolves.toBe(11);
    expect(observed).toEqual(REQUIRED_LOCAL_COMMANDS);
  });

  it("stops at the deliberately failing check and does not supersede it", async () => {
    const observed: (typeof REQUIRED_LOCAL_COMMANDS)[number][] = [];
    await expect(
      runFullCi("workspace", {
        run: (_root, command) => {
          observed.push(command);
          return Promise.resolve(command[0] === "test:unit" ? 1 : 0);
        },
        stdout: vi.fn(),
      }),
    ).rejects.toThrow("CI_FULL_FAILED: pnpm test:unit exited 1");
    expect(observed.at(-1)).toEqual(["test:unit"]);
    expect(observed).toHaveLength(4);
  });

  it("attributes child receipts to the selected leaf without leaking metadata to application commands", async () => {
    const observed: {
      command: (typeof REQUIRED_LOCAL_COMMANDS)[number];
      environment: NodeJS.ProcessEnv;
    }[] = [];
    await runFullCi("workspace", {
      environment: {
        DOCKET_PR_NUMBER: "170",
        DOCKET_VERIFY_ITEM: "R1-IDA-001-A",
        DOCKET_ENV: "test",
        PATH: "synthetic-path",
      },
      run: (_root, command, environment) => {
        observed.push({ command, environment });
        return Promise.resolve(0);
      },
      stdout: vi.fn(),
    });

    for (const { command, environment } of observed) {
      expect(environment.DOCKET_PR_NUMBER).toBeUndefined();
      if (
        [
          "build",
          "check",
          "test:unit",
          "test:integration",
          "test:e2e",
          "contracts",
        ].includes(command[0])
      ) {
        expect(environment.DOCKET_VERIFY_ITEM, command.join(" ")).toBe(
          "R1-IDA-001-A",
        );
      } else {
        expect(
          environment.DOCKET_VERIFY_ITEM,
          command.join(" "),
        ).toBeUndefined();
      }
    }
  });
});
