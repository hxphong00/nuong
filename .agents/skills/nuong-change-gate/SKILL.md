---
name: nuong-change-gate
description: Enforce pre-implementation search, 5-branch reuse/common-extraction filtering (including isolating legacy callers when out of scope), module/feature boundaries, and TDD verification for any coding, refactoring, or feature-growth request in the Bếp Than (nuong / bep-than) repository.
---

# Bếp Than Change Gate

Verify the repository marker (`package.json` with `"name": "bep-than"`) before applying these rules.

## Authoritative References (Single Source of Truth)

Read the relevant sections instead of duplicating project rules:
- [AGENTS.md](../../../AGENTS.md) — mandatory rules, 5-branch filter, and compatibility constraints.
- [docs/engineering/project-structure.md](../../../docs/engineering/project-structure.md) — folder ownership, C4/module dependency graph, and AST boundaries.
- [docs/engineering/reuse-catalog.md](../../../docs/engineering/reuse-catalog.md) — existing `common`/`shared` APIs, feature owners, and intentionally unmerged code.
- [docs/engineering/change-process.md](../../../docs/engineering/change-process.md) — decision flowchart, preflight template, and feature-growth decomposition strategy.

## Execution Workflow

1. **Locate Before Writing**: Identify the owning module/feature and search existing implementations using domain + technical keywords (`grep`/`rg`, `npm run find:reuse -- <term>`, and `npm run find:reuse -- --similar` for structural Type-2 clones). Inspect callers and tests before concluding anything.
2. **Record Preflight**: State the checked files/symbols and pick one explicit branch:
   - `reuse` (call existing public API),
   - `extend` (add compatible branch to existing owner),
   - `extract-new` (create single-responsibility `common`/`shared` helper for >= 2 concrete consumers),
   - `extract-keep-legacy` (extract clean `common`/`shared` for the new scope while leaving out-of-scope legacy callers untouched and documenting deferred migration),
   - `extract-migrate` (extract and migrate verified in-scope callers),
   - `domain-local` (keep single-use or feature-specific logic inside the owning feature; split internal model/render/use-case files as complexity grows).
3. **Never Abuse Common/Shared**: Keep domain rules, feature state, and differing validation/security limits inside their feature owners. Only put pure technical primitives or proven cross-feature UI primitives into `common`/`shared`, never named `utils.ts`/`helpers.ts`/`common.ts`/`shared.ts`.
4. **Verify With TDD & Gates**: Write or update failing tests first where behavior or shared contracts change, then run `npm run check:architecture`, `npm run typecheck`, `npm run build`, and relevant tests (`npm run test:tooling`, `npm test`, and `npm run test:e2e` for UI/HTTP flows). Update `project-structure.md` or `reuse-catalog.md` when structure, shared APIs, or deferred legacy items change.
