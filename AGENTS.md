# AGENTS Instructions for `atlas`

When working in this repository:

1. Read `docs/plan-execution-workflow.md` when creating, executing, moving, or closing plans.
2. Use `atlas/items/spec-workstream-atlas/atlas-model/plan/outline-v0.md` as the authoring lens for
   substantial plans.
3. Keep Atlas-owned product and implementation work under `plans/` and durable system form under
   `atlas/items/spec-workstream-atlas/`.
4. Use canonical source URIs such as `bookops://...` and `ontahi://...` for cross-repository
   relationships; use ordinary repository-relative paths for Atlas-owned references.
5. Update the relevant plan checkpoint and smallest durable Atlas item before opening or updating a
   PR that changes system shape.
6. Run `pnpm verify` for application changes. It checks text formatting across tracked and new
   unignored files before tests, typecheck, and build. For Markdown-only ownership or reference changes, run
   the focused source/snapshot tests plus `git diff --check` at minimum.
7. Read `docs/atlas-evidence-binding-guidelines.md` before preparing commits or PRs. Put supported
   Atlas directives in the PR body when the work implements or shapes a registered target; commit
   trailers alone do not create evidence.
8. When work is handed off with an Atlas Session instruction, preserve its exact
   `Atlas-Session: <uuid>` line once in every PR body for that work, including later PR edits.
   Never invent or infer a Session ID; omit the directive when no exact ID was provided.

Do not copy external project plans or item trees into Atlas. Federation should preserve the source
repository as authority.

## Code organization

- Keep modules small and cohesive. Aim for fewer than 1,000 lines per source file and fewer than
  1,500 lines per test file. When a file approaches its threshold or mixes responsibilities,
  extract a cohesive unit with a clear interface. Split large test suites by behavior and keep
  their fixtures close to the tests.
- When a directory reaches roughly 10 direct source and test files, review its structure before
  adding more. Group related files by domain concept or feature, keeping tests next to their
  implementation where practical. Keep framework-required layouts and cohesive groups where they
  make navigation easier. Both thresholds are review signals.
- Follow existing domain boundaries and dependency direction. Keep composition at the entry
  point and expose a small public surface. Check for import cycles when moving code.
- Prefer a functional core with explicit effects at the boundaries. Model state transitions and
  projections as transformations of typed data, make events and derived state explicit, and
  compose I/O using the existing Effect conventions where they fit. Use reactive primitives for
  reactive flows and reuse existing tools before adding a dependency.
