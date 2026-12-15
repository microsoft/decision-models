# SQL Search

Open `/demos/sql-search` after the [local setup](../../README.md#local-playgrounds).
The first example runs ordinary SQL without any credentials. Other examples
use `md1_prob(content, condition)` and `md1(content, condition, threshold)` to
evaluate meaning with your text-capable MD1 deployment.

- [UI](frontend/sql-search-lab.tsx) and [page](frontend/page.tsx)
- [Bounded worker and semantic execution](backend)
- [Browser contracts](frontend/sql-search.ts) and [SQL editor](frontend/editor)
- [Domain tests](backend/test_sql_search.py)
- [Standalone helper](../../apps/web/public/sql-search/md1_duckdb.py)

The corpus is synthetic. The playground allows read-only SQL over its own
tables in an isolated DuckDB worker, with external access disabled, at most
500 evaluated pairs, 100 returned rows, two concurrent workers, and a 60-second
deadline. Cancellation stops the worker; model usage already sent may still be
billable. `LIMIT` does not bound inference. The question editor changes the Noul
rubric, not SQL execution policy.

The Install dialog provides a standalone Python helper. Export
`FOUNDRY_ENDPOINT` and `FOUNDRY_DEPLOYMENT` and run `az login` before using it.
It has no resource defaults and does not load `.env.local` automatically.
Unlike the playground, it accepts trusted SQL without sandboxing.

See [contributing](../../CONTRIBUTING.md) and
[Hillclimb MD1](../../.github/skills/hillclimb-md1/SKILL.md).
