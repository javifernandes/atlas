---
id: spec-workstream-atlas.implementation-evidence.gratitude-journal-placement-pilot
kind: artifact
title: Gratitude Journal Placement Pilot Results
parent: spec-workstream-atlas.implementation-evidence
status: shaping
horizon: now
supports:
  - ontahi.model.unit-of-work
relatedPlans:
  - ontahi://plans/179-browser-local-operation-runtime
  - plans/backlog/165-goal-model-validation-and-reasoning.md
---

On 2026-12-14, the local Gratitude Journal parity test passed. It ran the same
scenario through Node and the portable browser evaluator in Vitest and asserted
ordered data, Ref lookup counts, scope isolation, mutation reporting and input
rejections.

An independent check used Chromium 145.0.7632.6 with a fresh browser context on local
Vite. With the Node scenario's date and inputs, the UI showed both entries in the
same order and rejected whitespace without changing them. Reloading preserved the
entries in the browser-backed store. No Fetch, XHR or non-GET requests were recorded.

The shared outcomes support a narrow cross-evaluator claim. Reload persistence was
observed only in Chromium. The detailed Ref and scope assertions came from Vitest.
State migration, in-flight handoff, remote authority and distributed transaction or
recovery guarantees remain outside this comparison.

The link to Execution Independence is a retrospective interpretation of the work.
This artifact records the observed local results. It has no pinned source revision
or attached raw run log.
