import type { Calibration, GardenState, MovementId } from "@/types";
import { createFarm, restoreFarm } from "./farm";

const KEY = "bloom.garden.v1";

export const PLOT_COUNT = 8;

export function defaultState(): GardenState {
  return {
    version: 1,
    farm: createFarm(),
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
    farm: restoreFarm(r.farm, r.plots, r.drops, Date.now()),
    arm: r.arm === "left" || r.arm === "right" ? r.arm : null,
    calibrations: calibrations(raw as Record<string, unknown>),
    drops: num(r.drops, d.drops),
    tasksCompleted: num(r.tasksCompleted, 0),
    plantsGrown: num(r.plantsGrown, 0),
    fruitsHarvested: num(r.fruitsHarvested, 0),
    plots: Array.isArray(r.plots) && r.plots.length === PLOT_COUNT ? r.plots : d.plots,
    unlockedKinds: Array.isArray(r.unlockedKinds) ? r.unlockedKinds : d.unlockedKinds,
    sessions: Array.isArray(r.sessions) ? r.sessions.slice(-200) : [],
    highlightPlot: typeof r.highlightPlot === "number" ? r.highlightPlot : null,
  };
}

const MOVES: MovementId[] = ["abduction", "flexion", "handToMouth", "crossReach"];

/** Калибровки по движениям; старая единственная калибровка отведения переносится. */
function calibrations(r: Record<string, unknown>): GardenState["calibrations"] {
  const out: GardenState["calibrations"] = {};
  const old = r.calibration as { arm?: unknown; restAngle?: unknown; maxAngle?: unknown; date?: unknown } | null;
  if (old && typeof old.restAngle === "number" && typeof old.maxAngle === "number" && (old.arm === "left" || old.arm === "right")) {
    out.abduction = { arm: old.arm, movement: "abduction", rest: old.restAngle, max: old.maxAngle, date: String(old.date ?? "") };
  }
  const cur = r.calibrations as Record<string, Partial<Calibration>> | undefined;
  if (cur && typeof cur === "object") {
    for (const m of MOVES) {
      const c = cur[m];
      if (c && typeof c.rest === "number" && typeof c.max === "number" && c.max > c.rest && (c.arm === "left" || c.arm === "right")) {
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
    lastError = "Не удалось прочитать сохранённый сад. Работаем в памяти, не заменяя нечитаемую запись.";
    return defaultState();
  }
}

export function getState(): GardenState {
  return (state ??= read());
}

const SERVER_STATE = defaultState();
export const getServerState = () => SERVER_STATE;

export function setState(update: (s: GardenState) => GardenState) {
  state = update(getState());
  try {
    // The published exercise-report build and this game share this key. Its
    // journal can use a different measurement protocol: never reinterpret it,
    // synthesize entries from rewards, or erase it on a garden write. Read
    // through at write time, so an already-delivered external update wins.
    const stored = window.localStorage.getItem(KEY);
    const current: unknown = stored === null ? null : JSON.parse(stored);
    if (stored !== null && (!current || typeof current !== "object" || Array.isArray(current))) {
      throw new Error("Unreadable saved state");
    }
    const payload = current && typeof current === "object" && "journal" in current
      ? { ...state, journal: current.journal } : state;
    window.localStorage.setItem(KEY, JSON.stringify(payload));
    lastError = null;
  } catch {
    // Переполнено или запрещено (приватный режим): работаем в памяти и честно предупреждаем.
    lastError = "Прогресс не сохраняется на этом устройстве. Сад останется до закрытия вкладки.";
  }
  listeners.forEach((l) => l());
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

/** Reset game objects only. A garden is not the person's practice history. */
export function resetGarden() {
  setState(s => {
    const fresh = defaultState();
    return { ...fresh, arm: s.arm, calibrations: s.calibrations, sessions: s.sessions,
      tasksCompleted: s.tasksCompleted, farm: { ...fresh.farm, reward: s.farm.reward } };
  });
}
