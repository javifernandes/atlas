# 167. Wollok Theory Reconstruction Pilot

Status: research

## Summary

Run a bounded, collaborative reconstruction of Wollok's language theory, beginning with
`wollok-ts` as the most complete and tested current implementation. The pilot should produce both
a useful, human-validated account of one semantic slice of Wollok and empirical knowledge about
how Theory Reconstruction works in practice.

The work is intentionally manual and iterative. A human and an AI collaborator inspect evidence,
form tentative semantic claims, review them, and record corrections. An autonomous repository
import agent, reconstruction wizard, native epistemic model, and broad Atlas product capability
remain possible later outcomes rather than deliverables of this plan.

## Context

AI-assisted engineering makes it increasingly practical to reconstruct a system's theory from
code, tests, documentation, history, observed behavior, and expert knowledge. The reconstruction
is not a direct transcription: observed behavior may be intentional language semantics, an
implementation choice, a compatibility constraint, a bug, or an unresolved ambiguity.

Atlas and Ontahí are poor first reconstruction subjects because their theories and implementations
are evolving while the reconstruction method itself is being shaped. That reflexivity may become a
valuable later experiment, but it introduces circular validation and makes early results difficult
to interpret.

Wollok provides a more stable object of study, a repository explicitly dedicated to the abstract
language, and several implementations that can eventually be contrasted. `wollok-ts` is the first
implementation source because it is current, broad, and well tested. `wollok-language` contains
the shared Wollok core library and sanity tests described by its maintainers as an executable form
of the language specification. The Java implementation may provide historical or alternative
evidence, while the ongoing Rust implementation may expose new interpretations and ambiguities.
Agreement among implementations strengthens an inference but does not establish intent:
implementations may share ancestry, tests, authors, documentation, or the same accidental
behavior.

The object of reconstruction is **the theory of Wollok as a language**, not the architecture of
`wollok-ts`. Implementations are evidence about that theory, not its semantic authority.

This plan also preserves Naur's distinction between a theory and its external representations.
The pilot can produce explicit, reviewable representations of parts of Wollok's theory; it should
not claim to capture all expert understanding or tacit knowledge.

## Research / Evidence

The initial evidence order is:

1. `wollok-ts` implementation, implementation-owned tests, and examples;
2. `wollok-language` core library and sanity tests relevant to the selected slice;
3. existing Wollok documentation and language examples relevant to the selected slice;
4. human review by people with semantic knowledge of Wollok;
5. the Java implementation as historical or contrasting evidence;
6. `wollok-rs` as an ongoing independent or partially independent interpretation;
7. repository history, issues, and discussions when intent remains ambiguous.

The order is methodological rather than authoritative. Starting with one implementation makes the
initial inference visible. Later sources should challenge and refine it instead of being blended
silently into an apparently certain synthesis.

### Initial source checkpoint — 2026-12-19

The first two sources were cloned as sibling repositories under `/Users/jfernandes/dev/wollok`:

| Source | Revision | Initial evidentiary role |
| --- | --- | --- |
| `https://github.com/uqbar-project/wollok-ts` | `a17a505a9f6502c4e68fd5f90de04780537fdd44` | Current TypeScript implementation, implementation tests, interpreter structure, and examples. |
| `https://github.com/uqbar-project/wollok-language` | `b23cbf08b38c56f8e1832504012c413eaf0eaec2` | Abstract language repository: Wollok core library plus sanity tests intentionally presented as an executable language specification. |

`wollok-ts` explicitly knows how to fetch `wollok-language` through `scripts/fetchLanguage.ts`,
and its sanity-test command runs tests under the fetched language tree. This makes
`wollok-language` more than incidental documentation, while still leaving distinct questions
about which rules are normative, conventional, historically compatible, or incompletely tested.

### Candidate semantic slice inventory

The initial inventory examined the shape of `wollok-language` sanity tests and core declarations
alongside `wollok-ts` parser, model, linker, interpreter, runtime model, native boundary, and tests.
It identifies investigation surfaces rather than semantic conclusions.

| Candidate slice | Visible language evidence | Main `wollok-ts` realization surfaces | First-pilot assessment |
| --- | --- | --- | --- |
| Closures and lexical capture | One concentrated closure sanity suite covers application, arguments, varargs, captured mutable variables, currying, arity failures, source rendering, and nested retention of `self`. `wollok.lang.Closure` supplies the shared language object. | Closure literals, `Frame` and `Context`, runtime objects, invocation, scope/linking, and native collection callbacks. | Best initial balance: bounded evidence with deep questions about capture, mutation, nested context, `self`, arity, and the boundary between closure semantics and library protocol. |
| Object identity and equality | `Object` documents identity and equality laws and defines `==`, `!=`, `===`, `!==`, and `equals`; focused number-identity tests and broader collection equality tests exercise specializations. | Object identity allocation, primitive native equality, overridden methods, collection implementations, and runtime representation. | Smaller apparent surface but a deceptive boundary: value-like primitives, reference identity, overridable equality, hashing/sets, and native representation can quickly become separate subproblems. A narrow `Object`-level slice remains viable. |
| Message lookup and single inheritance | Class sanity tests cover simple inheritance, overriding, abstract methods, initialization, template methods, and returned values. | Model lookup, linker resolution, runtime send/invoke, instantiation, inherited fields, and `super`. | Semantically central but already crosses compilation/linking and evaluation. Viable only if restricted to method selection in single class inheritance and explicit exclusions are enforced. |
| Mixins, linearization, and `super` | Eighteen mixin suites cover order, hierarchy, state, isolated and stacked mixins, override, class/mixin interaction, object literals, and failures. | Supertype linearization, linker targets, method lookup, runtime invocation, validation, and error behavior. | Excellent later stress test for reconstruction and contradiction handling; too broad and rule-dense for the first slice. |
| Variables, lexical scope, and mutation | Sanity cases cover object literals capturing outer variables, mutable state, references versus method calls, and closure mutation. | Linker scopes, contexts, frames, variable nodes, assignment, REPL contributions, and runtime locals. | Valuable but its natural boundary overlaps closures, object literals, fields, and linker behavior. Start through closures or a single object-literal case rather than as a standalone broad slice. |
| `null`, `void`, values, and evaluation results | Dedicated `null` and `void` sanity suites plus core objects distinguish a value from absence of a produced value. | `RuntimeValue`, expression execution, assignment, parameters, message sends, native calls, validation, and error wrapping. | Distinctive and important Wollok semantics, but the implementation test surface is large because absence propagates through nearly every evaluator. Strong later slice. |
| Exceptions and stack semantics | Core exception hierarchy, throw/catch behavior, assertion helpers, regression tests, and failure examples provide observable cases. | Wollok exception wrappers, TypeScript error conversion, stack sanitization, evaluation frames, and catch execution. | Useful for separating language behavior from host-runtime diagnostics. Needs a narrower question such as matching/propagation or language-visible stack traces. |
| Object construction and field initialization | Class and custom-object suites cover named arguments, properties, defaults, inherited fields, cross-initialization, and uninitialized values. | `New`, instantiation, singleton initialization, default-value resolution, named arguments, linking, and validation. | Good bounded family after choosing one construction form; all construction forms together are too large. |
| Primitive and collection behavior | Extensive sanity coverage exists for numbers, strings, booleans, ranges, dates, lists, sets, dictionaries, and collection protocols. | Wollok core library plus a substantial native implementation boundary. | High practical value but often library semantics rather than core language semantics. Better used after the pilot establishes how to classify the language/library/native boundary. |
| Test and describe execution | Testing sanity suites and the `wtest` runner expose `test`, `describe`, fixtures, and execution behavior. | Parser/model entities, test discovery, interpreter forks, and host test-runner integration. | Bounded but tool semantics rather than the most representative language-theory slice. Useful as a later comparison case. |

The inventory changes the initial preference expressed while shaping the plan. Message lookup and
inheritance are broader than their surface syntax suggests. The selected first slice is **closures
and lexical capture**, with an explicit dependency boundary around the surrounding Object Model.
Object-level identity/equality remains a candidate later slice.

### Semantic source checkpoint — 2026-12-19

`/Users/jfernandes/dev/wollok/wollok-semantics` is the local, unpublished Git repository that owns
the reconstructed semantic representation. Its initial source revision is `27ac46e`. It uses
existing Atlas source conventions under `atlas/items/` and currently declares:

1. `wollok.language` as the root collection;
2. `wollok.language.object-model` as an organizing collection;
3. Object, Class, Method, Message Send, Parameter, Property, and Closure as `kind: entity` children.

The initial Entities are deliberately partial and `shaping`. Closure names the first research case
and pins the two evidence revisions; no semantic claim has been accepted yet. The repository has no
remote and remains unpublished. Folder structure organizes the source while explicit `parent`
values own semantic containment.

Relevant Atlas precedents include:

1. [Atlas Shaping](../backlog/105-atlas-shaping.md), which requires cited observations,
   uncertainty, proposals, and human review rather than silent semantic mutation;
2. [Inferred Item Mentions](../current/133-inferred-item-mentions.md), which keeps derived signals
   distinct from declared authoritative relationships;
3. [Release Stories And Item Evolution](../current/160-release-stories-and-item-evolution.md),
   which separates observed evidence from reconstructed semantic claims and avoids false historical
   precision;
4. [Goal Model Validation And Reasoning](../backlog/165-goal-model-validation-and-reasoning.md),
   which promotes distinctions into structured form only when concrete questions require them.

These precedents inform the pilot but do not predetermine a native Atlas model for reconstructed
knowledge.

## Scope

1. Select one bounded semantic slice of Wollok.
2. Inspect the corresponding `wollok-ts` code, tests, examples, and nearby documentation.
3. Form tentative semantic claims with precise supporting and contradicting evidence.
4. Keep language semantics distinct from TypeScript and `wollok-ts` implementation structure.
5. Review each material inference with a human who can accept, refine, clarify, reject, or leave it
   open.
6. Contrast the validated or still-open claims with other Wollok implementations only after the
   first reconstruction pass is visible.
7. Record what the collaboration teaches about the Theory Reconstruction method.
8. Use Markdown and existing repository tools; introduce no new persistence or application
   infrastructure.

## Non-Goals

1. Reconstruct all of Wollok in the first pilot.
2. Treat `wollok-ts`, tests, documentation, or implementation consensus as semantic authority by
   themselves.
3. Build an autonomous reconstruction agent or repository import wizard.
4. Add a comprehensive epistemic ontology, confidence-scoring system, or reconciliation engine to
   Atlas.
5. Automatically accept inferred claims or mutate an authoritative language specification.
6. Evaluate or redesign Ontahí as part of this pilot.
7. Make Atlas the owner of Wollok's semantic theory merely because this research plan is stored in
   Atlas.
8. Measure success by the number of concepts, claims, or relationships extracted.
9. Create one Markdown file per claim, evidence source, question, or method observation.
10. Introduce a parallel semantic-document model when existing prose, links, and Atlas conventions
    are sufficient.

## Proposed Form

### Two explicit research tracks

The pilot maintains two related but separate records.

#### Wollok track

This track records what the evidence and human review say about the language:

- semantic concepts and distinctions;
- candidate rules and invariants;
- examples and counterexamples;
- ambiguities and contradictions;
- behavior intentionally left unspecified;
- implementation-specific decisions;
- accepted clarifications and unresolved questions.

#### Method track

This track records what the collaboration teaches about Theory Reconstruction:

- which sources led to useful or misleading inferences;
- where implementation structure was confused with language semantics;
- which questions required expert knowledge;
- how much review and correction was required;
- which repeated steps might later deserve tool support;
- which judgments should remain explicitly human;
- which minimal provenance or state distinctions proved necessary.

A fact about lexical binding belongs to the Wollok track. A finding that an internal environment
representation repeatedly caused false semantic inferences belongs to the Method track.

### Minimal claim record

The first pilot uses a lightweight Markdown convention rather than a new Atlas entity type or
schema. Each material claim should preserve at least:

```md
### <candidate semantic claim>

- Status: observed | inferred | validated | rejected | open
- Scope: <the bounded language behavior to which the claim applies>
- Evidence:
  - <code, test, example, documentation, history, or expert statement>
- Counterevidence:
  - <contradicting or qualifying evidence, when present>
- Interpretation: <why the evidence may support language semantics>
- Implementation notes: <details that may belong only to an implementation>
- Human review: <pending, decision, refinement, and rationale>
```

These labels are a pilot discipline, not a proposed universal epistemic model. Status must not be
collapsed into a numeric confidence score. In particular:

- `observed` describes evidence, not semantic intent;
- `inferred` is a reviewable interpretation;
- `validated` requires an identified human judgment within a stated scope;
- `rejected` retains its evidence and rejection rationale;
- `open` preserves genuine ambiguity rather than forcing consensus.

### Artifact budget and dependency boundary

The semantic source should use existing Atlas conventions directly rather than introduce a
parallel semantic-document model. Stable language concepts such as Object, Class, Method, Message
Send, Parameter, Property, and Closure are legitimate `kind: entity` Items: each has durable
identity, relationships, behavior, and independently refinable meaning. Their documents describe
the reconstructed language semantics and cite its evidence. They must not contain research-process
status, agent narration, candidate-claim review records, or a list of work still to perform.

The first slice has a strict entity budget: declare only the small set of language Entities that
are both unambiguously present and required to situate the selected slice. Do not create one file
per claim, a general-purpose epistemic taxonomy, claim/evidence Items, templates, indexes, schemas,
or a second planning structure. An Entity may begin with partial prose and relationships; it does
not need speculative Data, States, Operations, or Invariants tables merely to satisfy the full
Entity anatomy.

Until Atlas has a reviewed form for epistemic work, candidate claims, counterevidence, validation
decisions, and unresolved research questions remain in this Plan. That is a temporary ownership
choice, not a claim that Plans are the ideal durable representation for knowledge under review.

Repository folders may organize related Entity Markdown files, for example under
`atlas/items/wollok-language/object-model/`. Folder placement does not silently define semantics:
each child declares its stable `id`, `kind: entity`, and explicit `parent`. The Object Model
container can remain a `collection` or ordinary Item rather than pretending to be one runtime
Entity.

Every slice also declares a dependency boundary. For a closure pilot, terms such as object,
reference, method invocation, message send, class, and `self` may initially be treated as assumed
context rather than recursively reconstructed prerequisites. When the analysis depends on an
unresolved aspect of one of those concepts, record the dependency in the research Plan rather than
polluting the semantic Entity. Do not automatically expand the slice. A dependency becomes a
follow-up slice only after human review establishes that the current claim cannot be evaluated
without it.

### Epistemic work representation gap

The first Closure rendering exposed gaps in how Atlas represents epistemic review and the anatomy
of reconstructed language concepts. These are Theory Reconstruction findings rather than Wollok
semantics; their durable description lives in
[[spec-workstream-atlas.atlas-experiences.theory-building.reconstruction|Theory Reconstruction]].
This Plan retains only the bounded review cases produced by the pilot.

Closure currently leaves these review cases in this Plan:

1. whether Closure should explicitly relate to Object or only be described as a first-class value;
2. the intended vocabulary for captured mutable state;
3. capture lifetime after the creating invocation returns;
4. the precise semantic failure for arity mismatch;
5. whether Closure is nominal or defined through an `apply` protocol;
6. result semantics for empty, statement-ending, explicit-return, conditional, and `void` bodies;
7. whether source-preserving `toString()` is language semantics or a tooling convention;
8. the exact relation among lexical Method context, `self`, and `super` inside a Closure.

### Human review actions

Reviewers may:

1. accept a claim as intentional semantics within a stated scope;
2. refine its wording or scope;
3. clarify a missing semantic distinction;
4. reject it as an implementation detail;
5. reject it as a bug or accidental behavior;
6. identify it as historical or superseded behavior;
7. keep it open;
8. request another source or experiment.

The review rationale is part of the evidence. Human review is not treated as temporary work that
future automation must eliminate.

### Future product hypothesis

The pilot may eventually inform a repository import experience that proposes semantic surfaces,
collects evidence, presents tentative claims, requests review, and expands incrementally. That
workflow remains a hypothesis to be derived from observed collaboration:

```txt
import repository
  -> identify candidate semantic surfaces
  -> choose a bounded slice
  -> collect attributable evidence
  -> propose tentative claims
  -> review, refine, reject, or leave open
  -> contrast additional sources
  -> expand incrementally
```

The pilot must not optimize its work to confirm this anticipated product shape.

## Execution Slices

### Slice 0 — establish the case boundary

- [x] Identify the canonical `wollok-ts` repository and revision used for the first pass.
- [x] Identify and pin the initial `wollok-language` source used alongside the implementation.
- [x] Inventory candidate semantic slices without analyzing all of them.
- [x] Select one slice with enough tests and implementation evidence to be tractable but
      non-trivial.
- [ ] Name the initial human reviewer or review group and the limits of their authority.
- [x] Decide where Wollok-owned semantic outputs should live; keep Atlas authoritative only for
      this research intervention and Method-track findings.

Candidate slices include object identity and equality, message lookup and inheritance, lexical
scope and closures, expression evaluation, exceptions, mutability, or test execution semantics.
The selection is a collaborative decision, not a decision encoded by this plan.

### Slice 1 — reconstruct from `wollok-ts`

- [ ] Trace the selected behavior through implementation code, tests, examples, and relevant
      documentation.
- [ ] Produce a small set of claims using the minimal claim record.
- [ ] Keep first-slice output inside the bounded Entity set, with claims and evidence embedded in
      their owning Entity rather than split into auxiliary documents.
- [ ] Record negative evidence, ambiguity, and alternative interpretations rather than only the
      cleanest synthesis.
- [ ] Identify which parts are clearly TypeScript or `wollok-ts` realization details.
- [ ] Keep an analysis log sufficient to explain how claims emerged without treating chain-of-
      thought as project evidence.

### Slice 2 — human semantic review

- [ ] Review each material claim and record one of the supported review actions.
- [ ] Preserve rejected claims and their rationale so later agents do not rediscover them as new
      truths.
- [ ] Record review effort and the kinds of clarification requested.
- [ ] Revise the representation only where the review exposes a concrete insufficiency.

### Slice 3 — contrast implementations and history

- [ ] Find the equivalent semantic surface in the Java implementation and `wollok-rs` when it
      exists.
- [ ] Record provenance and likely dependency among implementations before treating agreement as
      corroboration.
- [ ] Identify convergences, divergences, omissions, and behavior that changed over time.
- [ ] Reopen previously validated claims when new evidence changes their assumptions or scope.
- [ ] Consult history or experts where divergence cannot be resolved from artifacts.

### Slice 4 — retrospective and next experiment

- [ ] Summarize Wollok knowledge gained without overstating completeness.
- [ ] Summarize Method-track findings, including false inferences and human corrections.
- [ ] Decide whether a second semantic slice would test the same method or expose a meaningfully
      different difficulty.
- [ ] Identify only those source conventions or tools justified by repeated friction.
- [ ] Decide whether the evidence supports shaping a separate Atlas capability or import-wizard
      experiment.
- [ ] Consider Atlas/Ontahí reflexive reconciliation only after the external pilot has produced a
      usable method and known failure modes.

## Verification

The first pilot is successful when:

1. one bounded semantic slice has a reviewable set of claims rather than an unbounded language
   summary;
2. every material claim cites its evidence and keeps observation distinct from interpretation;
3. implementation-specific behavior remains visible and is not silently promoted to language
   semantics;
4. at least one knowledgeable human reviews the claims and their decisions remain attributable;
5. rejected, refined, contradictory, and open claims remain inspectable;
6. later implementation comparison can revise earlier conclusions without erasing their history;
7. the Method track records concrete failure modes, review effort, and repeated work;
8. the retrospective can name what—if anything—deserves automation next;
9. no new native Atlas model or autonomous agent is introduced without evidence from the pilot;
10. `git diff --check` passes for plan changes.
11. the first slice produces only the explicitly reviewed Entity set and no claim/evidence files,
    speculative epistemic taxonomy, schema, or parallel Markdown model.

Useful observations include time to first reviewable claim, claims by review outcome, recurring
correction categories, sources consulted, and approximate human review effort. These are diagnostic
measures, not performance targets and not yet product metrics.

## Risks And Safeguards

1. **False authority through polished representation.** Keep inferred status, evidence, reviewer,
   and scope visible beside each claim.
2. **Self-reinforcing mistakes.** Do not feed tentative claims to later work as validated context;
   preserve counterevidence and rejection history.
3. **Implementation leakage.** Require an explicit interpretation and implementation-notes pass for
   every material claim.
4. **Consensus mistaken for intent.** Record lineage and source dependence before counting several
   implementations as corroboration.
5. **Schema bias.** Start in ordinary Markdown and introduce structure only in response to concrete
   retrieval, comparison, or review problems.
6. **False completeness.** Report the analyzed slice and known unknowns; never equate extracted
   coverage with possession of the language theory.
7. **Circular validation.** Let human semantic review and later independent sources challenge the
   initial AI-assisted reconstruction.
8. **Ontology growth as progress.** Evaluate whether claims answer real language questions, not how
   many concepts were produced.
9. **Accidental ownership transfer.** Keep Wollok semantic authority with the Wollok project and its
   maintainers, even if Atlas later projects or links the resulting artifacts.
10. **Markdown and model proliferation.** Use existing Atlas Entity conventions for accepted
    semantic form, keep epistemic review in the research Plan until a native form is justified, and
    do not reify each assertion or evidence record as a Markdown Item.

## Decisions

1. Begin with `wollok-ts`, then contrast other implementations; do not synthesize all sources in
   the first pass.
2. Reconstruct the theory of Wollok as a language, not the theory of the TypeScript implementation.
3. Treat implementations as evidence and human semantic judgment as necessary validation.
4. Work collaboratively and incrementally before designing autonomous agent behavior.
5. Maintain separate Wollok and Method research tracks.
6. Keep semantic Entity content distinct from epistemic review records; use the research Plan as a
   temporary home while the pilot tests whether Atlas needs a native form.
7. Place this plan in research because both the method and the smallest useful experiment are still
   being shaped.
8. Use a local, unpublished `wollok-semantics` repository as the semantic authority and organize
   the bounded Object Model Entity set with folders plus explicit `parent` relationships.

## Open Questions

1. Which semantic slice gives the best first balance of boundedness, evidence quality, and genuine
   semantic ambiguity?
2. Where should the Wollok-owned reconstructed artifacts live so that source authority and review
   ownership are clear?
3. Which repository revisions and relationships make the three implementations meaningfully
   comparable?
4. Who can validate which areas of Wollok semantics, and how should disagreement among experts be
   represented?
5. Should documentation be inspected during the first inference or withheld until after an
   implementation-derived claim set is visible?
6. What form of analysis log is useful and reviewable without creating a large body of disposable
   agent narration?
7. When does a recurring Markdown convention justify an Atlas-native representation?
8. Which observed steps would benefit from automation without delegating semantic acceptance?

## Closure / Evolution

This plan begins as a research protocol. Its first checkpoint should record the chosen semantic
slice, evidence revision, reviewers, and artifact location before broad repository analysis starts.

If the pilot proves useful, close it with separate follow-ups for: another Wollok semantic slice,
method or representation refinement, an Atlas capability experiment, or a repository-import
wizard. Do not turn all four into implementation work automatically.
