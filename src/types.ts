import type { FarmState } from "./services/farm";

export type Arm = "left" | "right";

/** Бытовые действия, которыми показаны движения. */
export type ActionId = "drink" | "water" | "apple" | "leaf" | "belt";

/** Сценарии-разминки из нескольких действий. */
export type ScenarioId = "morning" | "trip" | "short";

export type PlantKind = "chamomile" | "tulip" | "cornflower" | "sunflower";

/** 0 = семечко, 1 = росток, 2 = цветущее растение */
export type PlantStage = 0 | 1 | 2;

export interface Plant {
  kind: PlantKind;
  stage: PlantStage;
  /** Поливы на текущей стадии. */
  water: number;
}

export interface Plot {
  id: number;
  unlocked: boolean;
  plant: Plant | null;
}

/** Движения руки: отведение, сгибание плеча, рука ко рту, к другому плечу. */
export type MovementId = "abduction" | "flexion" | "handToMouth" | "crossReach";

export interface Calibration {
  arm: Arm;
  movement: MovementId;
  /** Замер в покое (единицы зависят от движения: градусы или ширины плеч). */
  rest: number;
  /** Комфортный максимум, показанный пользователем. */
  max: number;
  date: string;
}

export interface SessionRecord {
  id: string;
  startedAt: string;
  endedAt: string;
  arm: Arm;
  reps: number;
  /** Выполненные действия (ActionId; в старых записях — прежние названия заданий). */
  tasks: string[];
  scenario?: ScenarioId;
  /** Какие движения делали. */
  movements?: MovementId[];
  /** Сессия в тестовом режиме (без распознавания). */
  test?: boolean;
}

export interface GardenState {
  version: 1;
  farm: FarmState;
  arm: Arm | null;
  /** Личная калибровка для каждого движения. */
  calibrations: Partial<Record<MovementId, Calibration>>;
  drops: number;
  tasksCompleted: number;
  plantsGrown: number;
  fruitsHarvested: number;
  plots: Plot[];
  unlockedKinds: PlantKind[];
  sessions: SessionRecord[];
  /** id грядки, изменившейся последней: подсвечиваем, пока не увидят. */
  highlightPlot: number | null;
}
