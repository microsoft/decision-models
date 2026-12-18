"""Routes for the Holiday Playground: one small route per demo, mounted under /holiday."""

from fastapi import APIRouter

from playgrounds.holiday.carry_on.routes import router as carry_on
from playgrounds.holiday.cozy_night.routes import router as cozy_night
from playgrounds.holiday.leftover_remix.routes import router as leftover_remix
from playgrounds.holiday.potluck.routes import router as potluck

router = APIRouter(prefix="/holiday", tags=["holiday"])
for demo in (leftover_remix, carry_on, cozy_night, potluck):
    router.include_router(demo)
