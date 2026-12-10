import asyncio
import math
from unittest.mock import AsyncMock
from uuid import uuid4

import duckdb
import httpx
import pytest
from fastapi import Request
from fastapi.testclient import TestClient

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.main import create_app
from decision_playgrounds.playgrounds.sql_search import service as service_module
from decision_playgrounds.playgrounds.sql_search.corpus import EXAMPLES, TICKETS
from decision_playgrounds.playgrounds.sql_search.policy import validate_sql
from decision_playgrounds.playgrounds.sql_search.questions import (
    SQLQuestions,
    questions_for,
)
from decision_playgrounds.playgrounds.sql_search.router import QueryRequest, query
from decision_playgrounds.playgrounds.sql_search.service import SQLSearch
from decision_playgrounds.playgrounds.sql_search.worker import Evaluator, run_sql


def fake_infer(pairs):
    return [0.8 if "two settled charges" in content else 0.2 for content, _ in pairs]


def test_real_udfs_batch_cache_and_thresholds():
    batches = []

    def infer(pairs):
        batches.append(pairs)
        return fake_infer(pairs)

    evaluator = Evaluator(infer)
    result = run_sql(
        "SELECT id, md1_prob(body, 'duplicate') AS p, md1(body, 'duplicate', 0.8) AS yes, "
        "md1(body, 'duplicate') AS default_yes FROM tickets ORDER BY id",
        evaluator,
    )
    assert len(result["rows"]) == 100
    assert result["truncated"]
    assert result["rows"][0] == [1, 0.8, True, True]
    assert result["rows"][1] == [2, 0.2, False, False]
    assert sum(map(len, batches)) == 150
    assert max(map(len, batches)) == 20
    assert len(batches) == 8
    assert evaluator.cache_hits == 300
    assert all(("duplicate" == condition for batch in batches for _, condition in batch))


@pytest.mark.parametrize(
    "expression",
    [
        "md1_prob(NULL, 'q')",
        "md1_prob('body', NULL)",
        "md1(NULL, 'q')",
        "md1('body', NULL)",
        "md1('body', 'q', NULL)",
    ],
)
def test_nulls_never_call_inference(expression):

    def infer(_):
        pytest.fail("NULL must not consume inference.")

    assert run_sql(f"SELECT {expression}", Evaluator(infer))["rows"] == [[None]]


@pytest.mark.parametrize(
    "expression",
    [
        "md1('body','q', -0.1)",
        "md1('body','q', 1.1)",
        "md1('body','q', 'NaN'::DOUBLE)",
        "md1_prob('body', '')",
        "md1_prob('', 'q')",
    ],
)
def test_invalid_inputs_fail_before_paid_calls(expression):

    def infer(_):
        pytest.fail("Invalid input must not consume inference.")

    with pytest.raises(duckdb.Error):
        run_sql(f"SELECT {expression}", Evaluator(infer))


def test_probability_validation_and_budget():
    with pytest.raises(ValueError, match="budget"):
        Evaluator(fake_infer).probabilities([str(i) for i in range(501)], ["q"] * 501)
    for probability in (math.nan, math.inf, -0.1, 1.1, True):
        with pytest.raises(ValueError, match="probability"):
            Evaluator(lambda _, p=probability: [p]).probabilities(["body"], ["q"])


def test_engine_blocks_external_access_even_without_query_policy():
    for sql in (
        "SELECT * FROM read_csv('/tmp/sql-search-forbidden.csv')",
        "SET enable_external_access=true",
        "INSTALL httpfs",
    ):
        with pytest.raises(duckdb.Error):
            run_sql(sql, Evaluator(fake_infer))


def test_prefilter_multiple_conditions_and_transport_failure():
    evaluator = Evaluator(fake_infer)
    result = run_sql(
        "WITH candidates AS (SELECT * FROM tickets WHERE id <= 3) "
        "SELECT id, md1_prob(body,'q') AS p, md1_prob(body,'different') AS other "
        "FROM candidates ORDER BY id",
        evaluator,
    )
    assert result["evaluated_pairs"] == 6
    assert len(result["rows"]) == 3

    def failed(_):
        raise ValueError("Inference unavailable.")

    with pytest.raises(duckdb.Error, match="Inference unavailable"):
        run_sql("SELECT md1_prob(body,'q') FROM tickets LIMIT 1", Evaluator(failed))


@pytest.mark.parametrize(
    "sql",
    [
        "DELETE FROM tickets",
        "SELECT 1; SELECT 2",
        "COPY tickets TO '/tmp/a'",
        "SELECT * FROM read_csv('/tmp/a')",
        "SELECT * FROM 'https://example.com/a.parquet'",
        "SELECT * FROM information_schema.tables",
        "SELECT * FROM duckdb_settings()",
        "SELECT set_config('a','b',false)",
        "SELECT _md1('body','q',0.5)",
        "SELECT * FROM range(100000000)",
        "ATTACH ':memory:' AS other",
        "INSTALL httpfs",
        "LOAD httpfs",
        "PRAGMA version",
        "SET enable_external_access=true",
        "SELECT * INTO stolen FROM tickets",
        "WITH x AS (DELETE FROM tickets RETURNING *) SELECT * FROM x",
        "WITH RECURSIVE x AS (SELECT 1 UNION ALL SELECT * FROM x) SELECT * FROM x",
        "SELECT main.md1_prob('body','q')",
    ],
)
def test_query_policy_blocks_unsafe_sql(sql):
    with pytest.raises(ServiceError):
        validate_sql(sql)


def test_cte_join_aggregate_and_schema():
    sql = (
        "WITH candidates AS (SELECT * FROM tickets WHERE status='open') "
        "SELECT p.team, count(*) AS n FROM candidates t JOIN products p ON t.product=p.name "
        "GROUP BY p.team ORDER BY p.team"
    )
    result = run_sql(validate_sql(sql), Evaluator(fake_infer))
    assert sum(row[1] for row in result["rows"]) == 60
    assert result["evaluated_pairs"] == 0
    assert run_sql("SELECT created_at FROM tickets LIMIT 1", Evaluator(fake_infer))["rows"] == [
        ["2026-09-01"]
    ]
    assert run_sql("SELECT 9007199254740993::BIGINT", Evaluator(fake_infer))["rows"] == [
        ["9007199254740993"]
    ]


def test_row_binding_and_corpus_provenance():
    state, questions = questions_for([("first", "condition A"), ("second", "condition B")])
    assert state == {
        "rows": {
            "r0": {"content": "first", "condition": "condition A"},
            "r1": {"content": "second", "condition": "condition B"},
        }
    }
    assert "rows.r1.content" in questions["r1"]["instructions"]
    assert "rows.r1.condition" in questions["r1"]["instructions"]
    assert len(TICKETS) == 150
    assert all(
        set(row) == {"id", "subject", "body", "product", "status", "created_at"} for row in TICKETS
    )


@pytest.mark.parametrize("example", EXAMPLES, ids=[example["title"] for example in EXAMPLES])
def test_every_shipped_example_runs_through_policy_and_real_udfs(example):
    result = run_sql(validate_sql(example["sql"]), Evaluator(fake_infer))
    assert result["columns"]
    if "md1" in example["sql"]:
        assert result["evaluated_pairs"] > 0
    else:
        assert result["evaluated_pairs"] == 0


def test_api_executes_real_worker_and_surfaces_missing_pi():
    app = create_app(Settings(_env_file=None))
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        corpus = client.get("/api/sql-search/corpus").json()
        assert corpus["synthetic"] and (not corpus["model"]["configured"])
        assert len(corpus["hash"]) == 64
        assert corpus["model"]["provider"] == "pi"
        assert corpus["model"]["name"] == ""
        assert corpus["questions"]["match"]["type"] == "noul"
        assert app.state.sql_search.system_one is app.state.system_one
        result = client.post(
            "/api/sql-search/query",
            json={"execution_id": str(uuid4()), "sql": "SELECT count(*) AS n FROM tickets"},
        )
        assert result.status_code == 200, result.text
        assert result.json()["rows"] == [[150]]
        assert result.json()["requests"] == 0
        result = client.post(
            "/api/sql-search/query",
            json={
                "execution_id": str(uuid4()),
                "sql": "SELECT md1_prob(body,'q') FROM tickets LIMIT 1",
            },
        )
        assert result.status_code == 503, result.text
        assert "FOUNDRY_ENDPOINT" in result.json()["detail"]
        assert not app.state.sql_search.active


@pytest.mark.parametrize(
    "questions",
    [
        {},
        {"other": SQLQuestions.defaults().match.model_dump()},
        {"match": {"type": "choice", "instructions": "Choose.", "criteria": {"a": "A", "b": "B"}}},
        {"match": {"type": "noul", "instructions": "", "criteria": {"true": "T", "false": "F"}}},
    ],
)
def test_api_rejects_invalid_question_configuration(questions):
    with TestClient(
        create_app(Settings(_env_file=None)), base_url="http://127.0.0.1:8000"
    ) as client:
        response = client.post(
            "/api/sql-search/query",
            json={
                "execution_id": str(uuid4()),
                "sql": "SELECT md1_prob('body','q')",
                "questions": questions,
            },
        )
        assert response.status_code == 422


@pytest.mark.asyncio
async def test_disconnecting_the_original_query_cleans_up_its_worker(monkeypatch):
    settings = Settings(_env_file=None)
    app = create_app(settings)
    async with httpx.AsyncClient() as client:
        service = SQLSearch(Foundry(settings, client))

        async def wait_forever(*_):
            await asyncio.Event().wait()

        service.system_one.ask = AsyncMock(side_effect=wait_forever)
        app.state.sql_search = service
        request = Request({"type": "http", "headers": [], "app": app})
        monkeypatch.setattr(request, "is_disconnected", AsyncMock(return_value=True))
        with pytest.raises(ServiceError, match="cancelled"):
            await asyncio.wait_for(
                query(
                    QueryRequest(
                        execution_id=uuid4(), sql="SELECT md1_prob(body,'q') FROM tickets"
                    ),
                    request,
                ),
                10,
            )
        assert not service.active


@pytest.mark.asyncio
async def test_service_batching_and_cancellation():
    settings = Settings(_env_file=None, foundry_deployment="test-model")
    async with httpx.AsyncClient() as client:
        system_one = Foundry(settings, client)

        async def ask(provider, state, questions):
            assert provider == "pi"
            return ({key: {"type": "noul", "noul": 0.8} for key in questions}, {"input_tokens": 42})

        system_one.ask = AsyncMock(side_effect=ask)
        service = SQLSearch(system_one)
        result = await service.execute(uuid4(), "SELECT md1_prob(body,'q') FROM tickets")
        assert result["requests"] == 8 and result["evaluated_pairs"] == 150
        assert len(result["usage"]) == 8
        assert result["model"] == "test-model"
        assert result["provider"] == "pi"
        assert len(result["question_hash"]) == 64
        entered = asyncio.Event()

        async def blocking(*_):
            entered.set()
            await asyncio.Event().wait()

        system_one.ask = AsyncMock(side_effect=blocking)
        execution_id = uuid4()
        task = asyncio.create_task(
            service.execute(execution_id, "SELECT md1_prob(body,'q') FROM tickets")
        )
        await asyncio.wait_for(entered.wait(), 10)
        service.cancel(execution_id)
        with pytest.raises(ServiceError, match="cancelled"):
            await asyncio.wait_for(task, 5)
        assert not service.active


@pytest.mark.asyncio
async def test_deadline_duplicate_ids_quota_and_cancellation_ownership(monkeypatch):
    async with httpx.AsyncClient() as client:
        service = SQLSearch(Foundry(Settings(_env_file=None), client))
        monkeypatch.setattr(service_module, "QUERY_TIMEOUT", 0.05)
        execution_id = uuid4()
        task = asyncio.create_task(service.execute(execution_id, "SELECT 1", "user-a"))
        await asyncio.sleep(0)
        with pytest.raises(ServiceError, match="already running"):
            await service.execute(execution_id, "SELECT 1", "user-a")
        with pytest.raises(ServiceError, match="not running"):
            service.cancel(execution_id, "user-b")
        with pytest.raises(ServiceError, match="deadline"):
            await task
        assert not service.active
        service.starts = [(service_module.time.monotonic(), "user-a")] * 120
        with pytest.raises(ServiceError, match="hourly"):
            await service.execute(uuid4(), "SELECT 1", "user-a")
        service.starts = []
        entered = asyncio.Event()

        async def wait_forever(*_):
            entered.set()
            await asyncio.Event().wait()

        service.system_one.ask = AsyncMock(side_effect=wait_forever)
        monkeypatch.setattr(service_module, "QUERY_TIMEOUT", 60)
        first_id, second_id = (uuid4(), uuid4())
        first = asyncio.create_task(
            service.execute(first_id, "SELECT md1_prob(body,'q') FROM tickets", "user-a")
        )
        second = asyncio.create_task(
            service.execute(second_id, "SELECT md1_prob(body,'q') FROM tickets", "user-b")
        )
        await asyncio.sleep(0)
        with pytest.raises(ServiceError, match="already running"):
            await service.execute(uuid4(), "SELECT 1")
        await asyncio.wait_for(entered.wait(), 10)
        service.cancel(first_id, "user-a")
        service.cancel(second_id, "user-b")
        results = await asyncio.gather(first, second, return_exceptions=True)
        assert all(isinstance(result, ServiceError) for result in results)
        assert not service.active


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "usage", [{"input_tokens": True}, {"output_tokens": -1}, {"input_tokens": "2"}]
)
async def test_invalid_usage_fails_visibly(usage):
    settings = Settings(
        _env_file=None,
        foundry_endpoint="https://foundry.example/providers/microsoft",
        foundry_deployment="test-deployment",
    )
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                200, json={"answers": {"r0": {"type": "noul", "noul": 0.5}}, "usage": usage}
            )
        )
    ) as client:
        with pytest.raises(ServiceError, match="invalid token usage"):
            foundry = Foundry(settings, client)
            foundry.token.get = AsyncMock(return_value="offline-test-token")
            await SQLSearch(foundry).execute(
                uuid4(), "SELECT md1_prob(body,'q') FROM tickets WHERE id=1"
            )
