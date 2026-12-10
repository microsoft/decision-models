# Contributing

Community resources include interactive playgrounds and reusable agent skills.
Playgrounds use Next.js/React/TypeScript and Python/FastAPI. Keep resources easy to
understand, run, and maintain: reuse the shared UI, prefer explicit code, and
avoid new services or abstractions unless the feature needs them.

Start with [AGENTS.md](AGENTS.md). For a playground, follow
[local setup](README.md#local-playgrounds) and [Adding a playground](docs/adding-a-playground.md).
For a skill, follow [Adding a skill](docs/adding-a-skill.md).
The same instructions work for humans and coding agents.

## Agent skills

- [Add playground](.github/skills/add-playground/SKILL.md) describes the source
  layout, implementation steps, style, and validation.
- [Hillclimb MD1](.github/skills/hillclimb-md1/SKILL.md) helps improve questions,
  state, and code policy against independently defined application outcomes.

Agents that discover repository skills can use them directly. To use one in
another workspace, copy its complete skill folder into that agent's supported
skills directory. Do not copy just an excerpt of its instructions.

To contribute a skill, add `.github/skills/<name>/SKILL.md` with matching `name`
and a clear `description` in its frontmatter. Keep the workflow portable, include
a concrete example and validation steps, and register its card in
`apps/web/src/lib/skills.ts`. Submit the skill and catalog entry together in a
pull request. See [the skill guide](docs/adding-a-skill.md) for the complete format
and review checklist.

## Before submitting

Run `make check` and `make build`. Tests are offline and must not need Azure
credentials. Verify UI changes in light/dark themes and narrow/wide windows.
Use small, redistributable examples and preserve dependency/license notices.

Never include `.env.local`, credentials, private deployment URLs, customer data,
or recordings containing them. Live model calls incur charges and are not part
of standard CI. Explain any live validation performed and any limitations.
