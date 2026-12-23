---
id: spec-workstream-atlas.assisted-editing.change-delivery
kind: entity
title: Change Delivery
parent: spec-workstream-atlas.assisted-editing
status: shaping
horizon: now
supports:
  - spec-workstream-atlas.assisted-editing
  - spec-workstream-atlas.assisted-editing.provider-adapters
relatedPlans:
  - plans/current/157-atlas-editing-and-git-write-back.md
---

A Change Delivery is one durable attempt to materialize an accepted change through a Source
boundary. It preserves the distinction between what a person accepted and how a provider made that
change reviewable or effective.

The accepted change owns reviewed content, attribution, source identity, base revision, and
preconditions. Delivery owns provider, mode, lifecycle, external reference, provider revision,
failure information, and events. A Pull Request is therefore one possible Delivery, not the
definition of assisted editing.

Initial delivery modes are:

1. `patch`: produce a reviewable patch without mutating the Source;
2. `filesystem-apply`: explicitly apply the accepted change to a local filesystem Source;
3. `git-commit`: materialize it as a commit or branch;
4. `pull-request`: materialize it as a provider review request.

Delivery events record meaningful occurrences such as requested, publishing, published, failed,
reviewed, merged, closed, applied, and confirmed. Current state is a projection over those events;
the event history remains available for Item evolution, monitoring, notifications, and diagnosis.

Filesystem application has a stronger trust boundary than patch generation. It must be an explicit
action, revalidate the accepted base revision or content hash immediately before writing, and retain
enough evidence to explain or reverse the mutation. GitHub Pull Requests are ready for review by
default; draft behavior is a Workspace or Source policy.
