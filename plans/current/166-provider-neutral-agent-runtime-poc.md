# 166. Provider-Neutral Agent Runtime POC

Status: current

Definition level: shaping

Depends on: `ontahi://plans/182-provider-neutral-agent-runs-and-monitoring`

## Summary

Prove that Atlas can start and observe one bounded remote agent turn while keeping the Atlas product
independent from OpenAI Agents API. Exercise a small `AgentRuntime` boundary and the first
OpenAI-hosted adapter, then use that consumer evidence to shape Ontahí's provider-neutral Agent Run
and monitoring capability. Atlas owns how agent work relates to Plans, Sessions, approvals,
artifacts, boards, Pull Requests, checks, and evidence.

The first slice is an executable integration seam, not yet the `Implement with an agent` product
experience. It should make one harmless hosted run, report its terminal outcome and usage, and
expose provider identities only as adapter evidence.

## Context

Plan 141 proved a bounded read-only Plan assistant and explicitly excluded shell execution,
resumable autonomous loops, and durable conversation memory. Plans 124–126 established Atlas
Sessions as user-owned operational memory and deterministic Pull Request routing, while Plan 158
separated provider configuration and secret material from semantic Operations.

OpenAI Agents API now provides an application-facing managed harness with durable sessions,
asynchronous turns, streamed events, approvals, and OpenAI-hosted environments. It is a useful
first runtime because Atlas can explore the product workflow without operating sandbox
infrastructure. It must remain an adapter: Atlas should be able to add another hosted or
self-managed agent stack without renaming its durable concepts or changing the Plan experience.

Ontahí Plan 182 now owns the reusable Agent Run and monitoring investigation. The POC code remains
in Atlas until post-terminal usage, continuation or action-required, recovery, and a second runtime
comparison reveal a contract worth extracting. Atlas does not copy the framework plan or make its
application-specific Agent Run item authoritative for Ontahí.

The immediate risk is premature modeling. A provider session is not automatically an Atlas
Session, every streamed token is not durable Atlas activity, and a completed turn does not prove
that its tool calls succeeded. The POC should preserve those distinctions and collect evidence
before adding persistence or UI.

## Research / Evidence

1. OpenAI Agents API creates durable agent sessions and asynchronous turns, and supports event
   streams plus webhooks for lifecycle observation.
2. OpenAI-hosted environments remove the first-slice burden of provisioning and reconnecting a
   self-hosted executor.
3. Root-turn completion, failure, and cancellation are stronger terminal signals than an idle
   session or a closed stream.
4. Atlas already has Execution Streams, model connections, typed Operations, and provider-neutral
   resource evidence; the POC should relate to these rather than duplicate them.
5. The current Pro subscription provides a monthly API credit grant, allowing a bounded hosted
   experiment without establishing Atlas billing semantics yet.
6. A runtime client can issue concurrent session requests. Hosted workspace and conversation
   isolation need separate provider evidence.

## Scope

1. Exercise provider-neutral request, run reference, lifecycle event, terminal outcome, and usage
   shapes as consumer evidence for Ontahí Plan 182.
2. Define an `AgentRuntime` interface for starting one bounded run.
3. Implement an OpenAI Agents API adapter using an OpenAI-hosted environment.
4. Normalize only lifecycle facts required by Atlas; retain provider IDs as opaque evidence.
5. Add deterministic adapter tests and an opt-in smoke path for one real API run.
6. Record discoveries that affect Atlas's later Plan/Session/Interaction experience and feed
   reusable runtime discoveries back to Ontahí Plan 182.
7. Preserve the distinction between runtime adapter, agent definition, provider session, turn, and
   Atlas Agent Run so concurrency never shares context accidentally.

## Non-Goals

1. No `Implement with an agent` button or production UI.
2. No PostgreSQL persistence, webhook ingress, recovery daemon, or background scheduler.
3. No repository checkout, GitHub credentials, branch creation, Pull Request creation, or CI
   monitoring.
4. No arbitrary Atlas tools, MCP servers, computer use, approvals, steering, subagents, or
   follow-up turns.
5. No reuse claim for ChatGPT Dots or Codex Cloud environments configured through their product UI.
6. No final decision that Agent Run is an Ontahí Entity, Operation, Task, Interaction, or Resource.
7. No Workspace BYOK integration or user-visible billing controls in this slice.

## Proposed Form

```text
Atlas Plan / future Interaction
          |
          v
   AgentWorkRequest
          |
          v
     AgentRuntime ---------------- provider-neutral boundary
          |
          +-- OpenAIAgentsRuntime (first adapter)
          +-- another hosted runtime (future)
          +-- self-managed runtime (future)
          |
          v
 AgentRunRef + normalized lifecycle events + terminal outcome
```

Initial TypeScript boundary:

```ts
type AgentRuntime = {
  start(request: AgentWorkRequest): Promise<AgentRun>;
};

type AgentWorkRequest = {
  instructions: string;
  task: string;
  metadata?: Readonly<Record<string, string>>;
};

type AgentRun = {
  ref: AgentRunRef;
  events: readonly AgentRunEvent[];
  outcome: AgentRunOutcome;
};
```

The returned event list is acceptable for one bounded POC turn. A later runtime may expose a live
subscription separately; this plan should not force replayable streaming into the first contract.

`AgentRuntime` is a reusable adapter and may start several isolated runs concurrently. Each
delegation receives its own provider session locator unless Atlas explicitly continues an existing
run. Reusing an agent definition shares configuration such as model, instructions, and tools; it
does not share conversation context.

Input to a running delegation has three distinct intents: **queue** records input for a later turn,
**steer** intentionally modifies the active provider turn, and **fork** starts isolated work in a
new run and provider session. Atlas should default delayed answers and ordinary follow-ups to
`queue`; a reply arriving hours or days later must not steer unrelated active work accidentally.

## Execution Slices

### Slice 1 — runtime boundary and deterministic adapter

- [x] Define the minimal provider-neutral runtime contract.
- [x] Add an OpenAI adapter behind injected client/transport behavior.
- [x] Normalize created, running, output, action-required, completed, failed, and cancelled facts.
- [x] Prove that idle or stream closure alone never produces a successful outcome.
- [x] Keep provider session, turn, item, and event IDs opaque.

### Slice 2 — opt-in hosted smoke proof

- [x] Add an explicit local command that requires `OPENAI_API_KEY` and never runs in default tests.
- [x] Start one harmless OpenAI-hosted turn with bounded instructions.
- [x] Report session/turn identity, terminal status, output, and available usage without printing
      credentials or complete internal traces.
- [x] Record actual outcome observations in this plan without committing secrets; cost and latency
      remain follow-up evidence because the first stream supplied no terminal usage values or local
      timing measurement.

### Slice 3 — shape the Atlas product vertical

- [ ] Decide the smallest durable run record needed for recovery and board projection.
- [ ] Decide how a run is launched from an Atlas Session without equating the two identities.
- [ ] Shape the first `Implement with an agent` Interaction and its approval boundary.
- [x] Prove overlapping starts on one adapter use separate create requests and keep session IDs,
      root turns, events and outputs independent with an injected client.
- [x] Verify distinct hosted sessions and root turns plus workspace isolation through concurrent
      peer-file checks against the provider.
- [ ] Verify independent conversation context separately from session and workspace identity.
- [ ] Define Atlas input intent (`queue`, explicit `steer`, or `fork`) and make delayed participant
      answers default to `queue`.
- [ ] Define conservative workspace admission and repository concurrency keys before allowing two
      agents to mutate the same checkout, branch, or Pull Request.
- [x] Create and reference Ontahí Plan 182 for the provider-neutral Agent Run and monitoring need.
- [ ] Move or reimplement the runtime seam in Ontahí only after its cross-runtime contract is
      evidenced; keep Atlas-specific launch, board, Pull Request and acceptance behavior here.

### Slice 4 — first durable semantic change proposal

- [x] Expose one authorized `AtlasWorkspace.proposeItemChange` bridge Operation with the Item as its
      durable Task subject.
- [x] Reuse Ontahí Task Run storage for queued, running, and terminal lifecycle instead of adding
      an Atlas-specific Agent Run table.
- [x] Keep provider session and turn IDs inside the terminal normalized result as opaque evidence.
- [x] Compose the OpenAI Agents adapter from server-only environment configuration with a bounded
      per-session spend limit.
- [x] Bound the provider task with the selected Item source, optional selection, and instruction while treating Item
      Markdown as untrusted context.
- [ ] Replace the in-process Task Runtime with a recoverable worker before claiming execution
      survives host termination.
- [x] Add the first Item-local `Propose change` control with a structured, side-by-side review
      preview and live status projection for the run launched in the current client.
- [x] Replace raw document comparison with a compact inline review diff, persistent run status,
      and a closable/reopenable progress surface.
- [ ] Stream meaningful provider events into durable Task progress instead of synthesizing activity
      labels in the client.

### Slice 5 — durable semantic review

- [x] Persist completed agent output as a Workspace-scoped `AtlasItemChangeProposal` with an
      explicit review lifecycle independent from its producing Task Run.
- [x] Preserve multiple ready proposals per Item so independently anchored suggestions remain
      reviewable instead of superseding one another.
- [x] Rehydrate pending review after navigation or reload and keep agent presence visible until the
      proposal is resolved.
- [x] Integrate `Current`, rich `Proposed`, rich side-by-side `Compare`, and `Raw` diff lenses into
      Item detail instead of using the launch modal as the review destination.
- [x] Add an authorized `Discard` transition that resolves the durable proposal without modifying
      source content.
- [ ] Introduce Changesets before enabling acceptance, conflict resolution, or publication.
- [ ] Introduce versioned Changesets before allowing a proposal to modify source or publish a PR.
- [ ] Rehydrate existing Item-subject Task Runs after navigation, reload, or another client launch.
- [x] Add a Workspace-level agent-work handle that keeps ready Proposals, pending publication,
      failures, and recent delivery outcomes reachable while navigating between Items.
- [ ] Project active Task Runs and their durable progress events into that Workspace-level surface;
      the first global handle intentionally exposes only already-persisted review and delivery work.
- [ ] Move agent credentials from the server-wide POC configuration to a governed Workspace Agent
      Connection.
- [x] Keep development frictionless while requiring an explicit Workspace ID allowlist in every
      non-development environment before a server-wide agent credential may be consumed.

### Slice 6 — contextual semantic suggestions

- [x] Replace the dominant text CTA and large launch modal with a discreet agent-idea affordance
      and a compact anchored composer.
- [x] Launch a suggestion directly from text selected in the rendered Item and preserve the
      selected passage in the bounded agent request.
- [x] Keep selection-launched work on the same durable Proposal lifecycle and rich review surface
      as whole-Item suggestions.
- [ ] Replace selected-text evidence with a versioned semantic anchor (base revision, rendered
      block identity, exact text, prefix/suffix context, and approximate position) before claiming
      selections can be safely rebased or resolved after source changes.
- [x] Introduce durable Item, rendered-block, and text-range anchor shapes with exact-text evidence
      for selections; safe rebasing still requires prefix/suffix and position evidence.
- [x] Decorate rendered blocks with unresolved proposal counts, expose a block-local agent CTA, and
      show the aggregate unresolved count on the Item affordance.
- [ ] Project working, waiting, and failed runs onto their anchored fragments; current decorations
      represent persisted ready proposals only.
- [x] Add a compact Item proposal inbox with hover previews and open review in a large contextual
      modal; preserve the full-detail review as an explicit expand action.
- [ ] Add model-initiated suggestions only after the same anchored lifecycle can explain their
      scope, provenance, dismissal, and staleness.

## Verification

1. Runtime contract and tests contain no OpenAI-specific vocabulary outside the adapter.
2. Adapter tests cover successful, failed, cancelled, action-required, and prematurely closed
   lifecycles.
3. A completed root turn is required for success; session idle is not sufficient.
4. The real smoke path is opt-in and does not expose the API key.
5. Default `pnpm verify` remains deterministic and makes no paid external call.
6. The plan checkpoint and the smallest durable Agent Run item reflect discoveries before a PR.

## Decisions

1. Atlas owns the product workflow; OpenAI supplies the first execution adapter.
2. Begin with managed hosted execution to avoid premature environment-operation overhead.
3. Ontahí owns the generic runtime and monitoring model; Atlas keeps the POC as adoption evidence
   until the extraction boundary is demonstrated.
4. Keep Agent Run distinct from Atlas Session: one Session may launch several runs, and a provider
   session is only one runtime's continuation identity.
5. Do not store the full event firehose merely because the provider exposes it.
6. Agents API usage is API-platform usage and is governed independently from signed-in Codex use.
7. Treat runtime concurrency separately from repository concurrency: isolated hosted sessions may
   execute together, while Atlas must still serialize or isolate work that targets the same branch,
   Pull Request, deployment, or other mutable resource.
8. Reusing an agent definition shares configuration, not conversation context. Continuing context
   requires an explicit provider session locator owned by the Agent Run.
9. Ordinary participant replies queue behind an active root turn. Steering is an explicit control
   action because it changes work already in progress.
10. Reuse Ontahí Task Run as the first durable operational identity. Atlas Agent Run remains a
    product projection over that run plus opaque provider evidence, not a second job table.
11. The first bridge uses the in-process Task Runtime: it persists lifecycle and returns `queued`
    immediately, but it does not yet promise recovery after host termination.

## Open Questions

1. Is `AgentRun` durable operational state, semantic evidence, or both through separate projections?
2. Should follow-up steering continue one run, create a new turn in the same run, or create a child
   run connected to the original?
3. Which actions require an Atlas Interaction approval versus provider-native approval handling?
4. How should Atlas reconcile provider events after stream interruption without copying the full
   provider trace?
5. Should one Workspace Agent Connection reuse Workspace Model Connection secret infrastructure or
   remain a distinct purpose and capability?
6. What minimum evidence proves that a coding run actually satisfied its acceptance criteria?
7. Which workspace concurrency and cost budgets should admit, queue, or reject new Agent Runs, and
   which mutable resources require exclusive leases?

## Closure / Evolution

Not closed. The first checkpoint is the provider-neutral contract plus deterministic OpenAI adapter
tests. A real hosted smoke run may then shape the durable record and product Interaction.

### 2026-12-18 — provider-neutral boundary checkpoint

Atlas now has a small `AgentRuntime` contract and an `OpenAIAgentsRuntime` adapter using the official
SDK's managed session stream. The normalized result requires a terminal root-turn event, ignores
subagent completion for root outcome, preserves action-required separately, and does not mistake
session idle or stream closure for success. Provider session, turn, item, and event IDs remain
opaque references.

An opt-in `pnpm agent:smoke` command requires explicit model and API-key configuration, applies a
default 25-cent session spend limit, and performs one harmless hosted filesystem proof. Default
tests never call the paid API.

### 2026-12-18 — first OpenAI-hosted run

The opt-in smoke command completed successfully against Agents API using an existing API key. The
managed environment started, created `proof.txt`, read it back, and reported the exact expected
content, `atlas-agent-runtime-poc`. The normalized lifecycle observed session creation, running
transitions, three completed output parts, and one terminal root-turn completion with stable opaque
session and turn references.

The terminal stream event did not include usage in this run, so the POC correctly omitted usage
rather than inventing zeroes. A next observability slice should retrieve the completed Turn after
the stream terminates and record best-effort usage plus client-observed latency. Billing attribution
must also be checked in the linked API organization's Usage view because successful authentication
alone does not prove which organization or project supplied the credit.

### 2026-12-18 — framework/application ownership split

Ontahí Plan 182 now owns provider-neutral Agent Runs and monitoring, including correlation to Task
Runs, normalized lifecycle, attention, recovery, resource evidence, telemetry, and runtime adapter
capabilities. Atlas retains this plan as the consumer intervention: launch from a Plan or Session,
supervise work on an Atlas board, request decisions, connect Pull Requests and checks, and evaluate
application acceptance evidence. The Atlas POC remains intentionally local until the generic seam
survives richer OpenAI cases and one second runtime.

### 2026-12-18 — concurrency and input-intent checkpoint

The integration must not model one `AgentRuntime` instance as one exclusive agent. The adapter is
shared; each independent Agent Run starts an isolated provider session with its own context and
hosted environment. Parallel runs compete only through provider quotas, spend, and application
resources they deliberately share.

Within one provider session, only one root turn runs at a time. Input submitted while it is active
may steer that turn, so Atlas must preserve user intent rather than forward every reply directly.
Delayed Interaction answers and ordinary follow-ups queue by default; steering is explicit, while
independent work forks into a new Agent Run and provider session. Branches, Pull Requests,
deployments, and other mutable targets still need admission keys or isolated worktrees.

### Concurrent starts — adapter evidence and hosted check

The injected client in `src/atlas/agents/openai-agents-runtime.test.ts` holds the first stream
open after its output until the second run returns. Each request contains only its own task
and the shared definition. Both results retain their own session, root turn and exact event
sequence. The adapter already keeps these values local to each start.

Run `pnpm agent:smoke:concurrent` explicitly with `OPENAI_API_KEY` and `OPENAI_AGENT_MODEL`
in the task environment. This command loads no environment file and sets a 25-cent limit
per session (50 cents combined).
Each task writes a private random marker to its own file, checks for the peer file and reads
its own file. Acceptance requires two completed outcomes, distinct session and turn IDs and
exact marker replies. Latency is measured by the client. A reply is indirect evidence of
filesystem behavior and cannot establish provider scheduling or complete context isolation.

The initial preflight found both variables absent. A later preflight at `e0bebf7` found both
present. The concurrent smoke ran once. The external output filter could not validate the
report, so the pipeline exited with code 1. The CLI exit status was not captured separately.
No per-session evidence was recovered from that attempt.

A separately authorized invocation at `a6ec293` used the package script's Node entry point
once. The CLI exited with code 1 and the collector validated both JSON records. Both probes
reported `error` with null session IDs, turn IDs and observed markers. Client latencies were
26 ms and 5,029 ms. The report gives no cause and cannot establish whether either request
reached the provider, whether execution overlapped or what was spent. The hosted session,
workspace and conversation checks remain open.

After diagnostics were added, one invocation at `ec8cb09` exited with code 1. Both records
validated and reported `error` in the `network` category, with null session IDs, turn IDs
and observed markers. Client latencies were 24 ms and 5,031 ms. This category applies only
to this invocation. It does not identify the underlying cause, provider receipt, overlap or
actual spend. Hosted isolation remains unverified.

Before the final environment guard, a loopback API fixture exercised the command with two outstanding requests. It accepted
matching results and rejected duplicate session or turn IDs, swapped markers, unexpected
output and API errors. The fixture made no paid request. Queueing ordinary delayed input by default
and explicit steering remain separate future behaviors.

### Fresh Cloud task at `01bd00f`

An unauthenticated GET to the models endpoint returned HTTP 401 with valid TLS. This
established reachability for that GET alone. The locked SDK was absent from the read-only
cache. A frozen install with a temporary writable pnpm store restored it. All 42 focused
tests, formatting, typecheck and offline collector checks passed.

One authorized invocation launched two concurrent starts on the client with a 25-cent
limit per session and no retries. The CLI exited 1. The collector validated both records.

| Probe | Expected marker | Observed | Session ID | Root turn ID | Status | Category | Client latency |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | `80397c3a-b8c1-4ca5-9a5f-be3573c6957c` | null | null | null | error | network | 5,065 ms |
| 1 | `8cf315b6-dc0f-4977-8219-4ca57ede20c9` | null | null | null | error | network | 51 ms |

Neither record establishes that the provider received a request or that the hosted turns
overlapped. The marker and peer-file checks yielded no evidence for this fixture. Workspace
and conversation isolation remain unverified. The error category does not identify the
cause, and the configured limits do not establish actual spend.

### Local hosted concurrency proof

The same API key and `gpt-6-luna` first completed the existing single-session smoke locally,
isolating the earlier Cloud failures to that environment or network path. The first local
concurrent invocation then exposed a harness false negative: both sessions completed with distinct
session and root-turn IDs, but one agent emitted a progress message before returning its marker.
The smoke had compared the complete concatenated output to the marker even though the final output
line was exact.

The harness now accepts only an exact generated marker on the final non-empty line. It neither
prints nor searches arbitrary free-form output. A second and final local concurrent invocation
completed both runs with distinct session and root-turn IDs in 11,538 ms and 11,637 ms. Each run
returned its own exact marker and reported the peer file absent, providing provider evidence that
the two hosted workspaces were isolated while the turns overlapped. This does not by itself prove
complete conversation-context isolation, which remains a separate checkpoint.

### First durable semantic change proposal

`AtlasWorkspace.proposeItemChange` now launches as an Ontahí durable Operation with the selected Item
as Task subject. Invocation returns a queued Task Run immediately; the in-process Task Runtime
persists running and terminal snapshots through the existing in-memory or PostgreSQL Task Storage.
The terminal result retains the normalized provider, opaque session and turn IDs, status, and
structured proposal. No `atlas_agent_runs` table was introduced.

The server composes the OpenAI adapter when `OPENAI_API_KEY` and `ATLAS_AGENT_MODEL` exist (while
accepting the earlier `OPENAI_AGENT_MODEL` alias) and applies `ATLAS_AGENT_MAX_SPEND_CENTS`,
defaulting to 25 cents. The Operation authorizes Workspace
owners and collaborators, verifies that the Item's Source is active in that Workspace, and supplies
the Item Markdown as explicitly untrusted context. This checkpoint establishes durable identity,
asynchronous launch, and reviewable content output—not recoverable execution, mutation,
continuation, repository checkout, Changesets, or Pull Request automation.

The Item detail header now exposes `Propose change` for authenticated Workspace views. An optional
selected passage plus bounded instruction launches the durable Operation and Ontahí's client hook observes queued,
running, waiting, failed, cancelled, and completed state without application-owned polling. The
surface shows current and proposed complete source side by side, but deliberately offers no Apply
action until versioned Changesets define the write, conflict, and PR boundary. It does not yet rehydrate an
older or separately launched Item run after reload; that monitoring query remains a later slice.
