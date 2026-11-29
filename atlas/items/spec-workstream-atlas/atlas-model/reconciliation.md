---
id: spec-workstream-atlas.atlas-model.reconciliation
kind: operation
title: Reconciliation
parent: spec-workstream-atlas.atlas-model
status: shaping
horizon: now
supports:
  - spec-workstream-atlas.atlas-model.current-system-form
  - spec-workstream-atlas.atlas-model.form-transformation
  - spec-workstream-atlas.atlas-model.evidence-binding
  - spec-workstream-atlas.atlas-experiences.history-and-evolution
  - spec-workstream-atlas.assisted-editing.plan-status-review
relatedPlans:
  - plans/done/116-atlas-ontahi-postgres-persistence.md
  - plans/done/130-github-merge-catch-up.md
  - plans/next/106-atlas-plan-reconciliation-operation.md
  - plans/done/104-atlas-source-shape-v0.md
  - plans/current/144-workspace-source-reconciliation-and-history.md
  - plans/current/145-workspace-source-durable-import-experience.md
  - plans/done/150-contain-webhook-reconciliation-cpu.md
  - plans/done/151-coalesce-merge-webhook-signals.md
  - plans/done/152-incremental-source-reconciliation.md
---

[[spec-workstream-atlas.atlas-model.reconciliation|Reconciliation]] is the operation family that compares intention, implementation, evidence, and the current atlas model.

It answers the questions that currently happen in chat:

1. what did this work item intend to change?
2. what actually landed?
3. what changed during implementation?
4. what remains open?
5. what was superseded, abandoned, or invalidated?
6. what atlas items, relations, plans, or evidence should be updated?

The first concrete operation is `ReviewPlanState`: given one plan and enough repo context, produce a read-only proposal with landed work, drift, open work, follow-ups, atlas item updates, and human questions.

Later reconciliation operations can run from PR merges, GitHub pushes, manual Atlas UI actions, or user-instructed assisted editing.

Atlas now also has an operational source-reconciliation primitive. Signed `push` and merged-PR
deliveries, manual bootstrap, and explicit rebuild all observe the configured authorities and
commit one provenance-bearing PostgreSQL Projection Revision through Ontahi. This primitive is not
`ReviewPlanState`: it converges the operational graph without deciding whether curated intent is
complete. A durable lock serializes reconcilers, older observations cannot overwrite newer ones,
and degraded evidence sources retain their last successful bindings.

The webhook boundary rejects repository pushes outside the signed payload's default branch before
dispatching reconciliation. Durable delivery identity is checked before remote source observation,
then claimed again inside the publication transaction to preserve the concurrent-race fence. A
known delivery is an operational no-op: it neither rebuilds the projection, invalidates its read
caches, nor fans out duplicate Workspace imports.

Complementary default-branch `push` and merged-PR deliveries converge by repository and exact git
SHA. The first signal performs full source convergence. A following push binds its delivery to that
revision without new work; a following merged PR publishes only evidence bindings and Session
activity as a lightweight immutable Projection Revision that reuses the existing source lineage.
This preserves both provider deliveries and makes arrival order irrelevant without treating the PR
payload as source-content authority.

The first incremental observation boundary remains complete-set reconciliation. When a webhook
names one registered Markdown source and the current projection has complete persisted source
records and lineage, Atlas re-observes only that repository, replaces that source in the persisted
baseline, and feeds the resulting complete logical set through the existing parser and atomic
publication transaction. Bootstrap, manual, build, catch-up, unknown-source, and incomplete-lineage
paths retain full observation. This optimization does not yet make evidence observation, graph
derivation, or PostgreSQL publication incremental.

Webhook recovery is a distinct operational reconciliation mode. It re-observes a bounded GitHub
history and compares stable Pull Request identities with durable Session activity, so a failed
delivery can be recovered without inventing delivery provenance or relying on a timestamp that may
already have advanced through evidence-only reconciliation. Preview is read-only; apply converges
the projection once and appends only missing attributable activity. Operators must also provide a
reviewed ISO-8601 lower bound: it limits recovery scope without replacing stable identity as the
deduplication checkpoint, and the committed Projection Revision records that bound in diagnostics.

Workspace adoption introduces a second, explicitly partitioned operational form. A registered
Workspace Source is desired configuration; a Source import execution records the attempt and its
trigger, while an immutable Workspace projection revision records only successfully converged
state. Failed or cancelled executions remain history and never replace the last completed
projection. This execution identity is also the future boundary for progress, cancellation, and
declared compensation without treating every arbitrary external effect as automatically reversible.
GitHub Sources retain the App installation that authorizes them. Signed push and merged-PR events
fan out only to Sources matching both repository and installation, producing independent Workspace
executions instead of treating the legacy global projection as multi-tenant state.
Workspace Settings presents these executions as operational History rather than Source
configuration. Each entry keeps its trigger, lifecycle, timing, repository, and provider revision
navigable so owners can diagnose stale or failed projections without reconstructing webhook logs.
For merged Pull Requests, the entry carries the title and author avatar when available and links
to GitHub by repository and Pull Request number.

Workspace convergence is now accepted as an Ontahí Durable Operation rather than an initiating
request that remains open until GitHub loading completes. Its primary Task subject is the
Workspace because every run converges the complete active Source set; the Source that triggered it
remains domain provenance. Atlas may therefore recover bounded recent execution state through
Ontahí `listBySubject` even when the initiating `TaskRunRef` was lost across navigation or process
boundaries. Atlas continues to own projection lineage and import provenance, while the Task
snapshot owns execution lifecycle.

Workspace Source removal is a desired-configuration transition, not destructive History cleanup.
Atlas pauses the registered Source so its identity and prior import lineage remain durable, then
reconciles the complete remaining active set. Every convergence run binds to a deterministic hash
of the Source identities and repository inputs it accepted. Publication revalidates that hash in
the graph transaction; a superseded run becomes failed History and cannot replace the current
projection. Reconnecting the same repository reactivates its existing Source identity.
