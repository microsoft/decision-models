# Ticket router

Open `/demos/ticket-router` after the [local setup](../../README.md#local-playgrounds).
Choose a support ticket, edit the typed questions, and compare the default and
custom rubrics. Code combines queue confidence and human-escalation probability
into the final routing action. Examples are synthetic.

- [Playground page](frontend/page.tsx)
- [Questions, examples, and policy](backend/profile.py)
- [Domain tests](backend/test_profile.py)
- [Shared UI](../../apps/web/src/components/decision-labs/decision-lab.tsx)
- [Shared API engine](../../apps/api/src/decision_playgrounds/shared/decision_labs/router.py)

Uses only your text-capable MD1 deployment. No generative model is required.
Displayed cost estimates are illustrative, not your Foundry bill.
See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md) before changing decisions.
