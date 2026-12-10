# Adding a playground

Use [Query router](../playgrounds/query-router/README.md) as the working example.
Keep the existing Next.js + FastAPI architecture; no package/plugin framework is
required.

1. Define the example's application decision, input, typed questions, policy,
   expected outcomes, and model requirements. Use
   [Hillclimb MD1](../.github/skills/hillclimb-md1/SKILL.md) for decision design.
2. Add domain React components under `apps/web/src/components/<domain>` and
   schemas/state under `apps/web/src/lib`. Reuse `Playground`, `PlaygroundPanels`,
   `SpecEditor`, design tokens, fonts, and theme controls. Do not fork their CSS
   to introduce a second visual style. Keep domain CSS namespaced.
3. Add a thin page under `apps/web/src/app/(playground)/demos/<id>/page.tsx`.
   Keep provider calls server-side. The browser uses the shared `request()`
   helper and the same-origin API bridge.
4. Put Python questions, schemas, policy, and routes in
   `apps/api/src/decision_playgrounds/playgrounds/<domain>`. Use the shared Foundry
   adapter and error handling; do not reimplement transport inside a playground.
5. Register the router explicitly in the API composition root and add its exact
   method/path pairs to the local web bridge allowlist. Expose only its own
   routes, not unrelated routes from a shared router.
6. Add `playgrounds/<id>/playground.json` and a README. Follow the existing
   manifest shape: stable ID, route, release stage, capabilities, frontend,
   backend, and test locations. Add a validated manifest import and explicit icon
   in `apps/web/src/lib/demos.ts`; do not dynamically import code from JSON.
7. Add small fixtures and focused tests for meaningful behavior and errors.
   Stub Foundry responses only in tests. No fake live results, private endpoint
   defaults, extra site sign-in, or hosted credit/quota dependencies.
8. Run targeted tests while working, then `make check` and `make build`. Compare
   light/dark and narrow/wide UI states, including loading and failure. If
   configured and authorized, verify a real Foundry call separately.

Document every required deployment and optional feature. MD1-only playgrounds
must work without a generative model deployment. Do not imply private preview
features work with the public Foundry configuration.

## Maintainability rules

Keep the familiar `apps/web` and `apps/api` source roots. The manifest/README is a
source map, not an executable plugin. Add shared helpers only for real reuse.
Keep domain questions and policy together; host controls belong in the shell.
Avoid duplicating catalog descriptions or copying entire dependency manifests.
Use package managers to update lockfiles after intentional dependency changes.
