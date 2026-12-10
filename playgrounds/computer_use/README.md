# Computer use

Open `/demos/computer-use` after the [local setup](../../README.md#local-playgrounds).
Choose a shopping task and let MD1 select targets and actions in a simulated
store. It never operates your real browser, accounts, or websites.

- [UI and simulation](frontend)
- [Snapshot and state logic](frontend/state)
- [Questions, validation, and execution gates](backend)
- [Domain tests](backend/test_computer_use.py)

Uses your text-capable MD1 deployment; no generation model or browser service
is required. Each step selects evidence and then an action, with code-owned
confidence, target suitability, and satisfaction gates. Stop cancels in-flight
work; calls already sent may still incur usage. Estimated prices are illustrative.

See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md).
