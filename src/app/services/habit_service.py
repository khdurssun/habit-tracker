from datetime import date, timedelta
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from src.app.models.habit import Habit, HabitLog  # проверь имена классов в models/habit.py
from src.app.repositories.habit_repo import HabitRepository  # проверь имя класса в habit_repo.py
from src.app.schemas.habit import HabitCreate, HabitLogCreate, HabitUpdate


class HabitNotFoundError(Exception):
    """Привычка не найдена."""


class HabitService:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = HabitRepository(session)

    async def create_habit(self, payload: HabitCreate) -> Habit:
        habit = Habit(
            title=payload.title,
            description=payload.description,
            target_per_day=payload.target_per_day,
            is_active=payload.is_active,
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
        only_active: bool = False,
    ) -> list[Habit]:
        return await self._repo.get_all(
            limit=limit,
            offset=offset,
            only_active=only_active,
        )

    async def update_habit(self, habit_id: UUID, payload: HabitUpdate) -> Habit:
        habit = await self.get_habit(habit_id)
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return habit
        updated = await self._repo.update(habit, updates)
        await self._session.commit()
        await self._session.refresh(updated)
        return updated

    async def delete_habit(self, habit_id: UUID) -> None:
        habit = await self.get_habit(habit_id)
        await self._repo.delete(habit)
        await self._session.commit()

    async def log_habit(self, habit_id: UUID, payload: HabitLogCreate) -> HabitLog:
        await self.get_habit(habit_id)
        existing = await self._repo.get_log_by_habit_and_date(habit_id, payload.log_date)

        if existing is not None:
            existing.completed_count += payload.completed_count
            if payload.note is not None:
                existing.note = payload.note
            await self._session.commit()
            await self._session.refresh(existing)
            return existing

        log = HabitLog(
            habit_id=habit_id,
            log_date=payload.log_date,
            completed_count=payload.completed_count,
            note=payload.note,
        )
        created = await self._repo.add_log(log)
        await self._session.commit()
        await self._session.refresh(created)
        return created

    async def get_current_streak(self, habit_id: UUID, *, as_of: date | None = None) -> int:
        habit = await self.get_habit(habit_id)
        logs = await self._repo.list_logs(habit_id)

        completed_dates = {
            item.log_date
            for item in logs
            if item.completed_count >= habit.target_per_day
        }
        if not completed_dates:
            return 0

        cursor = as_of or date.today()
        if cursor not in completed_dates and (cursor - timedelta(days=1)) in completed_dates:
            cursor = cursor - timedelta(days=1)

        streak = 0
        while cursor in completed_dates:
            streak += 1
            cursor -= timedelta(days=1)
        return streak