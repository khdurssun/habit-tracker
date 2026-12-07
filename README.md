# Habit Tracker

Веб-приложение для ежедневного трекинга привычек, контроля серий (`streak`) и визуализации прогресса. Построено на асинхронном **FastAPI**, **PostgreSQL**, **Redis** + **Celery** и реактивном интерфейсе на **React + Vite + Tailwind CSS**, упакованном в **Docker Compose** за **Nginx**.

---

## Возможности

* **Управление привычками (CRUD):**
  * Создание привычек с названием и необязательным описанием (`POST /api/v1/habits`).
  * Просмотр списка с пагинацией (`GET /api/v1/habits?limit=...&offset=...`).
  * Редактирование названия и описания прямо в карточке (`PATCH /api/v1/habits/{habit_id}`).
  * Удаление привычек (`DELETE /api/v1/habits/{habit_id}`).
* **Ежедневные отметки и серии:**
  * Фиксация выполнения привычки за выбранную дату (`POST /api/v1/habits/{habit_id}/logs` с `completed_date`).
  * Автоматический расчёт текущей серии (`current_streak`), лучшего рекорда (`best_streak`) и даты последней отметки (`last_completed_date`).
  * Отдельный расчёт текущей серии на дату (`GET /api/v1/habits/{habit_id}/streak?as_of=YYYY-MM-DD`).
* **Анимации и интерфейс «Ритм дня»:**
  * Кольцо дневного прогресса с процентом выполнения, счётчиками рекордов и суммы серий.
  * Пружинные микро-анимации карточек, чекбокса выполнения и иконки серии.
  * Фильтры (`Все`, `На сегодня`, `Сделано`) и быстрый поиск по названию и описанию.
* **Фоновые задачи и инфраструктура:**
  * Асинхронный слой работы с БД на SQLAlchemy (`AsyncSession`).
  * Конфигурация через `Pydantic-Settings` с динамическими переменными для Docker-сети (`POSTGRES_HOST`, `REDIS_HOST`).
  * Фоновая обработка задач через **Celery** с брокером/бэкендом на **Redis**.
  * Единая точка входа через **Nginx** (раздача статики фронтенда и проксирование `/api/v1` на бэкенд).

---

## Архитектура

```text
Браузер (:3000)
   │
   ├──▶ Nginx (web) ──▶ Статика React + Vite + Tailwind
   │        │
   │        └──▶ /api/v1/* ──▶ FastAPI (api)
   │                              ├──▶ PostgreSQL (db)
   │                              └──▶ Redis (redis) ◀── Celery Worker (worker)
```

## Стек технологий

- **Backend:** Python, FastAPI, Pydantic (Pydantic-Settings), SQLAlchemy (async), PostgreSQL
- **Фоновые задачи:** Celery, Redis
- **Frontend:** React, Vite, Tailwind CSS
- **Инфраструктура:** Docker, Docker Compose, Nginx