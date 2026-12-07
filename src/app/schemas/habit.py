from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class HabitBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    target_per_day: int = Field(default=1, ge=1, le=100)
    is_active: bool = True


class HabitCreate(HabitBase):
    pass


class HabitUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    target_per_day: int | None = Field(default=None, ge=1, le=100)
    is_active: bool | None = None


class HabitLogCreate(BaseModel):
    log_date: date = Field(default_factory=date.today)
    completed_count: int = Field(default=1, ge=1, le=1000)
    note: str | None = Field(default=None, max_length=500)


class HabitLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    habit_id: UUID
    log_date: date
    completed_count: int
    note: str | None
    created_at: datetime


class HabitResponse(HabitBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    updated_at: datetime | None = None