# Software Factory

Compare apps built from the same plan with **TDD without MD1** (code tests and
agent checks) and **Decision-Driven Development** (code tests and calibrated
MD1 checks). Open `/demos/software-factory` after starting the repository with
`make dev`.

The showcase includes Orb Runner, Bastion (tower defense), and Atlas (system
report), with both
published lanes for each. Try the sandboxed builds, switch desktop/mobile
viewports or focus one lane, and inspect the plan, scorecard, hill-climbing
curves, frozen test sources, calibration, screenshots, timeline, and blind
judge results. Recorded measurements are historical evidence, not live model
output or a general performance guarantee.

## Source

- [frontend/page.tsx](frontend/page.tsx): hub and canonical skill source loader.
- [frontend/comparison-page.tsx](frontend/comparison-page.tsx): comparison routes.
- [frontend/tdd-compare.tsx](frontend/tdd-compare.tsx): interactive comparison.
- [frontend/app-frame.tsx](frontend/app-frame.tsx): opaque-origin app sandbox.
- [frontend/data.json](frontend/data.json): published comparisons and provenance.
- [Decision-Driven Development skill](../../.github/skills/tdd-md1/SKILL.md) and
  its complete [TypeScript kit](../../.github/skills/tdd-md1/kit/).

This is a **frontend-only static showcase**: no Python route, Foundry call,
site authentication, or agent service is needed to browse it. There is
deliberately no placeholder backend. The experimental orchestration harness,
evaluation runners, private logs, and unpublished runs are not included.

The six prebuilt apps, screenshots, and displayed test evidence are served from
[`apps/web/public/tdd`](../../apps/web/public/tdd/) to preserve their asset URLs.
They are published outputs, not the experiment harness or a source distribution
of each generated app. Their original license notices remain in the bundles.
Do not edit minified bundles to develop a new playground.

App frames allow scripts and pointer lock, but not same-origin access to the
parent's DOM, cookies, or storage. Route-scoped headers permit module loading
from opaque origins and restrict the apps' requests to local assets. Preserve
these protections when curating the showcase into another site.

## Use the skill on your own app

Copy the **entire** `.github/skills/tdd-md1` folder, including `kit/`, into your
agent's supported skills directory. Ask it to turn your plan into a frozen
test suite, calibrate judgment checks, then build against the tests. See
[using skills](../../docs/adding-a-skill.md#use-a-skill).

The standalone kit requires Node 20+ and `@playwright/test` in the target
project. Configure your own `MD1_ENDPOINT` (full `/systemone` URL),
`MD1_DEPLOYMENT`, and Azure CLI login or `MD1_API_KEY`; the skill describes
mapping the local site's Foundry configuration. It does not read `.env.local`
automatically. Live calibration and journeys send evidence to Foundry and may
incur charges; get approval first. No hosted account is involved.

## Offline validation

From `apps/web`:

```bash
npm test -- ../../playgrounds/software_factory src/lib/demos.test.ts src/app/page.test.tsx
npm run lint
npm run typecheck
npm run build
```

Ported from pi-demos main revision
`246e90f`, preserving the published three comparisons and their asset URLs.
Public adaptations are the community navigation, colocated imports, visible
test-download errors/retry, a scrollable Judge table on phones, and the kit's
Foundry `image:<asset-name>` references.
