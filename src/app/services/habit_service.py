from datetime import date, timedelta
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from src.app.core.redis import get_redis
from src.app.models.habit import Habit, HabitLog
from src.app.repositories.habit_repo import HabitRepository
from src.app.schemas.habit import HabitCreate, HabitLogCreate, HabitUpdate

STREAK_CACHE_TTL_SECONDS = 300


class HabitNotFoundError(Exception):
    """Привычка не найдена."""


class HabitService:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = HabitRepository(session)

    @staticmethod
    def _streak_cache_key(habit_id: UUID) -> str:
        return f"streak:{habit_id}"

    async def _get_cached_streak(self, habit_id: UUID) -> int | None:
        try:
            redis = get_redis()
            cached = await redis.get(self._streak_cache_key(habit_id))
            if cached is not None:
                return int(cached)
        except Exception:
            return None
        return None

    async def _set_cached_streak(self, habit_id: UUID, streak: int) -> None:
        try:
            redis = get_redis()
            await redis.set(
                self._streak_cache_key(habit_id),
                str(streak),
                ex=STREAK_CACHE_TTL_SECONDS,
            )
        except Exception:
            pass

    async def _invalidate_streak_cache(self, habit_id: UUID) -> None:
        try:
            redis = get_redis()
            await redis.delete(self._streak_cache_key(habit_id))
        except Exception:
            pass

    async def create_habit(self, payload: HabitCreate) -> Habit:
        habit = Habit(
            title=payload.title,
            description=payload.description,
        )
        created = await self._repo.create(habit)
        await self._session.commit()
        await self._session.refresh(created)
        return created

    async def get_habit(self, habit_id: UUID) -> Habit:
        habit = await self._repo.get_by_id(habit_id)
        if habit is None:
            raise HabitNotFoundError(f"Habit {habit_id} not found")
        return habit

    async def list_habits(
        self,
        *,
        limit: int = 20,
        offset: int = 0,
    ) -> list[Habit]:
        return await self._repo.get_all(limit=limit, offset=offset)

    async def update_habit(self, habit_id: UUID, payload: HabitUpdate) -> Habit:
        habit = await self.get_habit(habit_id)
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return habit
        updated = await self._repo.update(habit, updates)
        await self._session.commit()
        await self._session.refresh(updated)
        await self._invalidate_streak_cache(habit_id)
        return updated

    async def delete_habit(self, habit_id: UUID) -> None:
        habit = await self.get_habit(habit_id)
        await self._repo.delete(habit)
        await self._session.commit()
        await self._invalidate_streak_cache(habit_id)

    async def log_habit(self, habit_id: UUID, payload: HabitLogCreate) -> HabitLog:
        habit = await self.get_habit(habit_id)
        existing = await self._repo.get_log_by_habit_and_date(
            habit_id, payload.completed_date
        )
        if existing is not None:
            return existing

        log = HabitLog(
            habit_id=habit_id,
            completed_date=payload.completed_date,
        )
        created = await self._repo.add_log(log)

        streak = await self.get_current_streak(habit_id, as_of=payload.completed_date)
        habit.current_streak = streak
        if streak > habit.best_streak:
            habit.best_streak = streak
        if habit.last_completed_date is None or payload.completed_date > habit.last_completed_date:
            habit.last_completed_date = payload.completed_date

        await self._session.commit()
        await self._session.refresh(created)
        await self._invalidate_streak_cache(habit_id)
        return created

    async def get_current_streak(
        self, habit_id: UUID, *, as_of: date | None = None
    ) -> int:
        await self.get_habit(habit_id)

        if as_of is None:
            cached = await self._get_cached_streak(habit_id)
            if cached is not None:
                return cached

        logs = await self._repo.list_logs(habit_id)

        completed_dates = {item.completed_date for item in logs}
        if not completed_dates:
            streak = 0
        else:
            cursor = as_of or date.today()
            if cursor not in completed_dates and (cursor - timedelta(days=1)) in completed_dates:
                cursor = cursor - timedelta(days=1)

            streak = 0
            while cursor in completed_dates:
                streak += 1
                cursor -= timedelta(days=1)

        if as_of is None:
            await self._set_cached_streak(habit_id, streak)

        return streak