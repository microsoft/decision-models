from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

IMAGE_ROUTES = {
    "/api/image-classifier/classify",
    "/api/image-classifier/boxes",
    "/api/extraction/extract",
    "/api/macro-predictor/classify",
    "/api/macro-predictor/predict",
}


class BoundedBody:
    """Bound even chunked request bodies before FastAPI parses JSON."""

    def __init__(self, app: ASGIApp, max_bytes: int):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] in {"GET", "HEAD"}:
            await self.app(scope, receive, send)
            return
        body = bytearray()
        limit = 32 * 1024 * 1024 if scope["path"] in IMAGE_ROUTES else self.max_bytes
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body.extend(message.get("body", b""))
            if len(body) > limit:
                await JSONResponse(status_code=413, content={"detail": "Request body too large."})(
                    scope, receive, send
                )
                return
            if not message.get("more_body", False):
                break
        delivered = False

        async def replay() -> Message:
            nonlocal delivered
            if delivered:
                return await receive()
            delivered = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        await self.app(scope, replay, send)
