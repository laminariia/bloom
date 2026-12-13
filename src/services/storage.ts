import type { Calibration, GardenState, MovementId, SessionRecord } from "@/types";
import { exerciseEntry, readJournal, type ExerciseResult } from "./journal";

const KEY = "bloom.garden.v1";

export const PLOT_COUNT = 8;

export function defaultState(): GardenState {
  return {
    version: 1,
    arm: null,
    calibrations: {},
    drops: 5,
    tasksCompleted: 0,
    plantsGrown: 0,
    fruitsHarvested: 0,
    // Стартовый сад не пустой: что-то уже цветёт, что-то растёт.
    plots: Array.from({ length: PLOT_COUNT }, (_, id) => ({
      id,
      unlocked: id < 5,
      plant:
        id === 0 ? { kind: "chamomile", stage: 2, water: 0 }
        : id === 1 ? { kind: "tulip", stage: 1, water: 0 }
        : id === 4 ? { kind: "chamomile", stage: 0, water: 0 }
        : null,
    })),
    unlockedKinds: ["chamomile", "tulip"],
    sessions: [],
    journal: { version: 1, entries: [] },
    highlightPlot: null,
  };
}

/** Сливает сохранённое со значениями по умолчанию: битые или старые поля не ломают приложение. */
function sanitize(raw: unknown): GardenState {
  const d = defaultState();
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Partial<GardenState>;
  const num = (v: unknown, fb: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fb);
  return {
    ...d,
    arm: r.arm === "left" || r.arm === "right" ? r.arm : null,
    calibrations: calibrations(raw as Record<string, unknown>),
    drops: num(r.drops, d.drops),
    tasksCompleted: num(r.tasksCompleted, 0),
    plantsGrown: num(r.plantsGrown, 0),
    fruitsHarvested: num(r.fruitsHarvested, 0),
    plots: Array.isArray(r.plots) && r.plots.length === PLOT_COUNT ? r.plots : d.plots,
    unlockedKinds: Array.isArray(r.unlockedKinds) ? r.unlockedKinds : d.unlockedKinds,
    sessions: Array.isArray(r.sessions) ? r.sessions.filter(validSession).slice(-200) : [],
    journal: readJournal(r.journal),
    highlightPlot: typeof r.highlightPlot === "number" ? r.highlightPlot : null,
  };
}

const MOVES: MovementId[] = ["abduction", "flexion", "handToMouth", "crossReach"];

/** Эта история нужна старому экрану активности. Источником отчёта она не является. */
function validSession(s: SessionRecord) {
  return s && typeof s.id === "string" && (s.arm === "left" || s.arm === "right") &&
    typeof s.startedAt === "string" && Number.isFinite(Date.parse(s.startedAt)) &&
    typeof s.endedAt === "string" && Date.parse(s.endedAt) >= Date.parse(s.startedAt) &&
    Number.isSafeInteger(s.reps) && s.reps >= 0 && Array.isArray(s.tasks) && s.tasks.every((id) => typeof id === "string") &&
    (s.movements === undefined || (Array.isArray(s.movements) && s.movements.every((m) => MOVES.includes(m)))) &&
    (s.test === undefined || typeof s.test === "boolean");
}

/** Калибровки по движениям; старая единственная калибровка отведения переносится. */
function calibrations(r: Record<string, unknown>): GardenState["calibrations"] {
  const out: GardenState["calibrations"] = {};
  const old = r.calibration as { arm?: unknown; restAngle?: unknown; maxAngle?: unknown; date?: unknown } | null;
  if (old && typeof old.restAngle === "number" && typeof old.maxAngle === "number" && old.maxAngle > old.restAngle &&
      Number.isFinite(old.maxAngle - old.restAngle) && (old.arm === "left" || old.arm === "right")) {
    out.abduction = { arm: old.arm, movement: "abduction", rest: old.restAngle, max: old.maxAngle, date: String(old.date ?? "") };
  }
  const cur = r.calibrations as Record<string, Partial<Calibration>> | undefined;
  if (cur && typeof cur === "object") {
    for (const m of MOVES) {
      const c = cur[m];
      if (c && typeof c.rest === "number" && typeof c.max === "number" && c.max > c.rest && Number.isFinite(c.max - c.rest) &&
          (c.movement === undefined || c.movement === m) && (c.arm === "left" || c.arm === "right")) {
        out[m] = { arm: c.arm, movement: m, rest: c.rest, max: c.max, date: String(c.date ?? "") };
      }
    }
  }
  return out;
}

let state: GardenState | null = null;
let lastError: string | null = null;
const listeners = new Set<() => void>();

function read(): GardenState {
  if (typeof window === "undefined") return defaultState();
  try {
    const s = window.localStorage.getItem(KEY);
    return s ? sanitize(JSON.parse(s)) : defaultState();
  } catch {
    lastError = "Не удалось прочитать сохранённый сад. Начинаем с нового.";
    return defaultState();
  }
}

export function getState(): GardenState {
  return (state ??= read());
}

const SERVER_STATE = defaultState();
export const getServerState = () => SERVER_STATE;

function save(next: GardenState, requirePersistence = false) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    lastError = null;
  } catch {
    if (requirePersistence) return false;
    // Переполнено или запрещено (приватный режим): работаем в памяти и честно предупреждаем.
    lastError = "Изменения сада и журнала останутся только до закрытия вкладки.";
  }
  state = next;
  listeners.forEach((l) => l());
  return true;
}

export function setState(update: (s: GardenState) => GardenState) {
  const previous = getState();
  const next = update(previous);
  // В калибровке на экране могут быть временные координаты для отрисовки цели.
  save({
    ...next,
    calibrations: calibrations({ calibrations: next.calibrations }),
    journal: next.journal === previous.journal ? previous.journal : readJournal(next.journal),
  });
}

export function recordExercise(result: ExerciseResult) {
  const row = exerciseEntry(result);
  if (!row) return;
  setState((s) => ({ ...s, journal: { version: 1, entries: [...s.journal.entries, row] } }));
}

/** Одна запись в хранилище. При сбое не скрываем от человека оставшиеся данные. */
export function clearJournal(): boolean {
  return save({
    ...getState(), arm: null, calibrations: {}, sessions: [], journal: { version: 1, entries: [] },
  }, true);
}

export function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) { state = read(); l(); }
  };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
}

export const getStorageError = () => lastError;

export function resetAll() {
  setState(() => defaultState());
}
