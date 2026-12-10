# Ticket router

Open `/demos/ticket-router` after the [local setup](../../README.md#local-playgrounds).
Choose a support ticket, edit the typed questions, and compare the default and
custom rubrics. Code combines queue confidence and human-escalation probability
into the final routing action. Examples are synthetic.

- [UI](../../apps/web/src/components/decision-labs/decision-lab.tsx)
- [Questions, examples, and policies](../../apps/api/src/decision_playgrounds/playgrounds/decision_labs/profiles.py)
- [API](../../apps/api/src/decision_playgrounds/playgrounds/decision_labs/router.py)

Uses only your text-capable MD1 deployment. No generative model is required.
Displayed cost estimates are illustrative, not your Foundry bill.
See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md) before changing decisions.
