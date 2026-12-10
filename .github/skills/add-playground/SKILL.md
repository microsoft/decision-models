---
name: add-playground
description: "Add or update a local Microsoft Decision Model playground using the existing Next.js/FastAPI layout, shared visual style, server-side Foundry adapter, and offline validation."
---

# Add a playground

Read [AGENTS.md](../../../AGENTS.md), the
[contribution guide](../../../docs/adding-a-playground.md), and the
[working Query router example](../../../playgrounds/query_router/README.md).
Inspect current code and commands rather than assuming a scaffold command exists.

1. Define the application decision, expected outcomes, evidence, and required
   model capabilities. Use [Hillclimb MD1](../hillclimb-md1/SKILL.md) for question
   and policy design.
2. Reuse shared playground panels, editor, fonts, colors, theme controls, and
   browser request helper. Put domain components, CSS, state, schemas, and UI
   tests together in `playgrounds/<snake_case_name>/frontend/`; avoid a new style
   system or an abstract plugin layer.
3. Implement Python questions, input/output schemas, deterministic policy, and
   a router in that folder's `backend/`, alongside Python tests and fixtures,
   using the existing Foundry adapter. Credentials stay server-side.
4. Add a thin Next.js page, explicit Python registration, exact API bridge
   allowlist entries, manifest/catalog entry, and README beside the code.
   Re-export `frontend/page.tsx` from the framework route; import Python as
   `playgrounds.<name>.backend`. Keep hyphenated public IDs/URLs unchanged.
   Source links must target the implementation folder. Shared engines remain in
   the apps; decision labs own their profiles without forking shared execution.
5. Preserve local origin/Host checks, input bounds, cancellation, retries, and
   explicit errors. No site sign-in, hosted credits, private endpoint defaults,
   silent model fallback, or telemetry.
6. Add focused offline tests, run existing lint/typecheck/test/build commands,
   and inspect loading/result/error UI in both themes and narrow/wide windows.
   A real Foundry call is separate, billable, and requires authorized credentials.

For example, a ticket-routing playground can use SpecEditor for typed questions
and code to map validated labels to queues. It should not copy a hosted account
menu or implement a second Foundry HTTP client.

Explain changed files, validation evidence, optional deployments, and limitations.
Do not publish, push, or deploy unless requested.
