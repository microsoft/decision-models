# Firewall

Open `/demos/firewall` after the [local setup](../../README.md#local-playgrounds).
Evaluate a proposed action against the user's request. Focused Noul questions
measure destructive, sensitive, out-of-scope, untrusted-instruction, and integrity
risks; deterministic code allows, requires approval, or blocks the action.
Compare default and edited rubrics on the same fictional corpus.

- [UI](../../apps/web/src/components/decision-labs/decision-lab.tsx)
- [Questions, examples, and policies](../../apps/api/src/decision_playgrounds/playgrounds/decision_labs/profiles.py)
- [API](../../apps/api/src/decision_playgrounds/playgrounds/decision_labs/router.py)

Uses your text-capable MD1 deployment; it does not execute proposed actions.
This is an instructional gate, not a complete agent security boundary.
See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md).
