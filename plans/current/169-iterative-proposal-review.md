# 169. Iterative Proposal Review and Semantic Assertions

Status: current

## Summary

Let a reviewer continue working with the agent on the same Item Change Proposal before accepting
or discarding it. Then pilot reviewable semantic assertions in Wollok Linearization.

## Context

[Plan 166](../current/166-provider-neutral-agent-runtime-poc.md) introduced durable proposal
review. The [Wollok reconstruction pilot](../research/167-wollok-theory-reconstruction-pilot.md)
surfaced two independent decisions: whether to accept an edit, and whether the language commits
to a behavior observed in an implementation. An accepted edit can document an open question.

## Atlas and Ontahí boundary

Atlas owns the Item, its source base and anchor, the meaning of a proposed edit, the review UI,
and the authority to accept and publish. Atlas also owns the meaning of a semantic assertion
and how reviewers classify evidence from Wollok.

The candidate reusable mechanism is revision of work submitted for human review: a stable
subject, immutable versions, feedback addressed to a version, an operation to produce the next
version, and a decision bound to the version seen by the reviewer. Preserve the provenance of
each version and the guard against late results after resolution. Implement this first in Atlas
with Ontahí entities and operations, then evaluate extraction when another workflow can reuse
the same transitions with a different subject, artifact, and authorization policy.

The provider continuation is a separate runtime concern. Reuse the same proposal and its
revision history whether the adapter resumes a provider session or starts a bounded turn
with the reviewed revision and feedback. Keep provider references opaque to the review model.

Multi-user conversations are deferred. The first slice records a revision request as input
to an operation. The assertion pilot can start with a review question and an attributable
decision. Evaluate the BookOps conversation graph separately as a candidate Ontahí capability
for conversations anchored to domain subjects.

## Model delta

Today `AtlasItemChangeProposal` holds both the review state and the generated content.
`AtlasWorkspace.proposeItemChange` is a Durable Operation with the Item as its Task subject.
`AtlasOutboundChange` belongs to a proposal. The first slice changes that model as follows:

| Entity | Change | Relations |
| --- | --- | --- |
| Existing `AtlasItemChangeProposal` | Keeps workspace, Item, source base, anchor, and review state. Adds `currentRevisionId`. | Has many revisions and identifies the current reviewable revision. |
| New `AtlasItemChangeProposalRevision` | Immutable content, summary, author, creation time, and producing Task Run ref. A follow-up also records the requested feedback. | Belongs to a proposal. Optional predecessor points to the exact revision the reviewer commented on. |
| Existing `AtlasOutboundChange` | Adds `proposalRevisionId` for the accepted revision. Keeps its accepted content snapshot for delivery. | Belongs to the proposal and the accepted revision. |

The initial generation creates the proposal and revision 1 together. Backfill revision 1 from
each existing proposal, preserving available provenance and linking existing outbound changes.
Keep the original source base on the proposal so revision comparisons and publication checks
continue to use the same base.

### Operation contracts

The receiver is the entity whose behavior the operation expresses. Workspace membership
scopes authorization and reads. Keeping an existing Workspace bridge for compatibility
does not give Workspace ownership of proposal transitions.

| Operation | Kind | Input and effect |
| --- | --- | --- |
| Item → `proposeChange` | Existing Durable Operation via Workspace bridge | The Item is the semantic receiver and Task subject. Takes instruction and anchor, then creates the proposal and its first revision. Keep the bridge while the federated Item receiver is being shaped in Plan 168. |
| `AtlasItemChangeProposal.requestRevision` | New Durable Operation, proposal as Task subject | Takes `expectedRevisionId` and feedback. Authorizes against the proposal's Workspace and requests a new version using the reviewed revision. Returns the new revision ID on success. |
| `AtlasItemChangeProposal.accept` | Atomic Operation, moving existing behavior | Takes `expectedRevisionId`. Checks the current revision and source base, then creates the outbound change for that revision and marks the proposal accepted. |
| `AtlasItemChangeProposal.discard` | Atomic Operation, moving existing behavior | Takes `expectedRevisionId`. Resolves the proposal with the same stale-review guard. |

Publication has `AtlasOutboundChange` as its semantic receiver. Its existing Workspace
bridge can be migrated separately from this revision slice.

While a follow-up runs, the proposal stays `ready` and its current revision stays readable.
On successful generation, insert the new revision and advance `currentRevisionId` in one
transaction, conditional on the proposal still being ready and the requested revision still
being current. Concurrent requests from the same revision can produce at most one new current
revision. A stale or failed run keeps its Task outcome and leaves the proposal unchanged.
Reuse Ontahí Task Runs for execution and progress.

### Candidate model for the Linearization pilot

- New `AtlasSemanticAssertion` belongs to a Workspace and points to an Item and optional
  anchor. It records the statement, pinned evidence references, and review question.
  A generated assertion can point to the proposal revision that introduced it.
- New `AtlasSemanticAssertionDecision` belongs to an assertion and records the reviewer,
  rationale, timestamp, and outcome: language contract, implementation-specific, or needs
  evidence. An assertion enters review as pending.
- An authorized atomic `AtlasSemanticAssertion.resolve` records a decision against the current
  review state. The pilot will determine whether evidence references warrant a separate Entity.

## Slice 1 — Request changes

Implementation checkpoint: proposal creation persists revision 1 in the same transaction, and
accepted outbound changes record the revision used for delivery. Migration 035 backfills existing
proposals and outbound changes. The review modal submits feedback through the Proposal receiver,
and migration 036 records predecessor, feedback, and reviewer provenance. The adapter starts a
bounded turn with the reviewed document and feedback. Moving accept and discard off the Workspace
bridge and rehydrating the revision history in the UI remain follow-ups.

Feedback after publication uses the same Proposal receiver with a published outbound change
as context. It creates a separate pending Proposal linked to that change, based on the file
observed at the exact PR head. The review modal compares against that snapshot. Accept &
update PR records an accepted outbound change and publishes it to the original open PR.
The GitHub adapter verifies the expected repository, branch, head and open state before
advancing the branch without force. If publication fails, the accepted change remains
available with its error. Request fresh changes when the PR head has advanced.

- Add `Request changes` to the proposal review modal. Send the feedback as a follow-up scoped
  to this proposal and its reviewed revision.
- Keep the proposal identity, its original source base and anchor, and immutable revisions.
  Record the feedback, author, and producing run on each revision.
- Show the last reviewable revision while a follow-up runs or fails. When a new revision is
  ready, let the reviewer compare it against the previous revision or the original source.
- Bind acceptance to the exact reviewed revision and preserve the existing source-base check.
  Define what happens if another reviewer requests a revision or resolves the proposal while
  a follow-up is in flight. A late result must never reopen a resolved proposal.
- Verify that revision history survives reload, separate proposals keep separate context,
  and failed follow-ups preserve the last reviewable result.

## Slice 2 — Pending semantic assertions

First pilot: render a source-backed `atlas-assertion` block with an implementation observation,
a pinned evidence link, and a semantic review question. Validate the presentation in Linearization
before introducing workspace-owned assertion decisions or agent-authored assertions.

Decision pilot: an owner or collaborator can record whether the observed behavior is part of
the language contract or left to implementations. The record binds the decision, rationale,
reviewer and timestamp to the exact published assertion text, question and evidence within
the workspace. The card can start a documentation proposal with the saved decision, reason,
and evidence as context, then open that exact proposal in the usual diff review.

- Define an agent output contract for a proposed assertion with a stable Item or fragment
  reference, statement, pinned evidence, and a review question.
- Preview the assertions alongside the content diff. Accepting the edit can register the
  assertions as pending review. Record semantic decisions separately, with author and rationale.
- Support resolutions such as language contract, implementation-specific, and needs evidence.
- Pilot in Wollok Linearization. Record the reported enumeration order of
  `ObjectMirror.instanceVariables()` as an implementation observation, then ask Wollok
  reviewers whether that order should be part of the language contract.
