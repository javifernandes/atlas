---
id: spec-workstream-atlas.implementation-evidence.otlp-retry-pilot
kind: artifact
title: OTLP Retry Pilot Results
parent: spec-workstream-atlas.implementation-evidence
status: shaping
horizon: now
supports:
  - ontahi.model.operation-execution-resilience
relatedPlans:
  - plans/backlog/165-goal-model-validation-and-reasoning.md
---

This record summarizes the local Ontahí Vitest pilot of 2026-12-14. A temporary harness
ran `Pilot.summarize` with a two-attempt budget and sent spans through the real OTLP/HTTP
exporter to a loopback receiver. The test passed after reconstructing these histories
from the received payload:

| Case | Exported attempts in order | Terminal outcome |
| --- | --- | --- |
| Initial success | 1 succeeded | Success |
| Recovery | 1 failed with `temporary` and retry, 2 succeeded | Success |
| Exhaustion | 1 failed with `temporary` and retry, 2 failed with `temporary` and stop | Failure |

The runner supplied attempt identities. The harness supplied the events and the retry
decisions for the controlled scenario. The result supports the proposed event representation
for Operation Execution Resilience. Production emission and durable recovery remain open.
This is a documentary artifact of the recorded result. The raw OTLP payload and temporary
harness are unavailable here, and the run has no pinned source revision.
