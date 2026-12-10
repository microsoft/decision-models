# Product Onboarding

Open `/demos/product-onboarding` after the [local setup](../../README.md#local-playgrounds).
Answer the fictional product's form. Typed decisions select the next approved
question and decide when enough evidence exists to personalize the experience.
Compare the default and edited questions without adding a generation model.

- [Playground page](frontend/page.tsx)
- [Question bank, examples, and deterministic policy](backend/profile.py)
- [Domain tests](backend/test_profile.py)
- [Shared interactive UI](../../apps/web/src/components/decision-labs/decision-lab.tsx)
- [Shared API engine](../../apps/api/src/decision_playgrounds/shared/decision_labs/router.py)

Uses your text-capable MD1 deployment. The model selects among code-owned options;
it does not generate arbitrary form fields.
See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md).
