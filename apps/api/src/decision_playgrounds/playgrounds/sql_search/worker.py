import datetime
import decimal
import json
import logging
import math
from collections.abc import Callable
from multiprocessing.connection import Connection

import duckdb
import pyarrow as pa

from decision_playgrounds.playgrounds.sql_search.corpus import PRODUCTS, TICKETS

BATCH_SIZE = 20
MAX_PAIRS = 500
MAX_CONTENT = 8_000
MAX_CONDITION = 1_000
MAX_RESULT_ROWS = 100
MAX_RESULT_BYTES = 1_000_000
logger = logging.getLogger(__name__)


class Evaluator:
    def __init__(self, infer: Callable[[list[tuple[str, str]]], list[float]]):
        self.infer = infer
        self.cache: dict[tuple[str, str], float] = {}
        self.cache_hits = 0

    def probabilities(self, contents: list, conditions: list) -> list[float | None]:
        pairs = []
        for content, condition in zip(contents, conditions, strict=True):
            if content is None or condition is None:
                pairs.append(None)
                continue
            if not content.strip() or len(content) > MAX_CONTENT:
                raise ValueError("MD1 content must be nonblank and at most 8000 characters.")
            if not condition.strip() or len(condition) > MAX_CONDITION:
                raise ValueError("MD1 condition must be nonblank and at most 1000 characters.")
            pairs.append((content, condition))
        missing = list(
            dict.fromkeys(pair for pair in pairs if pair is not None and pair not in self.cache)
        )
        if len(self.cache) + len(missing) > MAX_PAIRS:
            raise ValueError(
                "The query exceeds the 500 unique content/condition evaluation budget."
            )
        self.cache_hits += sum(pair is not None for pair in pairs) - len(missing)
        for start in range(0, len(missing), BATCH_SIZE):
            batch = missing[start : start + BATCH_SIZE]
            values = self.infer(batch)
            if len(values) != len(batch):
                raise ValueError("MD1 returned the wrong number of probabilities.")
            for pair, value in zip(batch, values, strict=True):
                if isinstance(value, bool) or not math.isfinite(value) or not 0 <= value <= 1:
                    raise ValueError("MD1 returned an invalid probability.")
                self.cache[pair] = value
        return [None if pair is None else self.cache[pair] for pair in pairs]

    def prob(self, contents: pa.ChunkedArray, conditions: pa.ChunkedArray) -> pa.Array:
        return pa.array(
            self.probabilities(contents.to_pylist(), conditions.to_pylist()), type=pa.float64()
        )

    def predicate(
        self,
        contents: pa.ChunkedArray,
        conditions: pa.ChunkedArray,
        thresholds: pa.ChunkedArray,
    ) -> pa.Array:
        content, condition, threshold = (
            contents.to_pylist(),
            conditions.to_pylist(),
            thresholds.to_pylist(),
        )
        for index, value in enumerate(threshold):
            if value is None or content[index] is None or condition[index] is None:
                content[index] = None
            elif not math.isfinite(value) or not 0 <= value <= 1:
                raise ValueError("MD1 threshold must be finite and between 0 and 1.")
        probabilities = self.probabilities(content, condition)
        return pa.array(
            [
                None if value is None else value >= limit
                for value, limit in zip(probabilities, threshold, strict=True)
            ],
            type=pa.bool_(),
        )


def register_functions(connection: duckdb.DuckDBPyConnection, evaluator: Evaluator) -> None:
    registered = []
    try:
        connection.create_function(
            "md1_prob",
            evaluator.prob,
            ["VARCHAR", "VARCHAR"],
            "DOUBLE",
            type="arrow",
            null_handling="special",
            side_effects=True,
        )
        registered.append("md1_prob")
        connection.create_function(
            "_md1",
            evaluator.predicate,
            ["VARCHAR", "VARCHAR", "DOUBLE"],
            "BOOLEAN",
            type="arrow",
            null_handling="special",
            side_effects=True,
        )
        registered.append("_md1")
        connection.execute(
            "CREATE TEMP MACRO md1(content, condition, threshold := 0.5) "
            "AS _md1(content, condition, threshold)"
        )
    except Exception:
        for name in reversed(registered):
            connection.remove_function(name)
        raise


def database(evaluator: Evaluator) -> duckdb.DuckDBPyConnection:
    connection = duckdb.connect(
        config={
            "enable_external_access": False,
            "autoload_known_extensions": False,
            "autoinstall_known_extensions": False,
            "threads": 1,
            "memory_limit": "128MB",
            "lock_configuration": True,
        }
    )
    try:
        connection.execute(
            "CREATE TABLE tickets(id INTEGER, subject VARCHAR, body VARCHAR, product VARCHAR, "
            "status VARCHAR, created_at DATE)"
        )
        connection.executemany(
            "INSERT INTO tickets VALUES (?, ?, ?, ?, ?, ?)",
            [list(row.values()) for row in TICKETS],
        )
        connection.execute("CREATE TABLE products(name VARCHAR, team VARCHAR)")
        connection.executemany(
            "INSERT INTO products VALUES (?, ?)", [list(row.values()) for row in PRODUCTS]
        )
        register_functions(connection, evaluator)
        return connection
    except Exception:
        connection.close()
        raise


def json_value(value):
    if value is None or isinstance(value, str | bool):
        return value
    if isinstance(value, int):
        return value if abs(value) <= 9_007_199_254_740_991 else str(value)
    if isinstance(value, float) and math.isfinite(value):
        return value
    if isinstance(value, datetime.date | datetime.datetime):
        return value.isoformat()
    if isinstance(value, decimal.Decimal):
        return str(value)
    raise ValueError("The query returned an unsupported or non-finite result value.")


def run_sql(sql: str, evaluator: Evaluator) -> dict:
    with database(evaluator) as connection:
        result = connection.execute(sql)
        columns = [{"name": col[0], "type": str(col[1])} for col in result.description]
        raw_rows = result.fetchmany(MAX_RESULT_ROWS + 1)
        rows = []
        size = len(json.dumps(columns).encode())
        truncated = len(raw_rows) > MAX_RESULT_ROWS
        for row in raw_rows[:MAX_RESULT_ROWS]:
            converted = [json_value(value) for value in row]
            size += len(json.dumps(converted, ensure_ascii=True).encode())
            if size > MAX_RESULT_BYTES:
                truncated = True
                break
            rows.append(converted)
        return {
            "columns": columns,
            "rows": rows,
            "truncated": truncated,
            "evaluated_pairs": len(evaluator.cache),
            "cache_hits": evaluator.cache_hits,
        }


def execute_worker(pipe: Connection, sql: str) -> None:
    def infer(pairs: list[tuple[str, str]]) -> list[float]:
        pipe.send({"kind": "infer", "pairs": pairs})
        message = pipe.recv()
        if message["kind"] == "error":
            raise ValueError(message["detail"])
        return message["probabilities"]

    try:
        pipe.send({"kind": "result", "result": run_sql(sql, Evaluator(infer))})
    except (duckdb.Error, ValueError) as exc:
        pipe.send({"kind": "error", "detail": str(exc)[:2000]})
    except Exception:
        logger.exception("SQL worker failed.")
        pipe.send({"kind": "error", "detail": "The SQL execution worker failed."})
    finally:
        pipe.close()
