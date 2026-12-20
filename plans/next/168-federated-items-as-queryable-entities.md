# 168. Federated Items as Queryable Entities

Status: next

Definition level: shaping

## Summary

Make every Item that Atlas presents addressable through the same Ontahí Entity and Query model used
by Operations. Remove the current semantic split where globally materialized Items are queryable
Entities but Workspace-federated Items are only objects embedded in a Projection Revision JSON
snapshot and require PostgreSQL-specific extraction.

## Context

The first agent-backed Item proposal exposed the split. `AtlasWorkspace.proposeItemChange` could
resolve a globally stored `AtlasItem`, but a Wollok Item visible in the Workspace UI was absent from
that Entity population. Atlas added `workspaceProjection.resolveItem`, whose PostgreSQL adapter
selects the latest revision, traverses `snapshot_json.nodes` and `snapshot_json.documents`, unions
the two collections, and reconstructs one Item.

That bridge restored product behavior, but violates an important Atlas invariant: if Atlas names,
relates, renders, and permits Operations to target something as an Item, application code should
not need to know whether it is buried in a serialized snapshot. Continuing with bespoke resolvers
would create parallel query semantics for assistants, agents, Changesets, Interactions, evidence,
and every later write path.

## Research / Evidence

1. `workspaceProjection.resolveItem` is a host capability backed by native PostgreSQL JSONB SQL.
2. The current Ontahí Query language can query `AtlasItem` rows but cannot address elements inside
   the `nodes` and `documents` arrays of a revision snapshot as Entities.
3. Projection Revision remains valid as a coherent revision and transport/cache boundary; the
   problem is treating its serialized read snapshot as the only addressable Workspace Item form.
4. `workspaceAuthorization.roleFor` also uses native SQL, but it is a separate authority/policy
   concern and should not be hidden inside this materialization intervention.

## Scope

1. Define one Workspace-scoped queryable Item projection with stable Item identity, revision
   identity, source provenance, kind, title, path, and content addressing.
2. Materialize or expose federated Items through Ontahí Entity/Query semantics.
3. Make Operations resolve global and federated Items through one repository/query path.
4. Remove `workspaceProjection.resolveItem` and its JSONB-specific application dependency.
5. Preserve Projection Revision coherence and source authority.

## Non-Goals

1. Do not make Projection Revision the source of truth for authored Item content.
2. Do not redesign Workspace authorization in the same change.
3. Do not add arbitrary JSON traversal syntax merely to preserve the current storage shape.
4. Do not solve client Entity extensions or Subject-Oriented Programming here; record that as a
   separate modularization research direction informed by the resulting Entity surface.

## Proposed Form

```text
Source records + reconciliation
            |
            v
Projection Revision ---------------- coherent revision / cache boundary
            |
            v
Workspace Item Projection ----------- queryable Entity population
            |
            +-- UI detail/query
            +-- agent proposal Operation
            +-- future Changeset target
            +-- assistant / Interaction / evidence consumers
```

The exact physical form remains open. A normalized `AtlasWorkspaceProjectedItem` table is the
leading option because it preserves ordinary indexes, policy scoping, and Entity queries. A
framework-level derived Entity projection is preferable if Ontahí can express the same contract
without making Atlas application code aware of snapshot JSON.

## Execution Slices

1. Specify identity and revision invariants for the Workspace Item projection.
2. Compare normalized materialization against an Ontahí derived-Entity projection.
3. Implement the smallest queryable projection with Workspace policy scope.
4. Move agent Item resolution to the Entity query path.
5. Remove the native `workspaceProjection.resolveItem` capability and PostgreSQL JSONB resolver.
6. Audit other consumers for direct snapshot traversal and classify remaining native SQL.

## Verification

1. A federated Wollok Item visible in Atlas resolves through the same application query boundary as
   an Atlas-owned Item.
2. Agent proposal tests contain no injected `workspaceProjection.resolveItem` fixture.
3. Workspace policy prevents resolving an Item from another Workspace.
4. Reconciliation advances projected Items atomically with their Projection Revision.
5. Rebuild and unchanged-revision reuse preserve stable identity and content provenance.
6. No application Operation parses or traverses `snapshot_json` to find an Item.

## Decisions

1. Treat the current native resolver as a tactical bridge, not a reusable repository abstraction.
2. Preserve Projection Revision as a revision boundary while separating it from queryable Item
   addressability.
3. Prefer semantic uniformity over optimizing for the current snapshot storage layout.

## Open Questions

1. Should the queryable form be `AtlasItem` with Workspace/revision dimensions or a distinct
   `AtlasWorkspaceProjectedItem` read Entity?
2. Can Ontahí express a derived Entity population over a revisioned document collection, or does
   Atlas need normalized physical materialization first?
3. Which fields must be eagerly materialized, and which content may remain revision-addressed and
   lazily loaded?
4. Can policy scope and revision selection compose declaratively without a host capability?

## Closure / Evolution

Not started. Once the unified query path lands, use it as evidence for a separate investigation of
client Entity extensions and Subject-Oriented Programming: independently owned semantic subjects
should extend one Entity without pretending to define parallel Entities.
