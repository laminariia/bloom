import type { JournalEntry } from "../types";

export const PERIODS = [7, 30, "all"] as const;
export type PracticePeriod = typeof PERIODS[number];

/** Journal dates are civil dates, not UTC timestamps. */
export function dateKey(date: Date, offset = 0) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

export function withinPeriod<T extends Pick<JournalEntry, "date">>(entries: T[], period: PracticePeriod, today = new Date()): T[] {
  if (period === "all") return entries;
  const start = dateKey(today, 1 - period), end = dateKey(today);
  return entries.filter((entry) => entry.date >= start && entry.date <= end);
}

/** One positive mark per day. A shortened exercise still counts if it had a detected repetition. */
export function practiceDays(entries: JournalEntry[], today = new Date()) {
  const dates = new Set(entries.filter(e => e.reps > 0).map(e => e.date));
  return Array.from({ length: 7 }, (_, i) => {
    const date = dateKey(today, i - 6);
    return { date, practiced: dates.has(date) };
  });
}

const midpoint = (xs: number[]) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
};

export function measurementKey(row: JournalEntry) {
  return [row.action, row.movement, row.arm, row.unit, row.measurementVersion].join(":");
}

interface DailyMeasurement {
  date: string;
  range: number;
  attempts: number;
  reps: number;
  planned: number;
  coverage: number | null;
}

/** One median per day, with the exact observed-signal share, only for comparable rows. */
export function dailyMeasurements(entries: JournalEntry[]): DailyMeasurement[] {
  const byDate = new Map<string, JournalEntry[]>();
  const key = entries[0] && measurementKey(entries[0]);
  for (const row of entries) {
    if (row.rest === null || row.max === null || measurementKey(row) !== key) continue;
    const daily = byDate.get(row.date) ?? [];
    daily.push(row);
    byDate.set(row.date, daily);
  }
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => {
    const observed = rows.reduce((sum, row) => sum + (row.activeMs ?? 0), 0);
    const tracked = rows.reduce((sum, row) => sum + (row.trackedMs ?? 0), 0);
    return {
      date,
      range: midpoint(rows.map(r => r.max! - r.rest!)),
      attempts: rows.length,
      reps: rows.reduce((sum, r) => sum + r.reps, 0),
      planned: rows.reduce((sum, r) => sum + r.planned, 0),
      coverage: observed ? tracked / observed : null,
    };
  });
}
