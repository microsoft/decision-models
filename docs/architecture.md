# Local playground architecture

```text
Browser: React playground + shared editors/styles
    -> Next.js same-origin, bounded API bridge
    -> FastAPI domain route + code policy
    -> shared Foundry adapter + async TypeSafe SDK + cached Azure CLI token
    -> developer's Foundry deployment
```

The browser never receives provider credentials. Both servers bind to
`127.0.0.1`; Host/origin checks and JSON-only bounded mutation requests protect
the local credential boundary. This is a local development application, not an
unauthenticated network service. Do not expose it through a public tunnel or
change its bind address without designing an authentication boundary.

`scripts/local.py` reads root `.env.local` through the shared Python settings,
passes only port configuration to Next.js, checks port availability, starts
both servers, waits for health responses, and cleans up its own process groups.
Use `make dev` or `make start`; these keep custom ports consistent between apps.
The API reloads configuration when restarted; restart after changing `.env.local`.

There is no product telemetry, customer identity, account/quota status endpoint,
Cosmos database, or OAuth dependency. Model usage comes from the configured
Foundry resource. Transport preserves bounded rate-limit retries, safe
connection retries, response validation, cancellation, and explicit errors.

The Foundry adapter reuses one `AsyncTypeSafeClient` with a custom transport that
borrows the application's HTTPX connection pool. That transport owns retry
safety, timeouts, timing, and sanitized errors; SDK retries and compression are
disabled rather than layering a second execution policy on top. Azure tokens
are supplied at dispatch, with one refresh after rejection.

Multimodal requests use the SDK's `extra_body` option for Foundry's JSON/base64
`assets`, not its multipart image helpers. A custom SDK response model validates
the envelope without discarding optional answer fields or additional usage
metadata; each domain retains its existing typed answer and probability checks.
SDK wire-body debug logs are suppressed so prompts and responses stay out of
transport diagnostics. New playgrounds use this adapter, not their own SDK client.

Each playground has one source directory, with its implementation rather than
only a README pointing into the apps:

```text
playgrounds/query_router/
  README.md
  playground.json
  frontend/                 # Page, components, CSS, state, schemas, UI tests
  backend/                  # Questions, routes, policy, fixtures, Python tests
apps/web/                   # Next.js adapters, catalog, shared UI and API bridge
apps/api/                   # FastAPI composition, Foundry core, shared engines
```

Folder names are Python identifiers; route IDs remain hyphenated. Next.js pages
explicitly re-export a playground's `frontend/page.tsx`. Python directly imports
`playgrounds.<name>.backend`; the API wheel packages the same source folders and
editable installs expose them without copying or runtime module loading.
The root Python project packages both the API core and the playgrounds; its
`pyproject.toml` and `uv.lock` live at the repository root. The root npm workspace
hoists dependencies so both the app and external
playground components resolve one React installation. Shared domain engines
stay shared: the four decision labs each own their Python profile and page,
but reuse one React workspace and durable batch implementation.
Multimodal owns Food Profiler as a subfeature in the same folder.
Static datasets served at existing URLs remain in `apps/web/public`.
Software Factory is frontend-only: its colocated comparison UI uses published
data and sandboxed builds under `apps/web/public/tdd`, not a Python route or the
internal experimental harness. Its manifest explicitly sets `backend` to `null`.

Portable domain UI/logic can be copied into a hosting app; that app must apply its own
authentication, quotas, telemetry, and curated route registration around it.
Do not add those hosting services to this local application.

The catalog explicitly registers Query router, four decision labs, SQL Search,
Computer use, Multimodal (including Food Profiler), and Software Factory.
All supported inference uses the same developer-configured Foundry adapter.

Decision-lab batches persist admission and item results in an ignored local
SQLite file before dispatch. Reconnecting with the same execution ID never
repeats inference, even after restart. Interrupted executions expose saved
results and a visible error; they are not automatically restarted. Shared
concurrency and time/history bounds keep local execution finite.
See [the batch guide](../playgrounds/code_reviewer/README.md).

SQL runs in its own bounded worker process with DuckDB external access disabled.
Browser and API mutation limits remain 300 KB for text routes; only explicitly
listed image routes accept up to 32 MiB, with smaller per-image/schema limits.
User-provided hosted slide assets are replaced with redistributable synthetic
fixtures. Use [the contribution guide](adding-a-playground.md) for additional ports.
