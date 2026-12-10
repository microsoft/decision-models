# Local playground architecture

```text
Browser: React playground + shared editors/styles
    -> Next.js same-origin, bounded API bridge
    -> FastAPI domain route + code policy
    -> shared Foundry adapter + cached Azure CLI token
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

The source structure intentionally resembles the hosted playground's
Next.js/FastAPI implementation to minimize porting and maintenance. Portable
domain UI/logic can be copied into a hosting app; that app must apply its own
authentication, quotas, telemetry, and curated route registration around it.
Do not add those hosting services to this local application.

The catalog explicitly registers Query router, four decision labs, SQL Search,
Computer use, Multimodal (including Food Profiler), and the Extraction editor.
Private Extraction and bounding-box preview transports are not included:
those editors show their limitation and live calls return `501 preview_unavailable`.
All supported inference uses the same developer-configured Foundry adapter.

Decision-lab batches persist admission and item results in an ignored local
SQLite file before dispatch. Reconnecting with the same execution ID never
repeats inference, even after restart. Interrupted executions expose saved
results and a visible error; they are not automatically restarted. Shared
concurrency and time/history bounds keep local execution finite.
See [the batch guide](../playgrounds/code-reviewer/README.md).

SQL runs in its own bounded worker process with DuckDB external access disabled.
Browser and API mutation limits remain 300 KB for text routes; only explicitly
listed image routes accept up to 32 MiB, with smaller per-image/schema limits.
User-provided hosted slide assets are replaced with redistributable synthetic
fixtures. Use [the contribution guide](adding-a-playground.md) for additional ports.
