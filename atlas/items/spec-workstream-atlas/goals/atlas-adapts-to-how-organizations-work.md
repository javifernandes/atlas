---
id: spec-workstream-atlas.goal.atlas-adapts-to-how-organizations-work
kind: goal
title: Atlas Adapts to How Organizations Work
parent: spec-workstream-atlas
status: active
horizon: next
supports:
  - spec-workstream-atlas
relatedPlans:
  - plans/current/136-atlas-adoption-foundation.md
---

An organization can adopt Atlas progressively and extend the behavior of its Workspaces through
its own operational participants—people, applications, and agents—without surrendering the
authority of its existing systems or losing control, attribution, and observability.

Atlas does not require a whole organization to migrate its work at once. A team can begin with one
Source, project, or practice; gain value from making that part of the system legible; and add
operational capabilities as its use grows. Adoption can expand without turning the first useful
step into a commitment to one final operating model.

Extensibility here means more than attaching event-triggered automation to a repository. A
Workspace can eventually incorporate behavior with an explicit purpose, identity, configuration,
instructions, variants, environment, tools, and authorized capabilities. An agent is one possible
operational participant, not the definition of the extension model, and an LLM is one possible
execution mechanism rather than the source of authority.

Atlas may host or coordinate the execution of these capabilities. Their sessions, units of work,
decisions, proposals, effects, model and tool consumption, and resulting changes remain
attributable and observable. Managed execution can therefore become a metered product surface
without reducing the product to token accounting or treating opaque computation as evidence of a
useful outcome.

## Signals

1. A Workspace becomes useful after connecting one Source or practice, before a complete migration.
2. A Workspace can add an operational capability without changing the Atlas core.
3. A custom agent has explicit identity, purpose, configuration, environment, capabilities, and
   revision lineage.
4. Human, application, and agent execution cross the same authorization and attribution
   boundaries.
5. Consumption, decisions, results, and system changes are observable in terms of the operation
   performed and the state affected.
6. A capability can move between organization-hosted and Atlas-managed execution without changing
   its semantic contract.
7. Different Workspaces can evolve different behavior while retaining a shared model of identity,
   authority, execution, and evidence.

## Boundaries

This Goal does not require Atlas to become the authority for every connected system, every
extension to use an LLM, or adoption to culminate in a total migration. It does not yet establish a
generic plugin API, a packaging format, a marketplace, or the billing unit for managed execution.
Those forms should emerge from real operational cases rather than precede them.

`Workspace Capability` is a candidate name for behavior an organization adds, and `Operational
Participant` is a candidate name for a person, application, or agent that performs it. They remain
working vocabulary until concrete cases establish durable model boundaries.

## Relationship to Other Directions

[[spec-workstream-atlas.goal.legible-system-evolution|System Evolution Is Legible]] explains how a
person can understand why the system changed and trace that change through intent, durable form,
and evidence. This Goal is complementary: it describes how Atlas enters an organization
incrementally and how that organization can extend Atlas's operating behavior. Legibility is a
necessary property of those extensions, not a substitute for their adoptability or execution.

Ontahí's Execution Independence and Semantic Observability directions provide important execution
conditions for this outcome. Atlas owns the Workspace-level product outcome; Ontahí owns reusable,
provider-neutral execution and observability forms.

## Validation Case

Unimos is a candidate end-to-end validation case because it can exercise the whole direction: an
existing organizational practice and knowledge base, incremental Source adoption, specialized
agents, authorized human and automated operations, managed or self-hosted execution, consumption
and semantic observability, evidence of outcomes, and versioned evolution of behavior.

The case should reveal what an organization actually configures, which behavior belongs to its
Workspace, which execution contracts belong to Ontahí, where people intervene, what Atlas may
operate as managed compute, and which observations demonstrate improved behavior rather than mere
activity. Unimos remains authoritative for its own product and operating forms; Atlas should use it
as consumer evidence rather than copy its plans or item tree.
