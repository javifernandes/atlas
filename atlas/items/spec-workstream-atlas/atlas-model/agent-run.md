---
id: spec-workstream-atlas.atlas-model.agent-run
kind: entity
title: Agent Run
parent: spec-workstream-atlas.atlas-model
status: shaping
horizon: now
supports:
  - spec-workstream-atlas.atlas-model.execution-stream
  - spec-workstream-atlas.atlas-model.interaction
relatedPlans:
  - plans/current/166-provider-neutral-agent-runtime-poc.md
  - ontahi://plans/182-provider-neutral-agent-runs-and-monitoring
---

An Agent Run is Atlas's product projection of one bounded delegation of work to an agent runtime.
It connects an Atlas Plan, Session, actor-facing supervision, decisions, Pull Requests, checks, and
acceptance evidence to the provider-neutral execution observed through Ontahí. Provider session,
turn, event, and artifact identities remain opaque runtime references.

The concept is deliberately **shaping**. Ontahí Plan 182 owns the reusable runtime and monitoring
contract. Atlas Plan 166 owns the application experience and must determine whether this projection
needs a durable Atlas Entity or can be derived from an Ontahí Task Run plus Atlas-owned work and
evidence relationships.

An Agent Run is not an Atlas Execution Stream. An Execution Stream is user-owned operational memory
for a line of work and may later launch, observe, or relate several Agent Runs. A provider session
is likewise not the Agent Run itself: it is one adapter's continuation identity. This separation
allows a later runtime to use a job, workflow, process, or local harness without changing Atlas
product language.

Atlas should retain only lifecycle facts required for recovery, supervision, approvals, evidence,
and product projection. Provider traces and token deltas remain provider observability unless a
specific Atlas requirement makes a bounded subset durable. A successful provider turn also does
not by itself prove that requested work or individual tool calls succeeded; acceptance evidence
must remain explicit.
