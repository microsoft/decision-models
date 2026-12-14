import asyncio
from collections.abc import Coroutine
from typing import Any

from fastapi import Request

from decision_playgrounds.core.errors import ServiceError


async def _disconnected(request: Request) -> None:
    while (await request.receive())["type"] != "http.disconnect":
        pass


async def run_until_disconnect[T](
    request: Request, operation: Coroutine[Any, Any, T], *, message: str
) -> T:
    execution = asyncio.create_task(operation)
    disconnected = asyncio.create_task(_disconnected(request))
    try:
        done, _ = await asyncio.wait({execution, disconnected}, return_when=asyncio.FIRST_COMPLETED)
        if disconnected in done:
            await disconnected
            raise ServiceError(499, message)
        return await execution
    finally:
        for task in (execution, disconnected):
            if not task.done():
                task.cancel()
        await asyncio.gather(execution, disconnected, return_exceptions=True)
