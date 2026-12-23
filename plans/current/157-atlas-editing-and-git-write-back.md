# 157. Atlas editing and change delivery

Status: current

## Summary

Let a user edit source-backed Atlas Entities through Atlas while the Source remains the accepted
authority: produce an attributable ChangeSet against an exact base revision, accept it, deliver it
through a provider-appropriate mechanism, and confirm it through the normal inbound replication
path.

## Context

Read-only source federation is not the final Atlas experience. Editing is a major usability step,
but introducing a hidden second canonical store would create ambiguous ownership and merge rules.
The replication model can instead make Atlas an authoring surface whose accepted writes flow through
the Source's provider.

## Scope

- Editing Unit of Work, Principal and Session attribution.
- Base revision and optimistic concurrency.
- Semantic edits compiled to source-level ChangeSets.
- Preview, validation, provider-neutral delivery, and confirmation.
- Filesystem patch/application and Git commit/branch/Pull Request delivery semantics.
- Durable delivery status, external references, and lifecycle events.
- Rebase/conflict outcomes and recovery of pending outbound work.
- Permissions and provider installation authority.

## Non-Goals

- Silent direct writes to protected branches.
- Offline multi-writer merge.
- Treating an unconfirmed local proposal as the accepted Git Source Revision.

## Proposed Form

```txt
Entity edit
  -> Unit of Work(base revision, principal, session)
  -> semantic ChangeSet
  -> source patch preview
  -> accepted outbound change
  -> Delivery(patch | filesystem apply | Git commit | Pull Request)
  -> provider revision observed
  -> inbound ChangeSet confirms projection
```

Pending outbound edits are Atlas-owned durable state. They are related to, but not yet revisions of,
the Git Source. Drift from the base revision produces an explicit conflict/rebase state.

The Pull Request is not the abstraction. It is one delivery mechanism. A proposal captures an
intended revision; acceptance fixes the reviewed content and source precondition; a Delivery records
how that accepted change is materialized. A local Source may produce a reviewable patch or explicit
filesystem application, while a GitHub Source may produce a commit and Pull Request. Both retain the
same accepted change identity and lifecycle vocabulary.

This separation is product behavior, not only infrastructure. Atlas should show a pending patch,
local application, commit, or Pull Request as the same kind of reviewable work while preserving the
provider-specific actions and evidence that make each one useful.

## Execution Slices

1. [x] Define the first pending outbound change lifecycle and human acceptance boundary.
   Accepting an agent proposal creates durable `pending-publication` state against an exact Source
   record and provider revision; it does not mutate Git or advance accepted Source lineage.
2. [x] Implement read-only patch preview for one Entity/source format.
3. [x] Publish a branch and Pull Request through the GitHub App with explicit user confirmation.
4. [x] Model delivery and delivery events independently from the accepted outbound change; keep the
   first GitHub adapter as an implementation of `pull-request` delivery and make ready-for-review
   the default.
5. Add filesystem `patch` delivery, with explicit `apply` as a stronger trust boundary.
6. Correlate inbound provider observation with the originating Unit of Work and Delivery.
7. Add revision-drift and conflict UX.

## Current checkpoint

The first implementation slice connects Proposal Review to outbound work. Owners and collaborators
can accept a `ready` Item proposal only while its base content still matches the projected Source
record. Acceptance atomically resolves the proposal and creates an attributable outbound change
containing repository, path, provider revision, content precondition, and proposed content.

Atlas surfaces accepted changes as pending publication after refresh. An owner or collaborator can
explicitly publish one accepted change through the Source publisher. The GitHub adapter revalidates
the configured branch against the exact accepted provider revision, creates a deterministic Atlas
branch, commits the proposed complete file content, and opens a Pull Request. Atlas persists
delivery identity, external references, and recoverable failures while leaving accepted Source
lineage unchanged.

Publication is idempotent around the deterministic branch and an existing open Pull Request. Base
branch drift fails before mutation and asks for a fresh proposal. The next slice correlates the
eventual inbound Git observation with this outbound change instead of treating the local publish
result as Source confirmation.

Proposal creation and acceptance share the Workspace projection resolver, so federated Items do
not need a duplicate global `AtlasItem` row merely to cross the human acceptance boundary.
Connecting an equivalent GitHub repository can promote an existing local development Source in
place, preserving its stable Source identity while making remote publication available from a
locally running Atlas server.

The first delivery refinement keeps the accepted change and its delivery separate in the semantic
model. GitHub Pull Requests default to ready for review; draft publication becomes a Workspace or
Source policy rather than a hard-coded adapter behavior. Delivery events preserve creation,
publication, failure, provider review, merge, closure, application, and confirmation as occurrences
that can later feed Item history, the global agent-work surface, and notifications.

`AtlasChangeDelivery` now persists provider-neutral delivery identity, mode, current status,
external reference, provider revision, metadata, and recoverable error state.
`AtlasChangeDeliveryEvent` records lifecycle occurrences independently. Migration 034 reconstructs
existing published or failed GitHub work as Pull Request deliveries and preserves a migration event.
The Item control reads the delivery projection and presents the existing PR as
`github pull request · published` with its stable external link.

## Verification

- Every outbound change is attributable and previewed before provider mutation.
- Base revision drift cannot silently overwrite newer source changes.
- Git provider confirmation, not local optimism, advances accepted source lineage.
- A failed publication preserves recoverable pending work without changing the accepted projection.
- A Pull Request, Git commit, patch, and filesystem application can be represented without changing
  the accepted-change contract.
- Delivery state remains visible after navigation and can be updated from provider events.

## Closure / Evolution

Deferred until Plans 154 and 155 establish Source and ChangeSet contracts. Parent Plan 153.
