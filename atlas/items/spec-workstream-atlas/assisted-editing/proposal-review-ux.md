---
id: spec-workstream-atlas.assisted-editing.proposal-review-ux
kind: item
title: Proposal Review UX
parent: spec-workstream-atlas.assisted-editing
status: idea
horizon: next
supports:
  - spec-workstream-atlas.assisted-editing
relatedPlans:
  - plans/backlog/103-workstream-atlas-assisted-editing.md
  - plans/current/157-atlas-editing-and-git-write-back.md
  - plans/current/169-iterative-proposal-review.md
---

Proposal Review UX is the human checkpoint around LLM-suggested atlas edits.

It should show intent, affected files, markdown patches, graph preview, risks, and acceptance controls
before any source file changes.

Accepting a proposal is a human semantic decision, not a Git write. It creates a durable outbound
change against the exact visible Source record and provider revision, then marks the proposal
accepted. The UI keeps that work visible as pending publication across refreshes and requires a
second explicit action to publish it as a Pull Request. Publication progress, recoverable
failure, retry, and the resulting Pull Request link remain attached to the Item. Only provider
observation can advance the accepted Git-backed Source lineage.

The normal Item inspector and Full Detail share this publication control. Accepting must
immediately reveal durable accepted-change history and its Publish action; publication state is not
hidden behind navigation to another Item surface.

While a proposal is ready for review, Request changes starts a durable operation on that
proposal. Feedback targets the reviewed revision. The previous version remains available
while the agent works. Acceptance records the exact revision selected for delivery.

After publication, Request changes on the published change creates a follow-up proposal
against the file at the open Pull Request head. Accept & update PR records the reviewed
version and publishes to the existing branch. The previous acceptance remains attributable.

A source-backed semantic assertion can record a Workspace reviewer's decision and rationale.
The decision can launch a documentation proposal that carries the rationale and evidence into
the usual review flow. Rich Compare marks changed Markdown blocks in their rendered context.
