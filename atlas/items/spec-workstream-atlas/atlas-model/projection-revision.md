---
id: spec-workstream-atlas.atlas-model.projection-revision
kind: entity
title: Projection Revision
parent: spec-workstream-atlas.atlas-model
status: shaping
horizon: now
supports:
  - spec-workstream-atlas.semantic-source
  - spec-workstream-atlas.atlas-model.evidence-binding
  - spec-workstream-atlas.atlas-model.reconciliation
relatedPlans:
  - plans/done/116-atlas-ontahi-postgres-persistence.md
  - plans/current/102-workstream-atlas-implementation-evidence.md
  - plans/done/129-neon-egress-audit-and-containment.md
  - plans/done/148-reconcile-projection-on-production-build.md
  - plans/current/153-replication-and-adaptive-materialization.md
  - plans/current/156-adaptive-materialization-policy.md
---

Projection Revision is the durable operational observation served by Atlas. It records one trigger,
the reconciled source-revision set, completion state, diagnostics, and a serializable read snapshot
containing nodes, topology, and implementation evidence from the same PostgreSQL transaction.

The revision does not become authority for its contents. Markdown, GitHub, repository history,
registries, and release providers remain the sources Atlas can observe again. Retaining revision
identity and provenance makes a read explainable, lets repeated bootstrap or rebuild converge, and
gives later Changeset and Release ingestion a stable historical index.

Only a committed revision is visible to normal page reads. Reconciliation serializes through a
durable PostgreSQL lock, rejects an observation older than the latest committed revision, and marks
the result `degraded` when one evidence provider is unavailable without deleting that provider's
last successful bindings.

The first production cutover was completed through Plan 116: deployed page and Runtime Protocol
reads use the same Neon-backed composition, and an explicit production rebuild verified recovery
against the persisted source, topology, and evidence projection.

Normal page reads are revision-aware: a server process checks the latest Projection Revision
identity, reuses its parsed snapshot while that identity is unchanged, and transfers the full
snapshot only on a cold or changed revision. Successful reconciliation invalidates the local read
and presentation caches; other server instances discover the committed identity on their next
read. PostgreSQL query observations record metadata-only row counts, approximate result bytes,
duration, and trigger context so Projection Revision egress is visible outside the Neon UI.

Mounted clients also treat committed revision identity as their invalidation boundary. They may
poll that narrow value or subscribe to a revision-advanced signal and refresh their query and server
presentation caches only when it changes. Filesystem notifications, Git webhooks, and Task Runs are
upstream causes and progress evidence; they are not client cache-invalidation contracts. SSE and
WebSocket can therefore transport the same subject revision signal without changing its meaning.

The page-facing materialization is intentionally narrower than the durable revision. Initial
renders carry topology, summaries, metrics, evidence, and viewer-specific execution state, but omit
the multi-megabyte Markdown bodies. An authenticated node-content read resolves one body from the
same current revision when a reader opens full detail. Source-backed nodes retain the full-detail
affordance even though their initial page projection has no `markdown` field, and the opened node
and detail section remain addressable through a copyable permalink. This keeps the revision
internally coherent without making every page request serialize the entire federated source corpus.

PostgreSQL performs that page projection before the snapshot crosses the application boundary. It
removes each node and document `markdown` field from the latest revision inside the query, and a
separate parameterized read extracts one matching Markdown body for full detail. The server never
has to materialize the complete revision merely to discard most of its bytes.

A production deployment also recompiles the projection after its application build succeeds. This
closes the interval in which a webhook handled by the previous deployment can observe new source
syntax using old parser semantics. Schema migrations protect physical compatibility; deployment
reconciliation separately protects semantic compatibility between source declarations and their
persisted Projection Revision. Preview and local builds do not perform this production mutation.
Changes limited to `plans/**/*.md` and `atlas/items/**/*.md` do not deploy a new application:
GitHub webhook ingress observes those authoritative Source changes and reconciles them through the
already-running runtime. Mixed changes and changes to parsers, migrations, configuration, or other
application inputs still build, deploy, and perform the post-build reconciliation.

Projection Revision is one revisioned derived Source in the broader Source graph shaped by Plan
153. Its logical identity and exact input lineage should remain stable across physical strategies:
full snapshot, checkpoint plus ChangeSets, cached semantic artifacts, or rebuild from authoritative
Sources. That generalization does not make Atlas-owned collaboration state disposable; eviction is
valid only for state with an explicit reconstruction contract.

Canonical reconciliation reuses the current revision when the publishable content is identical.
The publication transaction advances the observation watermark and records delivery and activity
effects even when the graph and snapshot are reused.
