from contextlib import asynccontextmanager

from fastapi import FastAPI

from src.app.api.v1.habits import router as habits_router
from src.app.core.redis import close_redis


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await close_redis()


app = FastAPI(title="Habit Tracker API", lifespan=lifespan)
app.include_router(habits_router, prefix="/api/v1")