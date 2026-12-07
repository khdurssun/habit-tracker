from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.core.db import get_db_session
from src.app.schemas.habit import (
    HabitCreate,
    HabitLogCreate,
    HabitLogResponse,
    HabitResponse,
    HabitUpdate,
)
from src.app.services.habit_service import HabitNotFoundError, HabitService

router = APIRouter(prefix="/habits", tags=["habits"])


def get_habit_service(session: AsyncSession = Depends(get_db_session)) -> HabitService:
    return HabitService(session)


@router.post("", response_model=HabitResponse, status_code=status.HTTP_201_CREATED)
async def create_habit(
    payload: HabitCreate,
    service: HabitService = Depends(get_habit_service),
) -> HabitResponse:
    habit = await service.create_habit(payload)
    return HabitResponse.model_validate(habit)


@router.get("", response_model=list[HabitResponse])
async def list_habits(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    service: HabitService = Depends(get_habit_service),
) -> list[HabitResponse]:
    habits = await service.list_habits(limit=limit, offset=offset)
    return [HabitResponse.model_validate(item) for item in habits]


@router.get("/{habit_id}", response_model=HabitResponse)
async def get_habit(
    habit_id: UUID,
    service: HabitService = Depends(get_habit_service),
) -> HabitResponse:
    try:
        habit = await service.get_habit(habit_id)
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return HabitResponse.model_validate(habit)


@router.patch("/{habit_id}", response_model=HabitResponse)
async def update_habit(
    habit_id: UUID,
    payload: HabitUpdate,
    service: HabitService = Depends(get_habit_service),
) -> HabitResponse:
    try:
        habit = await service.update_habit(habit_id, payload)
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return HabitResponse.model_validate(habit)


@router.delete("/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_habit(
    habit_id: UUID,
    service: HabitService = Depends(get_habit_service),
) -> None:
    try:
        await service.delete_habit(habit_id)
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post(
    "/{habit_id}/logs",
    response_model=HabitLogResponse,
    status_code=status.HTTP_201_CREATED,
)
async def log_habit(
    habit_id: UUID,
    payload: HabitLogCreate,
    service: HabitService = Depends(get_habit_service),
) -> HabitLogResponse:
    try:
        log = await service.log_habit(habit_id, payload)
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return HabitLogResponse.model_validate(log)


@router.get("/{habit_id}/streak")
async def get_habit_streak(
    habit_id: UUID,
    as_of: date | None = None,
    service: HabitService = Depends(get_habit_service),
) -> dict[str, int | UUID]:
    try:
        streak = await service.get_current_streak(habit_id, as_of=as_of)
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return {"habit_id": habit_id, "current_streak": streak}