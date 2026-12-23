---
id: spec-workstream-atlas.assisted-editing.provider-adapters
kind: item
title: Provider Adapters
parent: spec-workstream-atlas.assisted-editing
status: idea
horizon: later
supports:
  - spec-workstream-atlas.assisted-editing
relatedPlans:
  - plans/backlog/103-workstream-atlas-assisted-editing.md
  - plans/current/157-atlas-editing-and-git-write-back.md
---

Provider Adapters let the atlas request structured edit proposals from OpenAI or other LLM services without coupling the UI to a single model vendor.

The model-provider contract should return proposals, not direct filesystem writes. Source delivery
is a separate adapter boundary: it receives an already accepted change and returns a durable,
provider-neutral delivery receipt. GitHub Pull Requests, Git commits, filesystem patches, and
explicit local application are delivery modes rather than different meanings of Proposal.
