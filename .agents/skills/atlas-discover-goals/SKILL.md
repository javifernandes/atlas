---
name: atlas-discover-goals
description: Discover and review candidate Goals in Atlas from project Items, Plans, decisions, experiments, and evidence. Use when investigating what motivates existing work, refining a declared Goal, or proposing Goal links for human confirmation.
---

# Discover Goals in Atlas

Start from the material the user provides or the project already has. Goals are optional.
Work can begin from an Item, Plan, observed problem, implementation, experiment, or explicit Goal.

## Investigate and propose

1. Trace the relevant project-owned sources. Read the Atlas Items and Plans alongside dated
   decisions, observed results and any existing Goals. Distinguish what the source explicitly
   records from what you infer. An absent graph edge only establishes that the relation has not
   been declared in that projection.
2. Propose a desired outcome or enduring direction. Describe its scope, why it explains the
   work, and what would count as progress. Cite specific sources. Separate delivery evidence
   from behavioral evidence, and state what each observation establishes and what it leaves
   open. Include a competing interpretation or counterexample when the inference is uncertain.
3. Identify candidate relationships. A Plan is a bounded intervention and a Goal is the
   desired outcome or direction it advances. A narrower Goal may clarify a broader one or
   contribute to several. Describe proposed refinements in prose until their meaning is agreed.
4. Present the candidate Goal and specific proposed links for confirmation. For a retrospective
   inference, include when the work happened and when the interpretation is being proposed.
   **Wait for explicit human confirmation before creating or changing a canonical Goal or
   declaring an `Advances:` link.** Confirmation must cover the specific Goal or relationship.
   A request to investigate or suggest Goals authorizes analysis and a proposal.

## After confirmation

Follow the owning repository's source and planning conventions. In Atlas Goal Model v0, use a
stable ID and `kind: goal` for a confirmed Goal. Declare the contribution from a Plan with
`Advances: <goal-id>`. Explain retrospective declarations in the source so a current
interpretation can be distinguished from the original intent. Use existing Item and evidence
references. Keep the evidence claim, conditions and provenance legible even when the graph
edge has broader semantics.

Verify the resulting Goal, Plan and evidence path with the available Atlas UI or local
snapshot. Report which links Atlas projects and which context remains in prose. If verification
only covers local sources, state that scope.

When working in the Atlas repository, consult the
[source shape](../../../atlas/SOURCE-SHAPE.md) and
[usage guide](../../../atlas/items/spec-workstream-atlas/operating-practice/usage-guide.md)
for source forms and examples. When handed this file on its own, use the conventions and
source documentation available in the target project.
