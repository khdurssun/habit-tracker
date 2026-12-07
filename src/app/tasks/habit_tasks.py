import asyncio
import selectors
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from src.app.core.celery_app import celery_app
from src.app.core.config import settings
from src.app.services.habit_service import HabitNotFoundError, HabitService


async def _recalculate_streak_async(habit_id: UUID) -> int:
    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )
    try:
        async with session_factory() as session:
            service = HabitService(session)
            await service._invalidate_streak_cache(habit_id)
            habit = await service.get_habit(habit_id)
            streak = await service.get_current_streak(habit_id)
            habit.current_streak = streak
            if streak > habit.best_streak:
                habit.best_streak = streak
            await session.commit()
            return streak
    finally:
        await engine.dispose()


def _run_async(coro) -> int:
    loop = asyncio.SelectorEventLoop(selectors.SelectSelector())
    try:
        asyncio.set_event_loop(loop)
        return loop.run_until_complete(coro)
    finally:
        loop.close()


@celery_app.task(name="habits.recalculate_streak")
def recalculate_habit_streak(habit_id: str) -> dict[str, int | str]:
    try:
        streak = _run_async(_recalculate_streak_async(UUID(habit_id)))
    except HabitNotFoundError:
        return {"habit_id": habit_id, "status": "not_found"}
    return {"habit_id": habit_id, "current_streak": streak}