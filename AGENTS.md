# Working on decision-models

## Architecture

This repository contains model documentation and local developer playgrounds.
Use Next.js/React/TypeScript in `apps/web` and Python/FastAPI in `apps/api`.
Keep the code small and explicit: no plugin framework, generic dependency
injection container, or additional services for a standalone playground.

- `apps/web/src/app`: thin pages and local server API bridge.
- `apps/web/src/components`: shared playground shell/editors and domain UI.
- `apps/web/src/lib`: typed contracts, validation, browser client, catalog.
- `apps/api/src/decision_playgrounds/core`: Foundry transport and configuration.
- `apps/api/src/decision_playgrounds/playgrounds`: domain questions and policy.
- `playgrounds/<id>`: public guide and manifest linking the implementation.
- `.github/skills`: published agent workflows.

Reuse shared styles, fonts, theme toggle, editors, and playground panels. Preserve
the hosted playground's appearance and behavior when porting code. Avoid
duplicating a component or extracting an abstraction before there is a real need.
Keep routes and imports explicit. The catalog reads playground manifests; it
does not dynamically execute their module paths.

## Local execution and secrets

There is no application sign-in, user database, quota service, or product
telemetry. Azure authentication is still needed for live Foundry calls. Use the
developer's server-only endpoint and deployment configuration, never a private
organization endpoint or credentials in browser code.

Both servers bind to loopback. Preserve origin/Host checks, input limits,
timeouts, retry safety, cancellation, sanitized errors, and response validation.
Do not silently replace model errors with fabricated results. A configured
endpoint or installed Azure CLI is not proof of working model access.

## Commands

Run from the root:

```bash
make setup
make doctor
make dev
make check
make build
make start
```

Inspect the Makefile and package manifests for targeted checks. Offline checks
must not require credentials or call live models. Only run billable live probes
when authorized. Do not copy ignored environment files, private assets, datasets
without redistribution rights, hosted auth/quota code, or internal instructions.

## Adding or changing a playground

Read `docs/adding-a-playground.md` and the add-playground skill. Keep questions,
policy, examples, and tests owned by their domain. Use the hillclimb-md1 skill
when improving decision quality. Prefer focused behavior tests to snapshots of
implementation details. Validate manifests, typecheck, lint, test, and build.
Check both themes and narrow/wide layouts for UI changes.

Update the playground guide and configuration example for changed requirements.
Never overwrite unrelated work. Do not push, publish, or deploy unless requested.

## Adding or changing a skill

Read [Adding a skill](docs/adding-a-skill.md). Keep each workflow in
`.github/skills/<name>/SKILL.md`, with its complete supporting files and matching
frontmatter name. Register a concise card in `apps/web/src/lib/skills.ts` so it
appears in Community Resources. Skills must be portable, explicit about required
tools and billable calls, and free of private configuration or data. Validate the
instructions on a representative task and run the site's catalog checks.
