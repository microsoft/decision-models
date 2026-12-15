# Query router

Classify a query using two editable Choice questions: the operation its outcome
requires, and its evidence breadth. The model supplies typed judgments; code
validates labels/distributions and the UI presents the results.

## Run locally

Follow the [root quickstart](../../README.md#local-playgrounds), then open
`http://127.0.0.1:3005/demos/query-router` (or your configured web port).

Requirements: a publicly supported Foundry Microsoft Decision Model deployment,
its endpoint/deployment name, Azure CLI login, and Cognitive Services User on
the resource. No GitHub/site sign-in or generative model deployment is needed.
Live calls send your queries to Foundry and may incur charges.

Try the built-in examples, edit question instructions and evidence descriptions,
add/remove queries, or switch the questions editor to JSON. The application-bound
label sets and Choice types remain fixed. The UI sends one query at a time,
combining both questions into each call. Questions load without credentials;
unconfigured live runs return setup guidance instead of simulated answers.
Breadth labels 0 through 9 are exact counts; label `10` means **10 or more**
and is displayed as `10+`. Disconnecting cancels in-flight classification and
stops later queries from dispatching; calls already sent may still incur usage.
The latency metric averages completed queries, including after a partial failure.

## Implementation

- [React workspace](frontend/classifier-lab.tsx) and [page](frontend/page.tsx)
- [TypeScript schemas](frontend/classifier.ts)
- [Shared shell/panels](../../apps/web/src/components/playground/playground.tsx)
- [Question editor](../../apps/web/src/components/system-one/spec-editor.tsx)
- [Python questions](backend/questions.py)
- [Domain API](backend/router.py)
- [Foundry adapter](../../apps/api/src/decision_playgrounds/core/foundry.py)
- [UI tests](frontend/classifier-lab.test.tsx)
- [API tests](backend/test_classifier.py)
- [Manifest](playground.json)

Use [Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md) to evaluate
changes against real expected outcomes. Example labels are not a guarantee of
correctness or a general-purpose policy for a production agent.
