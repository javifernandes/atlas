---
id: spec-workstream-atlas.atlas-experiences.theory-building.reconstruction
kind: item
title: Theory Reconstruction
parent: spec-workstream-atlas.atlas-experiences.theory-building
status: shaping
horizon: now
supports:
  - spec-workstream-atlas.atlas-experiences.theory-building
  - spec-workstream-atlas.operating-practice.archaeological-reading
relatedPlans:
  - plans/research/167-wollok-theory-reconstruction-pilot.md
---

Theory Reconstruction is a mode of
[[spec-workstream-atlas.atlas-experiences.theory-building|Theory Building]] for an existing system
whose theory is incompletely expressed. Implementations, tests, examples, documentation, history,
observed behavior, and expert knowledge are evidence about that theory; none is automatically its
semantic authority.

A reconstruction proposes an explicit semantic model while keeping the proposal distinct from its
evidence and from accepted semantic content. Human review may accept it within a stated scope,
refine it, reject it while retaining the rationale, or leave the question open.

## Epistemic work representation gap

Atlas has no queryable representation for a proposed semantic assertion together with its scope,
evidence, counterevidence, interpretation, reviewer, and resolution. Item `status` describes the
maturity of the Item as a whole; it cannot represent this epistemic lifecycle. A Markdown question
is readable but is not independently addressable or relatable.

Several real review cases should be compared before deciding whether the missing form is a Claim,
Hypothesis, Question, Proposal, or a more general epistemic Work Item. It must preserve rejected and
unresolved interpretations without requiring one file per assertion.

## Reconstructed concept representation gap

The current Entity Model anatomy describes durable domain concepts through Data, Relations,
States, Operations, and Invariants. A reconstructed language concept may instead need an explicit
account of formation, static relationships, evaluation, semantic rules, and evidence, without
possessing a lifecycle or actor-authorized operations.

The Closure case also distinguishes an Entity's behaviors from both its structural Relations and
the actor- and state-oriented Operations in Entity Model v0. A behavior such as `apply` describes a
message the value understands and its semantic contract; occurrences of that message are not
durable relations known by the value. Atlas does not yet define a canonical Behaviors projection
for this form.

Mermaid diagrams can communicate a particular relationship model, but are authored illustrations
rather than projections of typed semantic facts. Canonical Entity Relations render inside Entity
detail but do not currently materialize as relations in the general Atlas map. Reconstruction
should determine whether language concepts need an Entity profile, a Concept model, or another
reusable semantic lens. It must not manufacture States or runtime Data merely to satisfy the
existing Entity tables.

## First pilot

The Wollok pilot reconstructs a bounded part of the language theory collaboratively, beginning
with Closure semantics. It is intended to test the reconstruction method and expose the forms Atlas
needs before an autonomous repository-import experience is designed.
