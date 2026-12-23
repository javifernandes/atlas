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

One reusable runtime adapter may execute several Agent Runs concurrently. Each independent run owns
an isolated provider continuation locator; sharing an agent definition shares configuration, not
conversation history. Atlas must not reuse that locator across unrelated delegations.

The OpenAI adapter currently projects the provider session ID into `ref.runId` and the root
turn ID into `ref.turnId`. Neither identifies a durable Atlas record. Overlapping injected
streams verify that one adapter keeps each delegation's request, events and output separate.
After an inconclusive capture at `e0bebf7`, the hosted smoke at `a6ec293` returned two valid
records with status `error`. Neither supplied a session ID, root turn ID or observed marker.
At `ec8cb09` both probes reported `network` errors without IDs or observed markers.
The earlier errors remain unclassified.
In a fresh Cloud task at `01bd00f`, two concurrent client starts again returned `network`
errors (5,065 ms and 51 ms) without IDs or observed markers. A later local hosted proof started two
overlapping runs through one adapter and observed distinct session and root-turn IDs plus isolated
peer-file checks. One run's progress message also demonstrated that complete provider text is not
necessarily the command result; the bounded smoke accepts only an exact marker on the final line.
Independent conversation-context isolation remains a separate claim requiring its own evidence.

Input handling remains proposed. Ordinary follow-up and delayed Interaction answers
queue for a later turn, an explicit steer action may alter the active turn, and a fork creates a new
Agent Run with isolated context. Atlas separately governs contention over branches, Pull Requests,
deployments, and other mutable resources even when runtime sessions are isolated.

The first application vertical represents an Agent Run through an Ontahí Task Run whose subject is
an Atlas Item being revised. The durable Operation returns a queued run immediately and Task Storage
records its lifecycle. Its terminal result carries opaque provider session and turn references.
Atlas does not introduce a parallel Agent Run table. The current in-process Task Runtime persists
observation but is not yet a claim of recovery after host termination.

Atlas first projects this lifecycle inside Item detail: `Propose change` supplies an optional
selection and instruction, then reviews the structured complete-document proposal beside its base.
The proposal is review-only. Applying, grouping, reconciling, and publishing proposals belong to a
versioned Changeset boundary rather than directly to the Agent Run. That initial launch-local
projection established the runtime path but did not preserve unresolved review across clients.

Completed output is now promoted into a durable Workspace-scoped Item Change Proposal. The Agent
Run remains execution evidence; the Proposal owns unresolved review state and stays discoverable
after navigation or reload. Item detail presents the published and proposed shapes through rich
Current, Proposed, and Compare lenses, with raw diff as a secondary inspection tool. Discarding a
Proposal resolves review state without changing source. Acceptance remains intentionally absent
until a versioned Changeset can own base validation, conflicts, grouping, and publication.

Item review now begins contextually as well as globally. Selecting rendered Item text reveals a
small `Suggest` affordance and opens a compact composer carrying that passage into the same bounded
Agent Run and durable Proposal lifecycle. The selected string is currently request evidence, not a
durable semantic anchor. Persistent fragment decoration, stale-selection detection, rebasing, and
model-initiated suggestions require a later anchor that binds a base revision, rendered block,
exact text, surrounding context, and approximate position.

An Item may now retain several unresolved Proposals. Each Proposal records an `item`, `block`, or
`text_range` anchor, and a new Proposal no longer supersedes unrelated ready work. Item affordances
show the aggregate ready count; rendered Markdown blocks expose a local agent action and display
their own ready count. The proposal inbox orders work newest-first and permits direct selection;
bulk resolution remains a later Changeset concern.

The primary review transition preserves Item context. The global affordance opens a compact inbox
with proposal summaries and instruction previews; selecting one opens a large modal over the
current Item with rich Proposed and Compare views plus a raw diff. Full-detail review remains an
explicit expansion path for long documents and complex evidence rather than the default navigation.

Agent work also has a Workspace-level handle in the Atlas shell. It aggregates durable work that
survives Item navigation: ready Proposals, accepted changes awaiting or attempting publication,
recoverable failures, and recent external delivery outcomes. Entries return to their subject Item
or open the external delivery without turning the shell into a second lifecycle implementation.
The handle refreshes after semantic client transitions and when Atlas regains focus; it does not
poll the graph continuously. Active run narration is not yet global because the current launch
client owns that transient projection. Making working, waiting, questions, and provider progress
visible across navigation requires querying the persisted Ontahí Task Run and progress stream.

Rendered-block keys and exact selected text establish the first durable anchor evidence, but they
are not yet a safe rebase contract. Prefix, suffix, approximate source position, stale detection,
and recabling remain required before Atlas can reliably relocate a text range after source edits.

Server-wide agent credentials do not imply product-wide admission. Development permits agent work
in every Workspace for local iteration; every other environment defaults closed and requires the
Workspace ID in `ATLAS_AGENT_ENABLED_WORKSPACE_IDS`. Active owner or collaborator authority remains
an additional requirement. This deployment allowlist is a temporary guardrail, not the eventual
Workspace Agent Connection, BYOK, entitlement, quota, or provider-selection model.
