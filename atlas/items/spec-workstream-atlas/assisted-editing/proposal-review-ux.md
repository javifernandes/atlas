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
---

Proposal Review UX is the human checkpoint around LLM-suggested atlas edits.

It should show intent, affected files, markdown patches, graph preview, risks, and acceptance controls
before any source file changes.

Accepting a proposal is a human semantic decision, not a Git write. It creates a durable outbound
change against the exact visible Source record and provider revision, then marks the proposal
accepted. The UI keeps that work visible as pending publication across refreshes and requires a
second explicit action to publish it as a draft Pull Request. Publication progress, recoverable
failure, retry, and the resulting Pull Request link remain attached to the Item. Only provider
observation can advance the accepted Git-backed Source lineage.

The normal Item inspector and Full Detail share this publication control. Accepting must
immediately reveal durable accepted-change history and its Publish action; publication state is not
hidden behind navigation to another Item surface.
