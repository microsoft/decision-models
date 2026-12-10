# Contributing

Playgrounds use Next.js/React/TypeScript and Python/FastAPI. Keep them easy to
understand, run, and maintain: reuse the shared UI, prefer explicit code, and
avoid new services or abstractions unless the feature needs them.

Start with [local setup](README.md#local-playgrounds), then read
[AGENTS.md](AGENTS.md) and [Adding a playground](docs/adding-a-playground.md).
The same instructions work for humans and coding agents.

## Agent skills

- [Add playground](.github/skills/add-playground/SKILL.md) describes the source
  layout, implementation steps, style, and validation.
- [Hillclimb MD1](.github/skills/hillclimb-md1/SKILL.md) helps improve questions,
  state, and code policy against independently defined application outcomes.

Agents that discover repository skills can use them directly. To use one in
another workspace, copy its complete skill folder into that agent's supported
skills directory. Do not copy just an excerpt of its instructions.

## Before submitting

Run `make check` and `make build`. Tests are offline and must not need Azure
credentials. Verify UI changes in light/dark themes and narrow/wide windows.
Use small, redistributable examples and preserve dependency/license notices.

Never include `.env.local`, credentials, private deployment URLs, customer data,
or recordings containing them. Live model calls incur charges and are not part
of standard CI. Explain any live validation performed and any limitations.
