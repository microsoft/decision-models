# Code reviewer

Open `/demos/code-reviewer` after the [local setup](../../README.md#local-playgrounds).
Choose a snippet, file, or multi-section example. The application evaluates
each section for semantic correctness, security, reliability, and maintainability
risks, then applies fixed reporting thresholds. Compare default and edited rubrics.
This is not a substitute for tests or a comprehensive code review.

- [Playground page](frontend/page.tsx)
- [Questions, examples, and policy](backend/profile.py)
- [Domain tests](backend/test_profile.py)
- [Shared UI and section batching](../../apps/web/src/components/decision-labs/decision-lab.tsx)
- [Local durable batch execution](../../apps/api/src/decision_playgrounds/shared/decision_labs/batch.py)

Uses your text-capable MD1 deployment. Batches stream results with four shared
inference slots. Execution IDs are recorded before dispatch in ignored
`.local/batches.sqlite3`, so reconnects and restarts do not silently repeat calls.
An interrupted execution returns saved items and an explicit error. Review usage
before deliberately starting a new execution. History is capped at 1,000
executions; stop the app before archiving that file. Do not retry old IDs after
archiving. This is local execution history, not hosted quotas or user tracking.

See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md).
