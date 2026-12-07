import { useEffect, useMemo, useState } from "react";

const API_BASE = "/api/v1";

function getTodayStr() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatReadableDate(isoDate) {
  if (!isoDate) return null;
  const [y, m, d] = String(isoDate).slice(0, 10).split("-");
  const dateObj = new Date(Number(y), Number(m) - 1, Number(d));
  if (Number.isNaN(dateObj.getTime())) return isoDate;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
  }).format(dateObj);
}

function normalizeHabit(raw) {
  const today = getTodayStr();
  const lastDate = raw.last_completed_date
    ? String(raw.last_completed_date).slice(0, 10)
    : null;

  return {
    id: raw.id,
    title: raw.title,
    description: raw.description ?? "",
    currentStreak: Number(raw.current_streak ?? 0),
    bestStreak: Number(raw.best_streak ?? 0),
    lastCompletedDate: lastDate,
    completed: lastDate === today,
    createdAt: raw.created_at,
  };
}

async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail =
          typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail);
      }
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function ProgressRing({ percent }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative flex h-14 w-14 items-center justify-center">
      <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="4"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="#34d399"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="tabular-nums absolute text-xs font-semibold text-stone-100">
        {percent}%
      </span>
    </div>
  );
}

export default function App() {
  const [habits, setHabits] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [error, setError] = useState("");

  async function loadHabits({ silent = false } = {}) {
    try {
      if (!silent) setLoading(true);
      setError("");
      const data = await requestJson(`${API_BASE}/habits?limit=100&offset=0`);
      const items = Array.isArray(data) ? data : [];
      setHabits(items.map(normalizeHabit));
    } catch (err) {
      setError(`Не удалось загрузить привычки: ${err.message}`);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadHabits();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || submitting) return;

    try {
      setSubmitting(true);
      setError("");
      await requestJson(`${API_BASE}/habits`, {
        method: "POST",
        body: JSON.stringify({
          title: cleanTitle,
          description: description.trim() || null,
        }),
      });
      setTitle("");
      setDescription("");
      await loadHabits({ silent: true });
    } catch (err) {
      setError(`Не удалось создать привычку: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleComplete(habit) {
    if (busyId !== null || habit.completed) return;

    try {
      setBusyId(habit.id);
      setError("");
      await requestJson(`${API_BASE}/habits/${habit.id}/logs`, {
        method: "POST",
        body: JSON.stringify({ completed_date: getTodayStr() }),
      });
      await loadHabits({ silent: true });
    } catch (err) {
      setError(`Не удалось отметить выполнение: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(habit) {
    setEditingId(habit.id);
    setEditTitle(habit.title);
    setEditDesc(habit.description);
    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setEditTitle("");
    setEditDesc("");
  }

  async function handleSaveEdit(e, habitId) {
    e.preventDefault();
    const cleanTitle = editTitle.trim();
    if (!cleanTitle || busyId !== null) return;

    try {
      setBusyId(habitId);
      setError("");
      await requestJson(`${API_BASE}/habits/${habitId}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: cleanTitle,
          description: editDesc.trim() || null,
        }),
      });
      setEditingId(null);
      await loadHabits({ silent: true });
    } catch (err) {
      setError(`Не удалось сохранить изменения: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(habit) {
    if (busyId !== null) return;
    const prev = habits;
    setHabits((items) => items.filter((item) => item.id !== habit.id));

    try {
      setBusyId(habit.id);
      setError("");
      await requestJson(`${API_BASE}/habits/${habit.id}`, {
        method: "DELETE",
      });
      await loadHabits({ silent: true });
    } catch (err) {
      setHabits(prev);
      setError(`Не удалось удалить привычку: ${err.message}`);
    } finally {
      setBusyId(null);
    }
  }

  const stats = useMemo(() => {
    const total = habits.length;
    const completed = habits.filter((h) => h.completed).length;
    const bestStreak = habits.reduce((max, h) => Math.max(max, h.bestStreak), 0);
    const activeStreakSum = habits.reduce(
      (sum, h) => sum + h.currentStreak,
      0
    );
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, bestStreak, activeStreakSum, percent };
  }, [habits]);

  const filteredHabits = useMemo(() => {
    return habits.filter((h) => {
      if (filter === "active" && h.completed) return false;
      if (filter === "completed" && !h.completed) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          h.title.toLowerCase().includes(q) ||
          h.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [habits, filter, query]);

  const todayLabel = useMemo(() => {
    return new Intl.DateTimeFormat("ru-RU", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date());
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0c0d10] text-[#f3f1ec] selection:bg-emerald-400/25 selection:text-emerald-200">
      {/* Мягкое фоновое свечение */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-36 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-emerald-500/[0.06] blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-amber-500/[0.04] blur-[110px]" />
      </div>

      <div className="relative mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Верхний блок */}
        <header className="mb-8 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-medium capitalize tracking-wider text-stone-400">
              {todayLabel}
            </p>
            <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-stone-50 sm:text-4xl">
              Ритм дня
            </h1>
            <p className="mt-1.5 text-sm text-stone-400">
              Небольшие ежедневные действия без лишнего шума.
            </p>
          </div>

          <div className="flex items-center gap-4 self-start rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3 backdrop-blur-md sm:self-auto">
            <ProgressRing percent={stats.percent} />
            <div>
              <div className="tabular-nums text-sm font-semibold text-stone-100">
                {stats.completed} из {stats.total} готово
              </div>
              <div className="tabular-nums mt-0.5 text-xs text-stone-400">
                Рекорд серии: {stats.bestStreak} дн. · Сумма: {stats.activeStreakSum} дн.
              </div>
            </div>
          </div>
        </header>

        {/* Форма создания привычки */}
        <form
          onSubmit={handleCreate}
          className="mb-6 rounded-2xl border border-white/[0.08] bg-[#13151a]/90 p-3 shadow-2xl shadow-black/40 transition focus-within:border-emerald-400/35"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Новая привычка — например, 20 минут чтения"
              className="w-full flex-1 rounded-xl bg-transparent px-3.5 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none"
            />
            <div className="hidden h-6 w-px bg-white/[0.07] sm:block" />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Уточнение (опционально)"
              className="w-full rounded-xl bg-white/[0.02] px-3.5 py-2.5 text-sm text-stone-200 placeholder-stone-500 outline-none transition focus:bg-white/[0.04] sm:w-52 sm:bg-transparent"
            />
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-medium text-stone-950 transition duration-200 hover:bg-emerald-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500"
            >
              <span>{submitting ? "Сохраняю..." : "Добавить"}</span>
            </button>
          </div>
        </form>

        {/* Фильтры и поиск */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-white/[0.07] bg-[#13151a] p-1">
            {[
              { id: "all", label: "Все" },
              { id: "active", label: "На сегодня" },
              { id: "completed", label: "Сделано" },
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                    active
                      ? "bg-stone-100 text-stone-950 shadow-sm"
                      : "text-stone-400 hover:text-stone-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Найти привычку..."
                className="w-full rounded-xl border border-white/[0.07] bg-[#13151a] px-3.5 py-2 text-xs text-stone-100 placeholder-stone-500 outline-none transition focus:border-white/20"
              />
            </div>

            <button
              type="button"
              onClick={() => loadHabits()}
              title="Обновить"
              className="rounded-xl border border-white/[0.07] bg-[#13151a] p-2 text-stone-400 transition hover:border-white/15 hover:text-stone-100 active:rotate-45"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
            </button>
          </div>
        </div>

        {/* Сообщение об ошибке */}
        {error && (
          <div className="animate-card-enter mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              className="text-rose-300/80 hover:text-rose-100"
            >
              Закрыть
            </button>
          </div>
        )}

        {/* Список привычек */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-20 animate-pulse rounded-2xl border border-white/[0.06] bg-[#13151a]/60"
              />
            ))}
          </div>
        ) : filteredHabits.length === 0 ? (
          <div className="animate-card-enter rounded-2xl border border-dashed border-white/[0.1] bg-[#13151a]/45 px-6 py-14 text-center">
            <p className="text-sm font-medium text-stone-300">
              Здесь пока пусто
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Добавь привычку сверху или переключи фильтр.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {filteredHabits.map((habit, index) => {
              const isBusy = busyId === habit.id;
              const isEditing = editingId === habit.id;

              return (
                <li
                  key={habit.id}
                  style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
                  className={`habit-row animate-card-enter group rounded-2xl border p-4 transition-all duration-300 ${
                    habit.completed
                      ? "border-emerald-400/20 bg-emerald-500/[0.045]"
                      : "border-white/[0.07] bg-[#13151a]/85 hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-[#171920]"
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, habit.id)}
                      className="flex flex-col gap-2.5"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        autoFocus
                        className="rounded-xl border border-white/15 bg-[#0c0d10] px-3 py-2 text-sm text-stone-100 outline-none focus:border-emerald-400/60"
                      />
                      <input
                        type="text"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Описание (необязательно)"
                        className="rounded-xl border border-white/10 bg-[#0c0d10] px-3 py-2 text-xs text-stone-300 placeholder-stone-500 outline-none focus:border-white/25"
                      />
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="rounded-lg px-3 py-1.5 text-xs text-stone-400 transition hover:bg-white/[0.05] hover:text-stone-200"
                        >
                          Отмена
                        </button>
                        <button
                          type="submit"
                          disabled={isBusy || !editTitle.trim()}
                          className="rounded-lg bg-emerald-400 px-3.5 py-1.5 text-xs font-medium text-stone-950 transition hover:bg-emerald-300 disabled:opacity-50"
                        >
                          Сохранить
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-4 sm:items-center">
                      <div className="flex items-start gap-3.5">
                        <button
                          type="button"
                          disabled={isBusy || habit.completed}
                          onClick={() => handleComplete(habit)}
                          aria-label={
                            habit.completed
                              ? "Выполнено сегодня"
                              : "Отметить выполнение за сегодня"
                          }
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border transition-all duration-200 ${
                            habit.completed
                              ? "animate-check-pop border-emerald-400 bg-emerald-400 text-stone-950 shadow-sm shadow-emerald-500/30"
                              : "border-stone-600/80 bg-[#0c0d10]/80 text-transparent hover:scale-105 hover:border-emerald-400/80 active:scale-95"
                          }`}
                        >
                          <svg
                            className="h-4 w-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </button>

                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              className={`text-[15px] font-medium transition-colors duration-300 ${
                                habit.completed
                                  ? "text-stone-400 line-through decoration-emerald-400/50"
                                  : "text-stone-100"
                              }`}
                            >
                              {habit.title}
                            </span>

                            <span
                              className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                                habit.currentStreak > 0
                                  ? "border border-amber-400/25 bg-amber-400/10 text-amber-300"
                                  : "border border-white/[0.06] bg-white/[0.03] text-stone-400"
                              }`}
                            >
                              <svg
                                className="flame-icon h-3 w-3 text-amber-400"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67z" />
                              </svg>
                              {habit.currentStreak} дн.
                            </span>

                            {habit.bestStreak > 0 && (
                              <span className="tabular-nums text-[11px] text-stone-500">
                                лучший: {habit.bestStreak}
                              </span>
                            )}
                          </div>

                          {habit.description && (
                            <p className="mt-1 text-xs leading-relaxed text-stone-400">
                              {habit.description}
                            </p>
                          )}

                          {habit.lastCompletedDate && (
                            <p className="mt-1 text-[11px] text-stone-500">
                              Отмечено: {formatReadableDate(habit.lastCompletedDate)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {!habit.completed ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleComplete(habit)}
                            className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:border-emerald-400/45 hover:bg-emerald-400/20 active:scale-95 disabled:opacity-50"
                          >
                            {isBusy ? "..." : "Отметить"}
                          </button>
                        ) : (
                          <span className="rounded-xl bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300/90">
                            Готово
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEdit(habit)}
                          title="Редактировать"
                          className="rounded-xl p-1.5 text-stone-500 transition hover:bg-white/[0.06] hover:text-stone-200 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <svg
                            className="h-4 w-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                          </svg>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(habit)}
                          title="Удалить"
                          className="rounded-xl p-1.5 text-stone-500 transition hover:bg-rose-500/10 hover:text-rose-300 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <svg
                            className="h-4 w-4"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3 6h18" />
                            <path d="M8 6V4h8v2" />
                            <path d="M19 6l-1 14H6L5 6" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}