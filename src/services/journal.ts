import type { ActionId, Arm, Calibration, ExerciseJournal, JournalEntry, MovementId } from "@/types";
import { ACTIONS, exerciseById, type TaskRule } from "../config/exercises";
import { calibrationOk, isPlausibleValue } from "./movementAnalyzer";

type StoredEntry = ExerciseJournal["entries"][number];
export interface ExerciseResult {
  test: boolean;
  arm: Arm;
  action: ActionId;
  calibration: Calibration | null;
  rule: TaskRule;
  reps: number;
  outcome: JournalEntry["outcome"];
  activeMs: number | null;
  trackedMs: number | null;
}

const unitFor = (movement: MovementId) => movement === "abduction" ? "degrees" : "shoulderWidths";

function localDay(now: Date) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

function validDay(day: unknown) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(day);
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === day;
}

const FIELDS: (keyof StoredEntry)[] = [
  "source", "date", "arm", "action", "movement", "unit", "measurementVersion", "rest", "max",
  "targetLow", "targetHigh", "reps", "planned", "outcome", "activeMs", "trackedMs",
];

/** Единая проверка при записи, восстановлении и перед экспортом. Не принимаем поля вне схемы. */
function validEntry(raw: unknown): raw is StoredEntry {
  if (!raw || typeof raw !== "object" || Object.keys(raw).length !== FIELDS.length ||
      !FIELDS.every((key) => Object.hasOwn(raw, key))) return false;
  const e = raw as StoredEntry;
  if (e.source !== "camera" || !validDay(e.date) || (e.arm !== "left" && e.arm !== "right") ||
      e.measurementVersion !== 1 || e.unit !== unitFor(e.movement) ||
      !ACTIONS.some((a) => a.id === e.action && a.movement === e.movement)) return false;

  const { reps, planned, outcome, activeMs, trackedMs } = e;
  if (!Number.isSafeInteger(planned) || planned <= 0 || !Number.isSafeInteger(reps) || reps < 0 || reps > planned ||
      (outcome !== "completed" && outcome !== "skipped" && outcome !== "stopped") ||
      (outcome === "completed") !== (reps === planned)) return false;
  if (activeMs !== null || trackedMs !== null) {
    if (activeMs === null || trackedMs === null || !Number.isSafeInteger(activeMs) || !Number.isSafeInteger(trackedMs) ||
        activeMs <= 0 || trackedMs < 0 || trackedMs > activeMs) return false;
  }

  const { rest, max, targetLow, targetHigh } = e;
  if (rest === null) return max === null && targetLow === null && targetHigh === null && reps === 0 && activeMs === null;
  if (max === null || targetLow === null || targetHigh === null ||
      ![rest, max, targetLow, targetHigh].every(Number.isFinite)) return false;
  return isPlausibleValue(e.movement, rest) && isPlausibleValue(e.movement, max) &&
    rest < targetLow && targetLow <= targetHigh && targetHigh <= max;
}

/** Фиксируем фактическое окно задания, не пересчитываем его позже по новой программе. */
export function exerciseEntry(result: ExerciseResult, now = new Date()): StoredEntry | null {
  const { test, action, arm, calibration: cal, rule, reps, outcome, activeMs, trackedMs } = result;
  const movement = ACTIONS.find((a) => a.id === action)?.movement;
  if (test !== false || !movement) return null;
  if (cal && (cal.arm !== arm || cal.movement !== movement || !Number.isFinite(Date.parse(cal.date)) ||
      !calibrationOk(cal, exerciseById(movement)))) return null;
  if (activeMs !== null && trackedMs !== null && (!Number.isFinite(activeMs) || !Number.isFinite(trackedMs) ||
      trackedMs < 0 || trackedMs > activeMs)) return null;
  const threshold = (fraction: number) => {
    if (!cal) return null;
    return fraction === 1 ? cal.max : cal.rest + fraction * (cal.max - cal.rest);
  };
  const row: StoredEntry = {
    source: "camera", date: localDay(now), arm, action, movement, unit: unitFor(movement), measurementVersion: 1,
    rest: cal?.rest ?? null, max: cal?.max ?? null, targetLow: threshold(rule.lo), targetHigh: threshold(rule.hi),
    reps, planned: rule.reps, outcome,
    activeMs: activeMs === null ? null : Math.round(activeMs),
    trackedMs: trackedMs === null ? null : Math.round(trackedMs),
  };
  return validEntry(row) ? row : null;
}

/** У старых сессий нет замеров по каждому действию. Не создаём их задним числом. */
export function readJournal(raw: unknown): ExerciseJournal {
  const journal = raw as Partial<ExerciseJournal> | null;
  const entries = journal?.version === 1 && Array.isArray(journal.entries) && Object.keys(journal).length === 2
    ? journal.entries.filter(validEntry)
    : [];
  return { version: 1, entries };
}

export function journalReport(raw: unknown) {
  const { version, entries } = readJournal(raw);
  // Явный список защищает экспорт и при дальнейшем расширении локальной схемы.
  const rows = entries.map((e): JournalEntry => ({
    date: e.date, arm: e.arm, action: e.action, movement: e.movement, unit: e.unit, measurementVersion: e.measurementVersion,
    rest: e.rest, max: e.max, targetLow: e.targetLow, targetHigh: e.targetHigh,
    reps: e.reps, planned: e.planned, outcome: e.outcome, activeMs: e.activeMs, trackedMs: e.trackedMs,
  }));
  return { version, entries: rows.sort((a, b) => a.date.localeCompare(b.date)) };
}

/** Даже у листка и ремня с одним движением разные задания. Сравниваем их отдельно. */
export function measurementGroups(entries: JournalEntry[]): JournalEntry[][] {
  const groups = new Map<string, JournalEntry[]>();
  for (const row of entries) {
    if (row.rest === null) continue;
    const key = [row.arm, row.action, row.movement, row.unit, row.measurementVersion].join(":");
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.values()];
}
