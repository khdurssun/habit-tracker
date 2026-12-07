from celery import Celery

from src.app.core.config import settings

celery_app = Celery(
    "habit_tracker",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["src.app.tasks.habit_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)