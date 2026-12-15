# Adding a playground

Use [Query router](../playgrounds/query_router/README.md) as the working example.
Keep the existing Next.js + FastAPI architecture; no package/plugin framework is
required.

1. Define the example's application decision, input, typed questions, policy,
   expected outcomes, and model requirements. Use
   [Hillclimb MD1](../.github/skills/hillclimb-md1/SKILL.md) for decision design.
2. Create `playgrounds/<name>/`, using a Python-compatible snake_case name.
   Put domain React components, CSS, schemas/state, and their tests in
   `frontend/`. Reuse `Playground`, `PlaygroundPanels`,
   `SpecEditor`, design tokens, fonts, and theme controls. Do not fork their CSS
   to introduce a second visual style. Keep domain CSS namespaced.
3. Export the page and metadata from `frontend/page.tsx`, then add a thin
   re-export under `apps/web/src/app/(playground)/demos/<hyphenated-id>/page.tsx`:
   ```tsx
   export { default, metadata } from "@playgrounds/my_playground/frontend/page";
   ```
   Keep provider calls server-side. The browser uses the shared `request()`
   helper and the same-origin API bridge.
4. Put Python questions, schemas, policy, routes, and `test_*.py` files in
   `playgrounds/<name>/backend/`, with `__init__.py` in the playground and backend
   folders. Import it as `playgrounds.<name>.backend`. Use the shared Foundry
   adapter and error handling; do not reimplement transport inside a playground.
5. Register the router explicitly in the API composition root and add its exact
   method/path pairs to the local web bridge allowlist. Expose only its own
   routes, not unrelated routes from a shared router.
   For a decision lab, put its questions, examples, and policy in
   `backend/profile.py` and explicitly register the profile in
   `apps/api/src/decision_playgrounds/shared/decision_labs/profiles.py`. Reuse the
   shared `DecisionLab` UI and batch engine rather than copying them.
6. Add `playgrounds/<name>/playground.json` and a README. Follow the existing
   manifest shape: stable ID, route, release stage, capabilities, frontend,
   backend, and test locations. Add a validated manifest import and explicit icon
   in `apps/web/src/lib/demos.ts`; do not dynamically import code from JSON.
   `source`, `frontend`, `backend`, and domain test paths must point inside the
   playground folder. Link users to that folder, not a separate source-map page.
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

Keep implementations in their playground folders. The `apps/web` and `apps/api`
roots own framework adapters and genuinely shared infrastructure, not scattered
domain implementations. The manifest is metadata, not an executable plugin.
Shared engines can serve multiple playgrounds; each playground still owns its
entry point, questions, examples, policy, and domain tests. Add shared helpers
only for real reuse. Keep host controls in the shell.
Avoid duplicating catalog descriptions or copying entire dependency manifests.
Use the root npm workspace lock and root uv lock after intentional dependency
changes. Do not introduce a dependency manifest for each playground.

Run a single domain's checks:

```bash
uv run pytest playgrounds/query_router
cd apps/web
npm test -- ../../playgrounds/query_router
```

Full `make check` covers both app infrastructure and every playground folder.
Framework-served static datasets remain in `apps/web/public` so their URLs and
license notices stay stable; list any such assets in the playground guide.

A frontend-only published showcase, such as
[Software Factory](../playgrounds/software_factory/README.md), may set
`backend` to `null` and include the `static-showcase` capability. Keep its
frontend and offline tests colocated; do not create an empty backend or an API
route that returns recorded model output as if it were live inference.
