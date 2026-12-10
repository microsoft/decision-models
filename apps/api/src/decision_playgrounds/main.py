import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from decision_playgrounds.core.config import Settings
from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import Foundry
from decision_playgrounds.core.http import track_pi_calls
from decision_playgrounds.core.request_body import BoundedBody
from decision_playgrounds.playgrounds.classifier.router import router as classifier_router
from decision_playgrounds.playgrounds.computer_use.router import router as computer_router
from decision_playgrounds.playgrounds.decision_labs.batch import LocalBatches
from decision_playgrounds.playgrounds.decision_labs.router import router as decision_router
from decision_playgrounds.playgrounds.extraction.router import router as extraction_router
from decision_playgrounds.playgrounds.image_classifier.router import router as image_router
from decision_playgrounds.playgrounds.sql_search.router import router as sql_router
from decision_playgrounds.playgrounds.sql_search.service import SQLSearch

logger = logging.getLogger(__name__)
MAX_BODY_BYTES = 300_000


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    web_origin = f"http://127.0.0.1:{settings.web_port}"

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(
            timeout=settings.provider_timeout_seconds,
            follow_redirects=False,
            limits=httpx.Limits(keepalive_expiry=60),
        ) as client:
            app.state.system_one = Foundry(settings, client)
            app.state.sql_search = SQLSearch(app.state.system_one)
            app.state.decision_batches = LocalBatches(settings.local_data_dir / "batches.sqlite3")
            try:
                yield
            finally:
                await app.state.sql_search.close()
                await app.state.decision_batches.close()

    app = FastAPI(title="Decision Model playgrounds", lifespan=lifespan)
    app.add_middleware(BoundedBody, max_bytes=MAX_BODY_BYTES)

    @app.middleware("http")
    async def local_boundary(request: Request, call_next):
        if request.headers.get("host") != f"127.0.0.1:{settings.api_port}":
            return JSONResponse(status_code=403, content={"detail": "Loopback Host required."})
        origin = request.headers.get("origin")
        if (origin is not None and origin != web_origin) or request.headers.get(
            "sec-fetch-site"
        ) == "cross-site":
            return JSONResponse(status_code=403, content={"detail": "Local origin required."})
        if request.method not in {"GET", "HEAD"}:
            if request.headers.get("content-type", "").split(";")[0] != "application/json":
                return JSONResponse(status_code=415, content={"detail": "Use application/json."})
        with track_pi_calls() as timings:
            response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        if timings:
            response.headers["Server-Timing"] = f"pi;dur={sum(timings):.3f}"
        return response

    @app.exception_handler(ServiceError)
    async def service_error(request: Request, exc: ServiceError):
        logger.warning("Playground request failed: status=%s code=%s", exc.status, exc.code)
        return JSONResponse(
            status_code=exc.status,
            content={"detail": exc.message, **({"code": exc.code} if exc.code else {})},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        fields = ", ".join(".".join(map(str, error["loc"])) for error in exc.errors())
        return JSONResponse(
            status_code=422, content={"detail": f"Invalid request fields: {fields}."}
        )

    @app.get("/api/health")
    async def health():
        return {"status": "ok"}

    @app.get("/api/configuration")
    async def configuration():
        return {"configured": settings.configured, "authentication": "azure_cli"}

    app.include_router(classifier_router, prefix="/api")
    app.include_router(decision_router, prefix="/api")
    app.include_router(computer_router, prefix="/api")
    app.include_router(sql_router, prefix="/api")
    app.include_router(image_router, prefix="/api")
    app.include_router(extraction_router, prefix="/api")
    return app


app = create_app()
