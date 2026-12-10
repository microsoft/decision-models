import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

from decision_playgrounds.core.errors import ServiceError

MAX_SQL_BYTES = 16_384
FUNCTIONS = {
    "and",
    "or",
    "md1",
    "md1_prob",
    "count",
    "sum",
    "avg",
    "min",
    "max",
    "abs",
    "round",
    "lower",
    "upper",
    "length",
    "concat",
    "concat_ws",
    "coalesce",
    "nullif",
    "cast",
    "try_cast",
    "substring",
    "trim",
    "like",
    "ilike",
    "case",
    "if",
    "row_number",
    "rank",
    "dense_rank",
}
BLOCKED_NODES = {
    "Into",
    "Command",
    "Pragma",
    "Attach",
    "Detach",
    "Copy",
    "Create",
    "Drop",
    "Insert",
    "Update",
    "Delete",
    "Merge",
    "Alter",
    "Set",
    "Use",
    "Transaction",
    "Commit",
    "Rollback",
    "Lock",
    "Pivot",
    "Unpivot",
}


def validate_sql(sql: str) -> str:
    if not sql.strip() or len(sql.encode()) > MAX_SQL_BYTES:
        raise ServiceError(400, "SQL must be nonblank and at most 16 KiB.")
    try:
        statements = sqlglot.parse(sql, read="duckdb")
    except SqlglotError as exc:
        raise ServiceError(400, "Cannot parse SQL. Use DuckDB SELECT syntax.") from exc
    if len(statements) != 1 or not isinstance(statements[0], exp.Select | exp.Union):
        raise ServiceError(400, "Only one read-only SELECT statement is allowed.")
    tree = statements[0]
    ctes = {cte.alias for cte in tree.find_all(exp.CTE)}
    for node in tree.walk():
        if type(node).__name__ in BLOCKED_NODES:
            raise ServiceError(400, "This SQL operation is not permitted in the playground.")
        if isinstance(node, exp.With) and node.args.get("recursive"):
            raise ServiceError(400, "Recursive CTEs are not supported.")
        if isinstance(node, exp.Table):
            if (
                not isinstance(node.this, exp.Identifier)
                or node.db
                or node.catalog
                or node.name not in {"tickets", "products"} | ctes
            ):
                raise ServiceError(400, "Only tickets, products and read-only CTEs are available.")
        if isinstance(node, exp.Func):
            name = node.name.lower() if isinstance(node, exp.Anonymous) else node.sql_name().lower()
            if name not in FUNCTIONS:
                raise ServiceError(400, f"SQL function {name[:80]} is not enabled.")
        if isinstance(node, exp.Dot):
            raise ServiceError(400, "Qualified function calls and object access are not supported.")
    # Execute the original parsed statement, not a textual rewrite of model calls.
    return sql
