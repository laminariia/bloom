import type { SessionRecord } from "@/types";

export interface HomeProps {
  hasHistory: boolean;
  practicedToday: boolean;
  todaySessions: number;
  totalSessions: number;
  days: readonly { date: string; label: string; practiced: boolean; today: boolean }[];
  routines: readonly { id: string; name: string; steps: readonly string[] }[];
  startHref: string;
  demoHref: string;
  gardenHref: string;
  progressHref: string;
}

const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });

export function localDayKey(day: Date) {
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
}

/** Same local starting date as the journal. Neither visits, demo runs nor rewards count as practice. */
export function readHomeActivity(sessions: readonly SessionRecord[], now: Date) {
  const counts = new Map<string, number>();
  const today = localDayKey(now);
  let totalSessions = 0;
  for (const session of sessions) {
    if (!session || session.test || typeof session.startedAt !== "string" ||
        !(session.reps > 0 || (Array.isArray(session.tasks) && session.tasks.length))) continue;
    const started = new Date(session.startedAt);
    if (!Number.isFinite(started.getTime())) continue;
    const key = localDayKey(started);
    if (key > today) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    totalSessions++;
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i, 12);
    const date = localDayKey(d);
    return { date, label: weekday.format(d), practiced: counts.has(date), today: i === 6 };
  });
  const todaySessions = counts.get(today) ?? 0;
  return { hasHistory: totalSessions > 0, practicedToday: todaySessions > 0, todaySessions, totalSessions, days };
}
