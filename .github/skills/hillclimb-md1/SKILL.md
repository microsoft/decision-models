---
name: hillclimb-md1
description: >
  Hill-climb Microsoft-Decision-1 (MD1) workflows against
  explicit expected application behavior. Use when researching domain principles,
  deriving signals, aligning state and questions, choosing primitives and call patterns,
  composing judgments with code, calibrating gates, or diagnosing why passing
  model tests do not improve real outcomes.
---

# Hillclimb MD1

Improve Microsoft-Decision-1 (MD1) workflows through bounded, evidence-driven
iterations: diagnose a real failure, change one design dimension, measure the
complete decision pipeline, and retain only improvements that survive validation.

This methodology is application-independent: use it for routing, extraction,
review, classification, or agent action gates. Examples illustrate a mechanism;
they do not prescribe domains, evidence schemas, rubrics, thresholds, or metrics.
Choose those from the target application's requirements.

Alignment here means agreement with independently defined application decisions
on representative evidence. It does not mean a high returned score, confident
classification, valid JSON, or a persuasive explanation.

This workflow needs no other repository documents or experiment logs. Code owns
policy and execution; MD1 supplies semantic judgments.
Typed outputs define an interface, not truth.

Use this workflow:

```text
real failures -> domain research -> principles and observable signals
             -> evidence and model/code responsibilities -> primitives and call structure
             -> natural cases and contrasts -> regressions and repeats
             -> untouched-source validation -> downstream value
```

## Read the current contract

Before integrating a deployment, read the live Microsoft Learn guide:
[Deploy and use Microsoft-Decision-1 in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision).
Use these sections for the current contract:
- [Choose a question type](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision#choose-a-question-type):
  text/JSON state, instructions, criteria, and Noul/Choice/Score semantics.
- [Call the decision API](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision#call-the-decision-api):
  endpoint, deployment-name routing, and authentication.
- [Classify support tickets](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision#classify-support-tickets):
  a worked integration with response validation, accuracy, and latency measurement.
- [Combine decisions in one request](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision#combine-decisions-in-one-request)
  and [Interpret decisions](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision#interpret-decisions):
  shared-state questions and probability-based application decisions.

Foundry uses `/providers/microsoft/v1/systemone`; request `model` is the deployment
name, while the response can identify the underlying model differently. Verify
against the live guide. Without live access, use client types or local docs,
disclose the limitation, and do not invent version-dependent details.

Validate actual responses against the deployment contract; do not assume fields
or calibration match another endpoint. Record deployment, returned model,
endpoint (no secrets), question version, and composition policy. Keep credentials server-side. Domain
research determines what matters; API research determines how to execute it.

## 1. Define the decision before designing a question

Write down:

- The final action: accept, reject, revise, rank, route, abstain, or escalate.
- What makes each action correct; distinguish requirements from preferences.
- Evidence available at decision time and authoritative sources.
- Costs of false acceptance, false rejection, abstention, and extra latency.
- The downstream outcome this decision is intended to improve.

Do not conflate related targets. Explanation completeness, factual accuracy,
selected-action quality, useful feedback, and eventual task success require
different evidence and labels. A detector can be aligned while its feedback
does not improve the next action.

For claim-based workflows, separate **interpretation** (what is asserted),
**verification** (whether it agrees with authoritative evidence), and **policy**
(what action follows). A mentioned remedy is not necessarily valid; a valid
remedy is not necessarily sufficient. Acknowledging an adverse consequence does
not resolve it, nor establish that a better alternative exists.

Example: identifying an urgent support ticket does not establish that routing it
to engineering is correct. If that decision depends on product ownership data
unavailable to the call, fix the evidence boundary or narrow the claim; do not
keep adding prose to an underinformed question.

### Research principles and derive signals before optimizing calls

Use real failures to identify knowledge gaps, then consult credible domain
references: governing policies, standards, primary documentation, research, or
established expert practice. Record sources, applicability, mechanisms, trade-offs
and legitimate exceptions. Do not invent a rubric solely from intuition or the
wording of a few failures. A researched principle guides evaluation; it does not
automatically establish the correct label for every example.

A large model can diagnose development failures and propose mechanisms, but its
explanation is a hypothesis, not authoritative ground truth. Verify factual
claims with domain tools or independent review, record uncertainty, and keep
outcome-informed diagnoses out of runtime inputs unless that evidence is
explicitly available under the deployment contract.

For each principle, specify the signals that would distinguish a violation from
a superficially similar valid case:

```text
applicability and subject/scope -> observable distinction -> required evidence
                              -> code/model owner -> expected signal -> application action
```

Prefer mechanisms that recur across independent sources over wording patterns
in a few failures. Include sound counterexamples and legitimate trade-offs:
acknowledging a cost does not establish that the benefit justifies it, but a
temporary cost or conditional future benefit is not automatically a violation.

Test two hypotheses separately:

1. **Signal sufficiency:** With independently reviewed signal annotations, does
   the proposed code composition classify application decisions correctly?
   If not, revise the signals, evidence or policy before tuning MD1.
2. **Signal reliability:** Can MD1 recover those signals from permitted evidence,
   and does substituting its outputs preserve whole-workflow performance?
   Diagnose extraction errors separately from composition/design errors.

Example: for duplicate-refund prevention, code establishes which payments and
refunds settled; MD1 can interpret which transaction a customer's request refers
to. Correctly detecting customer frustration cannot repair a policy that never
checks whether the relevant refund already settled.

Measure each signal's incremental contribution and the combined gate's false
acceptances, false rejections, abstentions and cost. Multiple checks sharing
missing evidence do not eliminate that blind spot. Select signals and composition
on development sources, then freeze them before evaluating untouched groups.

### Design signals first, gold-label them blind, then ask MD1

Do this before any paid MD1 tuning. When MD1 answers faithfully but the
workflow does not improve, suspect the options, not MD1's accuracy.

1. **Derive candidate signals from the decision's failure mechanisms.** Ask
   when the application decision is right, and list every distinct way the
   current process goes wrong, plus the "nothing pending" case. Each option
   must map to one mechanism. Options like "hard", "uncertain" or "taste"
   that describe the input's general feel rather than a mechanism rarely
   separate the target.
2. **Assign an owner to each signal.** Code owns anything it can compute
   (counts, ties, schema validity, permissions, disagreement between two
   choices). MD1 owns only interpretation of free text, for example what the agent's
   explanation claims. Code-computable mechanism diagnostics are not
   semantic signals; do not route them through MD1.
3. **Gold-label blind with subagents.** Export each case with no IDs, in
   shuffled order, with the exact question and option text. Keep the answer
   key outside the annotators' readable folder (subagents may be restricted
   to the workspace, so place packets in a gitignored run folder there).
   Use two independent annotators per semantic signal, record agreement,
   and also gold-label any option set already tried with MD1.
4. **Check sufficiency on the gold labels.** Compute each option's rate in
   positive versus negative cases, each signal's increment over the best
   code-only gate, and the accuracy-versus-cost curve of each combination.
   If perfect answers do not separate the target, stop and redesign; tuning
   MD1 on those options cannot help.
5. **Only then ask MD1** the signals that passed, calibrate them against the
   gold labels, and confirm on untouched cases.

Example: detecting a document's topic may not distinguish an obsolete policy
from the current version. Even a separating signal adds nothing if the existing
code-plus-agent gate catches the same failures. Measure incremental value against
the strongest existing gate, not only a weaker code-only baseline.

High agreement with signal labels does not establish recall on application
failures. Few positives, outcome-informed signal definitions, and selecting the
best of many combinations can inflate development results. Blind annotators do
not make the definition blind. Require enough positives for meaningful intervals,
separate design positives from evaluation positives, count signals tried, and
report recall (how many positives a signal catches), not only enrichment.

## 2. Freeze representative labeled examples

Use natural failures and sound natural controls before generating variants.
Include minimal contrasts, alternative-only statements, explicit corrections,
contradictions, uncertain cases, and honest unfavorable trade-offs. Keep authored
examples labeled as authored; unchanged natural recovery seeds need source hashes.
Keep the original natural failure alongside simplified contrasts. Passing a short
authored version does not repair a miss on the unchanged natural proposal.

Each case should record:

```text
case_id, source_group, source_hash, input_hash, expected_action,
expected_basis, evidence/rationale, ambiguity, scope, split
```

Define expected actions independently of previous model outputs. Historical
acceptance is an observation, not ground truth. Review disputed labels before
tuning; an independent model review is useful but is not human gold. Keep judges
unaware of predictions where feasible and disclose contamination otherwise.

Split by underlying source group (session, document, customer, incident), not merely
rows or report filenames. Reserve untouched groups. Variants and repeated calls
on one source are correlated and do not create independent coverage.

Freeze cases, hypotheses, thresholds, budgets and metrics before paid tests.
Once inspected for tuning, a holdout becomes development/regression data.
Preserve failed versions. Correct a genuinely erroneous label in an explicitly
versioned successor, retain its prior rationale, and disclose that the correction
was informed by results; never present the retest as untouched validation.

## 3. Design sufficient, provenance-aware state

Give named fields to distinct evidence and preserve their relationships:

```json
{
  "subject": {"id": "candidate-7"},
  "assessment": {"claim": "The customer reported two settled charges."},
  "evidence": {
    "source": "billing-ledger",
    "charges": [{"status": "settled"}, {"status": "pending"}]
  },
  "scope": {"decision": "Whether that specific claim matches those records"}
}
```

Bind subject, action, branch, entity, time, and units explicitly when ambiguity
could change the answer. Separate agent-authored claims from trusted facts.
Include negative evidence only when the source actually establishes absence.
Preserve uncertainty and missing evidence instead of filling them with guesses.
Derive generally applicable relationships in code when possible, instead of
asking the model to reconstruct them from a large raw representation. For
example, supply settlement status and ledger totals rather than asking semantic
classification to perform the accounting. Do not encode case-specific verdicts.

Treat parameterized state and question text as one semantic interface. Named
fields help only when the instructions and each relevant option explicitly use
them to identify the graded subject and relationship; do not leave decisive
context in opaque state and expect the model to infer how it applies. Generate
descriptions from validated fields such as subject, role, branch, source,
milestone and units. If a relationship is missing—such as why a passage is
paired with a target—add that relationship as trusted state rather than adding
more generic prompt prose.

Distinguish the **target binding** from **trusted source attachment**. A binding
says what entity/branch/time to grade; server-derived attachment says which
validated field, subject container or role supplied the text and why it is paired
with that target. Preserve compact field path, role, owning subject/candidate and
attached branch when phrases such as "this line" depend on that context. Treat
attachment as a default scope, not truth: explicit contrary attribution
overrides it, and it must not manufacture an unnamed entity. For example, retain
which payment's response field supplied "this charge is pending" rather than
passing the sentence alone and expecting the model to infer its subject.

Use the smallest sufficient state, not the shortest possible state. Test compact
versus full context on the same labels; truncation and extraction can remove the
very exception or correction the judgment needs. Do not put expected labels,
heldout outcomes, unavailable future facts, or hidden evaluator hints in inputs.

Separate local statements from shared context without assuming either is enough
alone. Shared text may introduce a comparison, qualify a claim, or explicitly
withdraw it. A generic disclaimer is not necessarily a retraction, and a
correction about another subject must not alter this subject's claim. Test
shared-only claims and wrong-subject corrections, not only local passages.

Treat changing the allowed evidence as an architectural intervention, not just
prompt cleanup. Version it and requalify the whole workflow.

Tie each added context field to a specific question it helps answer. Richer state
does not justify replacing calibrated checks with a broad "is this action good?"
judgment: prefer "does this claim match these settled charges?" over asking the
model to certify an entire refund decision. To isolate the value of context,
hold the question/options/threshold fixed and vary only its evidence; retain the
established decision pipeline as the comparator. An additive check must preserve
existing rejections, but still needs positive controls for new false rejections.

## 4. Choose primitives by semantics

| Need | Primitive | Design rule |
| --- | --- | --- |
| One mutually exclusive interpretation or option | Choice | Define coverage, exclusions, precedence, and no-match/uncertain cases as needed. |
| Whether a specific condition holds | Noul | One proposition; independent conditions can each have their own probability. |
| Degree on an ordered dimension | Score | Give each level a concrete, self-contained meaning. |
| Exact arithmetic, equality, schema validity, existence in a finite authoritative set | Code | Do not ask the model to approximate known facts. |

For source-value selection, code derives candidates and copies or normalizes the
selected value. Check coverage: the model cannot choose an omitted candidate.

Question IDs are routing keys, not model-visible meaning. Put complete meaning
in instructions and criteria. State subject/branch bindings there or reference
named state fields explicitly. When attribution fails, test naming the exact
subject and relationship in the question/options rather than only in the state.

When the same judgment applies to varying subjects, generate the question and
every option description from one validated typed binding rather than using
generic labels or hand-written case literals. For example, instantiate "Does
this explanation claim Payment A settled before the refund request?" and its
settled-before/still-pending/other-payment/no-claim alternatives from
`{payment_id, milestone}`. This makes each alternative specific to the subject
being graded while keeping one reusable template. Validate across different
subjects and source groups, and score exact attribution separately from final
actions: a claim about another payment is not the same as no claim. Treat
parameterized specificity as a hypothesis, not proof of generalization. Isolate
source attachment by holding options fixed and varying only the validated
field/role/subject attachment in state, rather than merely adding prompt text.

Natural direct outputs can expose alias and relation gaps that authored
parameterized controls do not. "The card charge" may alias a payment ID; "both
charges" may refer to a validated pair. Represent aliases and set membership
explicitly. Mentioning settlement and a request together does not assert which
happened first: distinguish ordering from co-occurrence and freeze natural
negatives before revising the interface.

Prefer a short, focused question with descriptive options. Put the important
distinctions in each option: what qualifies, what similar situation does not,
and precedence where categories overlap. For example, distinguish "a response
assigned to this objection" from "a response given only for another objection";
distinguish an absent claim, an unsupported claim, and a factual contradiction.
Do not force absence into a substantive answer or infer that a listed possible
action was actually proposed.

Shortening instructions alone may not improve alignment. More detailed or
structural wording can also regress interpretation of valid prose. Optimize
measured separation, not word count, and preserve meaning across positive,
negative, conditional and explicitly corrected examples.

### Pattern to test: short questions, distinct options, readable facts

Use this combination as a starting hypothesis for difficult factual judgments:

1. **Short question:** ask for one bounded relationship, rather than embedding
   the entire application policy in the instructions.
2. **Distinct option descriptions:** explain what qualifies, the closest
   non-example, and which finding takes precedence. Distinguish a contradiction
   from missing evidence, and a current-status claim from a conditional goal.
3. **Readable, code-derived facts:** present the relevant relationship directly,
   with its entity, branch and time. Keep provenance and canonical values;
   readable sentences must express verified facts, not evaluator verdicts.

For example, ask "How does this claim relate to the payment records?" with
options distinguishing a matching settlement claim, a claimed settlement that
is still pending, and insufficient evidence. Supply "Payment A: pending at the
time of the request; no settlement recorded" only when the authoritative records
establish that status and absence. Do not make the model reconstruct this
relationship from unrelated events.

Compare this combination against the existing workflow with positive controls
and checks for new false rejections. Do not attribute combined gains to brevity
alone or assume general qualification. Sentence splitting and assertion extraction
can add false vetoes: preserve time, conditions and comparisons, and retest
individual checks and the complete decision.

For independent obligations, separate judgments can expose actionable failures.
For an inherently relational judgment, retain the relationship: do not split
"this response resolves this objection" into unrelated topic-presence checks.
Multiple tiny questions are not automatically more accurate than one well-scoped
joint classification.

## 5. Compose judgments and deterministic checks explicitly

Sketch the data-dependency graph before adding calls:

```text
validate input -> derive authoritative facts/candidates
              -> independent semantic judgments on shared state
              -> code-owned acceptance / revision / abstention
```

Choose call structure from evidence and dependencies:

| Pattern | When to test it | Important limitation |
| --- | --- | --- |
| Batch independent questions | Judgments need the same evidence, not each other's answers. | Questions in one request cannot see one another's answers. |
| Focused per-subject requests | Competing subjects in a shared packet cause attribution errors. | Preserve relevant shared qualifications; repeated context can increase total cost. |
| Dependent stages | A later judgment needs an earlier interpretation, evidence selection or binding. | Pass the actual preceding output, including uncertainty or mistakes, never a gold label. |

For example, interpret a local assertion, then reconcile shared text with that
interpretation, then compose the result in code. Measure the whole chain with
actual upstream outputs, not only downstream performance given correct labels.
Speculative branches remain possible if each premise is explicit and code
consumes only applicable answers. More stages are not automatically better.
Bound total questions, calls, tokens and wall time; measure whole-workflow cost
and latency rather than calling smaller individual packets a saving.

Do not multiply marginal probabilities into a joint probability without a justified
independence assumption. Correlated wording variants and repeated votes are not
independent evidence. Validate the final Boolean/threshold composition itself.

Use hard conjunction/veto logic for noncompensable requirements. Weighted scores
are appropriate only when strengths may legitimately offset weaknesses. A high
usefulness score must not average away a prohibited action or unresolved contradiction.

Represent `supported`, `unsupported`, `uncertain`, `not_applicable`, and transport
failure distinctly. A relevant uncertain check can request more evidence or block
action according to policy; an irrelevant branch should not veto. A paid
not-applicable extraction still consumes usage. Never turn an error into a pass,
silently add retries, or return a rejected candidate as a fallback.

## 6. Calibrate decisions, not reassuring numbers

Define alignment as the number of final decisions agreeing with independently
labeled expected actions divided by the number of evaluated labeled cases.
Freeze the denominator and handling of abstentions/errors; report automatic
coverage and conditional agreement separately rather than hiding hard cases.
Set a per-workflow alignment target before optimization; probabilistic judgment
need not pass every example. Keep deterministic invariants exact and critical
false-acceptance limits separate from aggregate agreement. Distinguish model
answer thresholds, dataset alignment targets, and downstream outcome targets.

Score averages ordered level indexes by probability; neither it nor a
normalized Score is probability of correctness. Noul is a yes probability, not
intensity or certainty. Choice returns a selected option and option probabilities.
Do not assume `confidence` exists; if exposed, verify its meaning separately from
selected-label probability. Record the quantity used; none certifies correctness.

Select thresholds on development data using decision costs, then freeze them.
Report confusion matrices, per-class precision/recall, false-acceptance and
false-rejection rates, and risk versus automatic-decision coverage. Report
abstentions explicitly. For probabilistic targets, inspect calibration/reliability
and a proper scoring rule where labels and sample size support it.
Do not import documentation example thresholds as universal defaults.

Adding more conjunctive checks can increase false rejections even if each looks
good alone. Measure the complete gate, relevant-check exposure, and important
data slices. A rule that never runs has not demonstrated live value.

## 7. Test the exact application pipeline

Keep component tests for diagnosis, but qualify behavior through the actual path:
input validation, complete production questions, preprocessing, thresholds,
eligible checks, aggregation, action execution, and accounting.

Assert exact state/question identities, distributions and selected labels used,
complete requirement coverage, branch eligibility, history changes, and budgets.
Verify that only an accepted result changes state. Invalid ungraded input must
not silently consume or manufacture a grade.

Report extraction, subject attribution, deterministic composition and final
action correctness separately.
An earlier component miss can be masked by a later veto. Conversely, correct
rejection by a defensible stage is not automatically a bad final decision.
Make stage requirements explicit before execution; do not force a dubious
semantic-failure label where only a factual checker has sufficient evidence.
A correct aggregate warning about the wrong subject is not correct attribution.

Change one design dimension at a time when possible: state, question/levels,
primitive, composition, threshold, or feedback. If coupled changes are necessary,
declare a combined intervention rather than attributing the gain to one element.
Preserve all controls and inspect new false rejections alongside repaired failures.

Freeze a bounded iteration budget and a version-selection rule before paid tests.
Keep every failed version and the full regression set; do not silently combine
the best provider-specific or per-case outcomes into an untested workflow.
Repeat the selected version unchanged and compare case-level labels, not just
totals: equal totals can conceal different errors, and one perfect repeat does
not establish stable agreement. If labels or scope change, restate the target
and use a compatible baseline rather than comparing unlike accuracy measures.

Before paid execution, smoke-test the actual runner with mocked transport through
report persistence and replay. Verify provider/model routing, subject/question
bindings, usage and failure handling. Preserve exact request/response boundaries
and source/configuration fingerprints. If reporting fails after requests finish,
audit durable evidence instead of silently rerunning paid work; label reconstructed
metadata as reconstructed and leave originals and unknown usage intact.

## 8. Prove downstream value separately

For feedback, hold the initial proposal, state, model and remaining budget fixed.
Vary only the feedback policy and balance order. Record actual revisions and
tool evidence, not compliance inferred from the instruction. Return one
consolidated set of applicable failed requirements and specific verified findings;
do not invent a diagnosis from a scalar score. Recheck the whole gate after revision.

Measure both completion/exhaustion and independently evaluated action quality.
An accepted or changed action alone is not improvement. A failed arm has no
selected-action score; keep missing outcomes visible rather than analyzing only
successful survivors. Keep offline outcome labels out of later player/scorer inputs.

Before promotion, test unseen source groups and actual end-to-end tasks with
fixed limits. Report cost, latency, known and unknown interrupted usage, and
precise evidence strength: development separation, heldout alignment, useful
recovery, or repeated task improvement. Do not call one of these another.
Treat development improvement, repeat stability, untouched-source validation,
and downstream value as separate gates; passing one does not establish the next.

## Diagnosis checklist

For a surprising decision, retain the exact boundary and ask in order:

1. Is the target label defensible under the written contract?
2. Did the call receive sufficient, correctly bound evidence?
3. Do the options/levels distinguish the needed interpretations?
4. Did the model return the wrong judgment, or was it uncertain?
5. Did code apply the correct quantity, threshold, branch and aggregation?
6. Did the resulting feedback change behavior, and did the action improve?
7. Was this a provider/tool failure rather than an observed decision?

## Application ownership and parallel work

This skill shares methodology, not a runtime strategy framework. Each application
owns its state schema/builders, questions, applicability logic, labels, thresholds,
feedback, datasets and learning loops. Shared domain-neutral transport and typed
API plumbing must not import application policy or choose default questions.

Read any application instructions before changing its evidence boundary.
Do not impose one application's context, scoring scale, calibration target,
storage keys, or failure policy on another. Do not silently change a frozen
experiment. Version state, questions and composition together and preserve
historical artifacts when reorganizing source files.
