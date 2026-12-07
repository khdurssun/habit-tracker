from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.models.habit import Habit, HabitLog  


class HabitRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(self, habit_id: UUID) -> Habit | None:
        stmt = select(Habit).where(Habit.id == habit_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_all(
        self,
        *,
        limit: int = 20,
        offset: int = 0,
        only_active: bool = False,
    ) -> list[Habit]:
        stmt = select(Habit).order_by(Habit.created_at.desc())
        if only_active:
            stmt = stmt.where(Habit.is_active.is_(True))
        stmt = stmt.limit(limit).offset(offset)
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def create(self, habit: Habit) -> Habit:
        self._session.add(habit)
        await self._session.flush()
        await self._session.refresh(habit)
        return habit

    async def update(self, habit: Habit, data: dict[str, object]) -> Habit:
        for field, value in data.items():
            setattr(habit, field, value)
        await self._session.flush()
        await self._session.refresh(habit)
        return habit

    async def delete(self, habit: Habit) -> None:
        await self._session.delete(habit)
        await self._session.flush()

    async def get_log_by_habit_and_date(
        self,
        habit_id: UUID,
        log_date: date,
    ) -> HabitLog | None:
        stmt = select(HabitLog).where(
            HabitLog.habit_id == habit_id,
            HabitLog.log_date == log_date,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def add_log(self, log: HabitLog) -> HabitLog:
        self._session.add(log)
        await self._session.flush()
        await self._session.refresh(log)
        return log

    async def list_logs(
        self,
        habit_id: UUID,
        *,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> list[HabitLog]:
        stmt = select(HabitLog).where(HabitLog.habit_id == habit_id)
        if date_from is not None:
            stmt = stmt.where(HabitLog.log_date >= date_from)
        if date_to is not None:
            stmt = stmt.where(HabitLog.log_date <= date_to)
        stmt = stmt.order_by(HabitLog.log_date.desc())
        result = await self._session.execute(stmt)
        return list(result.scalars().all())