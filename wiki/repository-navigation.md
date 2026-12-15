# Repository navigation

## One source tree for agents and Obsidian

The repository is the canonical Docket document tree. `C:\Coding Vault\Docket` is its existing Obsidian junction. Agent filesystem reads and Obsidian links reach the same files. The vault home and index link directly to this tree.

Read [README.md](../README.md), [AGENTS.md](../AGENTS.md), [[index]], and [BUILD.md](../BUILD.md). The [documentation map](../docs/README.md) answers which specification to read for a particular concern, and [agent orchestration](../docs/implementation/agent-orchestration.md) defines the implementation workflow.

## Organization

| Layer | Location | Editing rule |
| --- | --- | --- |
| Agent entry points | Root README, AGENTS, BUILD, CONTEXT | Keep navigation, source authority, and terminology explicit. |
| Product and build specifications | `docs/` | Preserve accepted requirements and ADR status; change decisions explicitly. |
| Integrated domain knowledge | `wiki/` | Read this index first, update affected pages, and append to [[log]]. |
| Curated evidence | `raw/` | Existing sources remain immutable. |
| Agent configuration | `.codex/config.toml` | Sol at high reasoning, coding subagents disabled. |
| Superseded implementation evidence | `docs/archive/previous-build/` | Historical only; excluded from routine build discovery. |

## Implementation

The September 9, 2026 reset removed the earlier implementation. The current workspace contains the TypeScript applications in `apps/` and packages in `packages/`. See the [module map](../docs/architecture/repository-map.md) for their roles.

Node.js 24 runs the TypeScript commands in `tools/` directly. The root TypeScript configuration includes these commands, their tests, and the root tool settings. Run `pnpm check` to do a type check of the complete workspace.

The repository security check blocks high and critical findings in the dependency audit. Run the full dependency audit to see findings of all severities.

See [[build-readiness]] for implementation status. Use the [work graph](../docs/implementation/work-graph.yaml) to select the next release item.
