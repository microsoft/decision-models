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

The initial public slice is Query router. Other playgrounds can be added
incrementally using [the contribution guide](adding-a-playground.md). Private
Extraction and bounding-box preview services are not included.
