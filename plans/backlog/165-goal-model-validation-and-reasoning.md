# 165. Goal Model Validation and Reasoning

Status: backlog
Advances: ontahi.goal.semantic-observability

## Summary

Validate Goal Model v0 against Ontahí's candidate foundational goals and determine which
questions Atlas can already answer about intentional system evolution. This plan starts with
a conceptual source exercise and uses its findings to shape future query requirements.

## Research / Evidence

[Plan 147](../done/147-goal-model-v0.md) established `kind: goal` and the authored
`Advances:` relation. The [Goal model](../../atlas/items/spec-workstream-atlas/atlas-model/goal.md)
distinguishes outcomes from bounded interventions. Ontahí owns the candidate definitions and
their conceptual evaluation in `ontahi://plans/181-ontahi-primary-goals`.

[Plan 102](../current/102-workstream-atlas-implementation-evidence.md) owns delivery evidence.
[Plan 161](../current/161-ontology-map-and-plan-coverage.md) owns the ontology Map and coverage
lenses. Use their existing distinctions between intended scope and observed delivery.

## Proposed Form

Use v0 identifiers, source ownership and authored links as the baseline. For each pilot Goal,
draft its meaning, scope and what would count as progress in prose. Compare an enduring direction
with an achievable outcome and record any pressure for a distinct lifecycle. Treat principles as
decision guidance, requirements as obligations and hypotheses as testable claims during the
exercise. Promote a distinction into structured form only when a concrete query needs it.

Start with an Operation placement case. Follow a Goal to a Plan, the Items it shapes and the
delivery evidence. Trace backwards from an Item to the stated motivation. A runtime result
showing preserved behavior has a different evidentiary role from a PR that delivered a binding.
Record whose judgment connects each result to the Goal and which assumptions remain open.

## Execution Slices

- [x] Draft pilot Goal records using v0 and manually trace at least two cases using existing
  links and repository-owned sources. Record which answers are explicit, derived or unavailable.
- [ ] Compare the answers with the use cases below. Propose the smallest additions justified by
  recurring gaps, starting with source conventions and read-only query requirements.
- [ ] Decide whether the findings warrant a separate reasoning plan once the source exercise
  establishes the necessary inputs and evidence.

## Reasoning Use Cases

1. **Understand the model.** Why does this abstraction exist? Which Goal and capability justify
   it, and what would be lost if it were removed?
2. **Understand current work.** Which Goals do active Plans explicitly advance? Where do several
   Plans address the same motivation, and where might missing links account for apparent gaps?
3. **Evaluate a decision.** Which Goals does a proposed placement change advance or put in
   tension? Which guarantees constrain the choice and what evidence supports the trade-off?
4. **Evaluate progress.** Which contributions are proposed, delivered or tested? What evidence
   supports or challenges the claim, and what remains uncertain?
5. **Discover future work.** Which experiment could resolve an uncertainty? Could a simpler
   intervention serve the same Goal?

## Conceptual Pilot

Ontahí owns both pilot records in v0 source form. Their status is `shaping`.

### Local snapshot verification

Atlas's snapshot builder imported the actual pilot Markdown files with source `ontahi` and
projected the following links:

| Source | Relation | Target |
| --- | --- | --- |
| Ontahí | `contains` | Both pilot Goals |
| Runtime Protocol and Data Graph Execution Routing | `shaped-by` | Plan 142h |
| Plan 142h | `advances` | Execution Independence |
| Semantic Observability | `shaped-by` | Plan 181 |
| Runtime Capability Model | `shaped-by` | Plan 100i |

The Semantic Observability link comes from `relatedPlans` and connects the Goal's definition
to the research that shapes it. This baseline preceded the Plan 165 `Advances:` declaration.
This check used a local subset of the federated source files.

### Execution Independence

- **Goal `ontahi.goal.execution-independence`** (`ontahi://atlas/goals/execution-independence`).
  Preserve an Operation's declared
  behavior and guarantees when its evaluator moves between eligible placements. Progress can
  be demonstrated for a particular Operation and pair of placements.
- **Available today.** From the Runtime Protocol or Data Graph Execution Routing Item, Atlas
  can follow authored Plan references to
  `ontahi://plans/142h-distributed-execution-topologies`. The Plan describes why evaluation
  placement and graph authority need separate treatment and identifies an open portable
  Operation proof. `ontahi://plans/179-browser-local-operation-runtime` gives a narrower
  comparison to investigate: the same journal model and Operation on browser and Node with
  in-memory storage. That scope does not establish durability, trusted server authority or
  distributed atomicity.
- **Relationship gap.** Plan 142h now declares `Advances: ontahi.goal.execution-independence`.
  The Item-to-Plan-to-Goal traversal explains one motivation for the research. The rationale
  behind an individual Item or placement decision, including the guarantees prioritized,
  still lives in prose.
- **Evidence gap.** The cited research Plan leaves its distributed proof open. Record a paired
  execution under named placements, with the same inputs, expected results and effects, the
  required authority and transaction capabilities, and the outcome when a placement lacks a
  required capability. Link the comparison to the exact Operation and contract revision. A
  browser/Node result would count only within its tested scope.

### Semantic Observability

- **Goal `ontahi.goal.semantic-observability`** (`ontahi://atlas/goals/semantic-observability`).
  Let an observer interpret runtime
  behavior in the system's own terms and recover the technical signals behind that
  interpretation. Progress can be demonstrated by explaining a particular execution.
- **Available today.** The Runtime Observability Item names progress, timing, failure and
  resource signals. Its authored `supports` links reach Runtime Data Reflection and Durable
  Operation. A separate path from Runtime Capability Model reaches
  `ontahi://plans/100i-ontahi-observability-adapter-boundary`, whose closure records delivery
  and verification of the vendor-neutral telemetry boundary. Its historical `Advances goal:`
  line names Ontahi Independently Usable. The v0 snapshot reads `Advances:` and checks for
  `kind: goal`. The historical line and the legacy exemplar's `kind: concept` plus `typeOf`
  therefore do not supply a v0 `advances` edge.
- **Relationship gap.** The adapter extraction documents provider independence. Its closure
  gives evidence of delivery, with limited bearing on whether an observer can explain a
  particular execution. Record any contribution to Semantic Observability as a scoped author
  judgment. Use an explicit `Advances:` edge on a future observability proof Plan when that
  Goal is its declared intent.
- **Evidence gap.** Capture a failed or retried execution with its named Operation, execution
  and attempt identities, placement when available, raw signal references and final observed
  outcome. The observer should be able to distinguish a retry from successful recovery.
  Attach that evidence to the claim about legibility. The cited adapter verification alone
  leaves that claim open.

### Ontahí test and example evidence

On 2026-12-14, four focused suites passed against the local Ontahí checkout (15 tests total).
The Journal example and browser runtime tests were present as untracked local sources at the
time of review. These results describe the checkout tested. A source revision and durable
test-run record are still needed for federated evidence.

#### Execution Independence

- `examples/gratitude-journal/src/journal-parity.test.ts` (1 test). The same scenario produces
  identical results through the Node and portable browser evaluators in Vitest. It checks the
  ordered gratitude entries, Ref lookup counts, one reported mutation, scope isolation, and
  rejection of blank, malformed and missing inputs. This supplies paired execution evidence
  for the in-memory scenario. A real browser placement, remote graph authority, and guarantees
  under transactional or distributed failure remain outside that comparison.
- `packages/runtime-browser/src/application.test.ts` (1 test). The browser application
  resolves an existing participant, increments it and hydrates the value in a fresh application
  instance. This is evidence for local persistence across instances of one runtime. A
  cross-placement handoff and concurrent updates still need their own checks.
- `examples/gratitude-journal` ran in headless Chromium 145.0.7632.6 against local Vite
  on 2026-12-14 in a fresh browser context. With the date fixed to the Node scenario's
  2026-12-11, the journal started empty. Submitting the same two texts through the form
  produced the same ordered entries as the Node test. Whitespace-only input showed a
  validation error and left the entries unchanged. Reloading preserved both entries in
  the browser's IndexedDB-backed journal. The run captured no page exceptions or Fetch,
  XHR or non-GET requests. The Node/browser-scope Vitest parity test passed again in the
  same checkout.

The shared observable behavior is creating and appending ordered entries for one date and
rejecting blank text. This shows that the same Journal Operations can preserve those
outcomes across the tested Node evaluator and a real browser placement. The checkout's Node
scenario uses in-memory storage. Reload persistence is browser-specific evidence, while Ref
lookup counts, mutation counts, scope isolation and malformed or missing input checks were
asserted in Vitest. A live move of state or an in-flight execution, remote graph authority,
and equivalent transaction or recovery guarantees remain open.

#### Semantic Observability

- `packages/core/src/runtime/server/tasks/task-run-observation.test.ts` (4 tests). An observer
  sees a named Task and run progress to a terminal result across runtimes sharing a storage
  projection. Separate cases assert a typed terminal failure, the appearance and resolution
  of a pending interaction, and explicit failure when observation is unsupported. This is
  direct evidence that the Task projection exposes semantic lifecycle information.
- `packages/opentelemetry/src/opentelemetry.test.ts` (9 tests). The suite checks namespaced
  attributes, sanitization, success and typed failure annotations, and behavior without a
  registered SDK. These assertions establish adapter mapping and fallback behavior. They
  leave export and correlation with the Task observation stream unverified.
#### Retry correlation experiment

On 2026-12-14, a temporary Vitest harness ran `Pilot.summarize` through the existing
Operation runner with two allowed attempts. Attempt 1 returned the typed failure
`temporary`. Attempt 2 returned `{ summary: 'ready' }`. The harness captured ordinals 1
and 2 and distinct attempt IDs from the semantic execution context. The final invocation
returned `{ success: true, data: { summary: 'ready' } }`.

The harness used the existing OpenTelemetry attribute and outcome mapping with an in-memory
span recorder at the telemetry adapter boundary. It observed exactly one span named
`Pilot.summarize`, with `ontahi.scope=Pilot.summarize`, `ontahi.runtime=operation` and
`ontahi.outcome=success`. The harness binds the attempts and span to the same call.
The emitted attributes identify the Operation scope and final outcome. They carry no
attempt IDs, handled failure or placement, so the span by itself cannot distinguish this
recovery from first-attempt success or identify the attempts after export.

The harness passed, as did the 34 existing tests in the Operation runner and Domain
Operation suites.

#### Exported OTLP trace

On 2026-12-14, a separate temporary Vitest harness repeated the same scenario with
Ontahí's OpenTelemetry adapter, the Node tracer provider (SDK 2.1.0), and the
OTLP/HTTP trace exporter (0.205.0). A loopback-only receiver accepted one JSON POST to
`/v1/traces`. The assertion passed after flushing the SDK.

The exported payload contained one `Pilot.summarize` span with trace and span IDs,
start and end timestamps, and `ontahi.scope`, `ontahi.runtime=operation` and
`ontahi.outcome=success`. From that payload a reader can identify the Operation, its
overall duration and its terminal success classification. The span had no events or
links and carried neither the returned `{ summary: 'ready' }` nor the intermediate
`temporary` failure.

The harness recorded the active trace and span IDs inside both attempts. Both matched
the exported span, while the attempt IDs differed. This demonstrates a join when
attempt context is captured separately. From the exported trace alone a reader
cannot distinguish first-attempt success from recovery after a retry, count or order
attempts, or identify their placement. The runtime would need to emit those
distinctions as trace evidence before Atlas could reconstruct the recovery from
the payload. The receiver verified wire delivery locally. This experiment did not
test ingestion or querying in a collector or observability backend.

#### Minimal proposal for retry evidence

Keep the existing Operation span as the invocation boundary. Use its scope to identify
the Operation, its trace and span IDs to group the evidence, and its outcome to classify
the invocation's terminal result. Propose one completion event on that span for each
finished attempt, including the first. The event carries the existing attempt ID, ordinal,
and outcome (`success` or `failure` for this pilot). A failed attempt also carries its
typed failure reason and the retry decision (`retry` or `stop`) once known. These are
proposed semantics. Attribute names remain open. An authoritative placement identifier can
be added when the runtime has one and placement is needed to explain the run.

For `Pilot.summarize`, the exported sequence would read:

1. Attempt 1, ID A, failed with `temporary`, with a decision to retry.
2. Attempt 2, ID B, succeeded.
3. The parent Operation span ended with `ontahi.outcome=success`.

Recovery follows from observing the prior failure, the later successful attempt and the
terminal success together. A retry decision alone records intent to retry. A missing event
leaves the history incomplete. The proposal needs only a typed failure code and a result
classification. Business payloads and raw exception details stay out of the pilot trace.

| Representation | What the exported trace can answer | Cost and limits |
| --- | --- | --- |
| Completion event on the Operation span | Which attempts finished, in what order, why one failed, whether retry was selected and whether the invocation recovered. | One timestamp per attempt. A collector or backend must retain and expose span events. |
| Child span per attempt | The same facts when the child carries the same attempt fields, plus elapsed time per attempt and a parent for downstream spans attributable to that attempt. | More spans and explicit propagation of the active attempt span. Useful when timing or causal attribution is part of the question. |

Start with events for the pilot. Revisit child spans when a concrete question requires
attempt duration or attribution of downstream work. Verify using exported OTLP alone:
first-attempt success, failure followed by recovery, and retry exhaustion should yield
distinct histories. An incomplete trace should remain inconclusive. This records a
proposal for future Ontahí work.

#### Attempt event pilot results

On 2026-12-14, a temporary Ontahí Vitest harness ran `Pilot.summarize` with the existing
Operation runner, a two-attempt budget and `temporary` as the retryable reason. It attached
one experimental `ontahi.attempt.completed` event to the active Operation span per attempt.
The real OTLP/HTTP exporter sent the spans to a loopback receiver. The assertions read the
received JSON after flushing the SDK.

| Case | History reconstructed from exported events | Operation outcome |
| --- | --- | --- |
| First-attempt success | Attempt 1 succeeded. | `success` |
| Recovery | Attempt 1 failed with `temporary` and a retry decision. Attempt 2 succeeded. | `success` |
| Exhaustion | Attempt 1 failed with `temporary` and a retry decision. Attempt 2 failed with the same reason and a stop decision. | `failure` |

Each event carried the runtime's attempt ID and ordinal. The test asserted distinct IDs
within each span and reconstructed all three histories from the exported payload alone.
The harness supplied the outcome and retry decision from the controlled scenario and
its known budget. This verifies that the event representation survives export and is
sufficient for these cases. Production instrumentation would need to record the runner's
actual decision after evaluating retry policy. Placement, cancellation, incomplete traces,
and collector or backend behavior remain untested. The temporary harness was removed
after the run. The result is local experimental evidence for Semantic Observability,
with no production runtime change.

#### Atlas evidence links

| Role | Pilot record | Relationship in Atlas today |
| --- | --- | --- |
| Goal | `ontahi://atlas/goals/semantic-observability` | Defines why it matters to reconstruct a retry from runtime evidence. Its `shaped-by` link to Ontahí Plan 181 records research on the Goal's definition. |
| Pilot Plan | This Plan 165 | Declares `Advances:` toward Semantic Observability through evaluation of the proposed evidence. |
| Model Item | `ontahi://atlas/model/operation-execution-resilience` | Owns the distinction between an invocation and its attempts and describes the retry policy. It declares Ontahí Plan 162 in `relatedPlans`. It is the existing concept the pilot exercises. `Pilot.summarize` is a test Operation, with no separate Item. |
| Evidence | [OTLP Retry Pilot Results](../../atlas/items/spec-workstream-atlas/implementation-evidence/otlp-retry-pilot.md) | An addressable documentary artifact linked to the Plan and the resilience Item. A stable source revision and raw run artifact are still missing. |

The pilot asks whether Atlas can explain which behavior was tested, why it matters to the
Goal, and what the result supports. The run supports the proposed event representation
under the controlled scenario. It leaves production emission and durable recovery open.
The link from the resilience Item to the Goal is a rationale stated in this Plan.
Plan 162's existing Item relationship records the work on resilience itself.

For the other Goal, Plan 142h's `advances` edge records placement intent. The
[Gratitude Journal result](../../atlas/items/spec-workstream-atlas/implementation-evidence/gratitude-journal-placement-pilot.md)
records the narrower placement claim and its provenance limits.

Live trace lookup from Atlas is a separate product idea. This pilot uses a bounded test
result as evidence, with the trace captured by the test harness.

#### Goal v0 traversal

The local snapshot built from both repositories projects this path:

```text
Semantic Observability ← advances — Plan 165 ← shaped-by — OTLP Retry Pilot Results
                                                                  │
                                                               supports
                                                                  ↓
                                                    Operation Execution Resilience
```

From the Goal, follow the incoming `advances` edge to the Plan and the incoming
`shaped-by` edge to the artifact. The latter comes from the artifact's `relatedPlans`.
Its `supports` edge reaches the Ontahí Item. These existing relations encode intent,
the work that shaped the artifact, and its association with the Item. The artifact text
explains the test claim and its limits. This check covers the local Markdown projection.

### Emergent goals and non-linear evolution

Work can start from an idea, concept, problem, observation, experiment, implementation,
Plan or Goal. Explicit Goals are optional. A Plan can advance several Goals and can
acquire Goal links after the work begins. Execution Independence emerged from work on
runtimes and placements. System Integrity became clearer through Unit of Work,
consistency and durable operation work.

Evaluate both directions of reasoning. From an explicit Goal, look for Plans or
experiments that could advance it. From prior decisions, Items and evidence, propose
implicit motivations as hypotheses with sources and counterexamples. Keep retrospective
interpretation distinct from declared intent. Ask what work reveals a missing Goal,
where actual work diverges from stated priorities, and which observations should refine,
challenge, replace or retire an existing Goal.

A narrower Goal may refine an enduring direction. For example, a candidate objective
under Semantic Independence could be to demonstrate equivalent results from two
independent interpreters for one declared Selection. A Plan would specify the intervention
to demonstrate that outcome. One narrower Goal may contribute to multiple broader Goals,
so a tree can be useful as a navigation view while the underlying relationships may form
a graph. Test what `refines` would mean beside `supports`, and whether the history of
these assertions can be represented by existing knowledge and evolution records. Keep
hierarchy and relationship semantics open until real cases expose the differences.

### Reverse pilot — inferring Execution Independence

The reverse pilot started from runtime and placement Plans. It examined their recorded
decisions and results before comparing the inferred motivation with the Goal's current
definition.

| Starting point | What the source establishes | What it suggests about the Goal |
| --- | --- | --- |
| `ontahi://plans/146-ontahi-runtime-protocol` | The closure records one versioned dispatcher exposed through Express and Next.js, with distinct request-family semantics. | A semantic contract can survive a change of host projection. This supports the motivation indirectly. Both projections can still use the same evaluator. |
| `ontahi://plans/154-semantic-program-kernel-and-distributed-evaluation` | The research thesis proposes producing values through local or remote capabilities with authority, consistency and lifecycle guarantees explicit at each evaluation boundary. | The desired freedom concerns where evaluation happens and which guarantees must travel with it. This is design rationale. |
| `ontahi://plans/142h-distributed-execution-topologies` | The design distinguishes invocation admission, implementation availability, evaluator placement and graph authority. Its distributed portability proof remains open. | Independence is conditional on eligibility. An authority-bound Operation is a counterexample to unrestricted movement, and remote invocation alone says nothing about where the evaluator ran. |
| `ontahi://plans/179-browser-local-operation-runtime` | The Journal exercises the same immediate Operation declarations in Node and the browser evaluator. The local Chromium and Node comparison above corroborates ordered writes and blank-input rejection. | This is direct behavioral evidence for a narrow contract across placements. Browser reload persistence, distributed authority, transactions and durable continuation require separate comparisons. |

The local v0 snapshot projected Runtime Protocol as `shaped-by` both Plans 146 and
142h, Data Graph Execution Routing as `shaped-by` Plan 142h, and Semantic Program Kernel
as `shaped-by` Plan 154. Starting at Plan 146 and following the incoming Runtime
Protocol relationship leads to Plan 142h and its existing `advances` edge to
Execution Independence. In that baseline projection, Plan 179 was read from source
and did not appear in the graph.

**Retrospective hypothesis.** These decisions and experiments are consistent with a
shared aim of preserving declared Operation behavior across eligible evaluators. The
strongest evidence for that reading is the combination of explicit placement constraints
and the narrow cross-evaluator Journal result. The protocol work alone could also be
explained by transport interoperability or Semantic Independence. The current
`advances` edge confirms the declared interpretation of Plan 142h today. It does not
date the emergence of the Goal or establish what motivated every earlier decision.
Atlas v0 can recover the related work and the explicit declaration. The inference and its
counterexamples remain authored analysis in this Plan.

#### Journal evidence traversal

The local v0 projection now exposes this path:

```text
Execution Independence ← advances — Plan 179 ← shaped-by — Gratitude Journal Placement Pilot Results
```

The artifact also projects `supports` toward Unit Of Work and `shaped-by` toward
Plan 165. Plan 179's `Advances:` declaration was added retrospectively. It expresses
how the work contributes to the Goal today. The demonstrated result is narrower:
the Journal preserved ordered entries and blank-input rejection in the tested Node
and Chromium placements. The other Vitest assertions and browser-only persistence
are recorded separately in the artifact. The path reaches a documentary result.
A pinned source revision and raw run record would provide stronger provenance.

### Pilot closure

The two source pilots are complete. Goal Model v0 gives an enduring Goal a stable identity
and lets a Plan declare its contribution with `Advances:`. Existing `shaped-by` and
`supports` edges make the documentary results and related Items navigable from the Goal
in the local snapshot. The Plan records why each connection matters and how far the result
supports the claim.

| Goal | Verified path through v0 | Strength and limit of the evidence |
| --- | --- | --- |
| Execution Independence | Goal ← Plan 179 ← Journal result, which supports Unit Of Work | Node and Chromium preserved ordering and blank-input rejection in the tested scenario. Browser persistence was observed separately. Distributed authority and live migration remain open. |
| Semantic Observability | Goal ← Plan 165 ← OTLP result, which supports Operation Execution Resilience | A temporary harness emitted events that made three retry histories distinguishable in exported OTLP. The production runner's emission of actual retry decisions remains unverified. |

The artifacts preserve the local observations in addressable form. Stronger evidence would
link a specific claim to a source revision, reproducible procedure and observed run or raw
output. The meaning of `supports` alone is too broad to establish which claim was tested and
under which conditions. A missing edge establishes only the absence of a declaration in the
projection.

Retrospective discovery works as a source-backed human or agent workflow today. The Plan 179
link records the interpretation adopted after the work began. The hypothesis, alternative
explanations and time of adoption remain in prose. An open modeling question is how to
query the provenance and evolution of an inferred Goal while preserving the distinction
between a proposal and confirmed intent.

Goal refinement also remains open. A narrower Goal may clarify what progress means for one
or more broader Goals. Test typed relationships against real examples before deciding whether
a tree should be a navigation lens and how it would coexist with multiple parents or other
contributions. Both readings of Experimental and Intentional Evolution remain open.

The [Atlas Usage Guide](../../atlas/items/spec-workstream-atlas/operating-practice/usage-guide.md)
captures the practice validated here. This closes the local source pilot. The remaining
Plan slices concern broader reasoning requirements and whether those warrant separate work.

## Verification

For each pilot answer, cite the source and distinguish declared intention, observed delivery and
evaluation of the outcome. Include an example where available evidence leaves the question open.
Keep both interpretations of Experimental and Intentional Evolution available in the pilot.

## Non-Goals

Schema changes, new UI, automated planning, mandatory metrics and a general Goal hierarchy.
