from fastapi import FastAPI

from src.app.api.v1.habits import router as habits_router

app = FastAPI(title="Habit Tracker API")
app.include_router(habits_router, prefix="/api/v1")