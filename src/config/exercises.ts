import type { ActionId, Calibration, MovementId, ScenarioId } from "@/types";

/**
 * Параметры движений. ЗНАЧЕНИЯ ДОЛЖЕН УТВЕРДИТЬ СПЕЦИАЛИСТ ПО РЕАБИЛИТАЦИИ.
 * Приложение их не меняет и нагрузку само не повышает.
 * Амплитуда задаётся долей от индивидуальной калибровки, а не нормативом.
 *
 * Набор движений — стандартные движения руки после инсульта, которые камера видит спереди:
 * отведение и сгибание плеча (пункты шкалы Фугль-Мейера), «рука ко рту» (функциональное
 * сгибание локтя, как при еде и питье) и «рука к другому плечу» (дотягивание через среднюю
 * линию тела). Какие из них делать человеку, решает специалист: выключите лишние через `enabled`.
 */
export interface ExerciseConfig {
  id: MovementId;
  title: string;
  /** Короткая подсказка к фигурке: что делать по шагам. */
  steps: string;
  instruction: string;
  /** Текст второго шага калибровки. */
  calibrateMax: string;
  /** Доля калиброванного диапазона, которую надо достичь (0..1). */
  targetFraction: number;
  /** Ниже этой доли рука считается вернувшейся в исходное положение. */
  returnFraction: number;
  /** Сколько удерживать целевое положение в обычных повторах, мс. */
  holdMs: number;
  /** Повторений в задании «повторы». */
  repsPerTask: number;
  /** Минимальная видимость точек MediaPipe (0..1). */
  minVisibility: number;
  /** Коэффициент сглаживания EMA (0..1, меньше — плавнее). */
  smoothing: number;
  /** Минимальный различимый сигнал в единицах замера. Это не требование тянуться дальше. */
  minCalibrationRange: number;
  /** Скачок замера за кадр, который считается выбросом распознавания. */
  maxJump: number;
  enabled: boolean;
  approvedBySpecialist: boolean;
}

const BASE = {
  targetFraction: 0.7,
  returnFraction: 0.3,
  holdMs: 500,
  repsPerTask: 5,
  minVisibility: 0.6,
  smoothing: 0.35,
  enabled: true,
  approvedBySpecialist: false,
} as const;

export const EXERCISES: ExerciseConfig[] = [
  {
    ...BASE,
    id: "abduction",
    title: "Рука в сторону",
    steps: "в сторону, задержать, вниз",
    instruction: "Медленно отведите руку в сторону, задержите и опустите",
    calibrateMax: "Медленно отведите руку в сторону. Остановитесь там, где удобно и нет боли.",
    minCalibrationRange: 12, // градусы
    maxJump: 45,
  },
  {
    ...BASE,
    id: "flexion",
    title: "Рука вперёд",
    steps: "вперёд перед собой, задержать, вниз",
    instruction: "Медленно поднимите прямую руку вперёд перед собой, задержите и опустите",
    calibrateMax: "Медленно поднимите руку вперёд. Остановитесь там, где удобно и нет боли.",
    minCalibrationRange: 0.35, // ширины плеч
    maxJump: 0.8,
  },
  {
    ...BASE,
    id: "handToMouth",
    title: "Рука ко рту",
    steps: "согнуть локоть, кисть ко рту, вниз",
    instruction: "Согните локоть и направьте пустую кисть ко рту. Задержите и опустите руку. Пить не нужно.",
    calibrateMax: "Согните локоть, направьте пустую кисть ко рту. Остановитесь там, где удобно и нет боли.",
    minCalibrationRange: 0.4,
    maxJump: 0.8,
  },
  {
    ...BASE,
    id: "crossReach",
    title: "Рука через грудь",
    steps: "через грудь и обратно",
    instruction: "Направьте кисть через грудь к другому плечу, задержите и опустите руку.",
    calibrateMax: "Направьте кисть через грудь к другому плечу. Остановитесь там, где удобно и нет боли.",
    minCalibrationRange: 0.3,
    maxJump: 1.5,
    smoothing: 0.6,
  },
];

export const exerciseById = (id: MovementId) => EXERCISES.find((e) => e.id === id)!;

/**
 * Как выполнить движение: reps — несколько повторов; hold — долгое удержание;
 * zone — удержать руку в «окошке», не ниже и не выше (точность).
 */
export type ChallengeKind = "reps" | "hold" | "zone";

/**
 * Бытовое действие — одно движение из программы, показанное как настоящее дело:
 * лейка, стакан, яблоко на ветке. Движение всегда то же, что в жизни (поднести стакан ко рту —
 * это и есть «рука ко рту»), меняется только предмет. Числа утверждает специалист.
 */
export interface ActionConfig {
  id: ActionId;
  movement: MovementId;
  /** Что сделать, повелительно. */
  title: string;
  /** Как это выглядит в жизни, одной фразой. */
  story: string;
  kind: ChallengeKind;
  /** Подсказка во время удержания цели. */
  holdCue: string;
  reward: number;
  /** Бонус за ровную серию: ни одного сорванного удержания. */
  bonus: number;
  /** Переопределения параметров движения для этого действия. */
  lo?: number;
  hi?: number;
  holdMs?: number;
  reps?: number;
  /** Положение игровой цели внутри окна, доля личного диапазона. */
  goal?: number;
  /** Где должна быть кисть относительно плеча, см. TaskRule.box. */
  box?: TaskRule["box"];
}

export const ACTIONS: ActionConfig[] = [
  {
    id: "drink", movement: "handToMouth", title: "Поднесите руку ко рту", kind: "hold",
    story: "Направьте пустую руку ко рту, будто держите стакан. Пить не нужно", holdCue: "Задержите руку…",
    reward: 4, bonus: 2, holdMs: 1000, reps: 4,
  },
  {
    id: "water", movement: "abduction", title: "Полейте грядку", kind: "hold",
    story: "Отведите пустую руку в сторону, будто поливаете грядку. Задержите, пока удобно", holdCue: "Льётся вода…",
    reward: 5, bonus: 2, holdMs: 1500, reps: 3,
  },
  {
    id: "apple", movement: "flexion", title: "Сорвите яблоки", kind: "zone",
    story: "Поднимите руку вперёд к воображаемому яблоку, только пока удобно", holdCue: "Срываем…",
    // Прежняя нижняя граница окна. Высота плеча больше не задаёт цель.
    reward: 6, bonus: 2, holdMs: 800, reps: 4, lo: 0.35, goal: 0.4, hi: 0.7,
    // Кисть перед своим плечом, а не перед грудью или в стороне.
    box: { x: [-0.75, 0.75] },
  },
  {
    id: "leaf", movement: "crossReach", title: "Смахните листья", kind: "reps",
    story: "Направьте руку через грудь, будто смахиваете листок. Касаться плеча не нужно", holdCue: "Смахиваем…",
    reward: 4, bonus: 2, holdMs: 100,
  },
  {
    id: "belt", movement: "crossReach", title: "Пристегните ремень", kind: "hold",
    story: "Проведите пустой рукой через грудь, будто тянете ремень. Задержите, пока удобно", holdCue: "Щёлк…",
    reward: 4, bonus: 2, holdMs: 1000, reps: 3,
  },
];

export const actionById = (id: ActionId) => ACTIONS.find((a) => a.id === id)!;

/** Названия заданий из прошлых версий: история занятий их ещё хранит. */
const LEGACY: Record<string, string> = { plant: "Посади семечко", harvest: "Собери урожай", water: "Полей цветок" };
export const taskTitle = (id: string) => ACTIONS.find((a) => a.id === id)?.title ?? LEGACY[id] ?? id;

/**
 * Сценарий — комплексная разминка: несколько разных движений подряд, связанных одной историей.
 * Шаги с выключенными движениями пропускаются. В конце сценария на свободной грядке
 * появляется семечко.
 */
export interface ScenarioConfig {
  id: ScenarioId;
  title: string;
  story: string;
  steps: ActionId[];
}

export const SCENARIOS: ScenarioConfig[] = [
  { id: "morning", title: "Утро в саду", story: "Полная разминка: поднести пустую руку ко рту, полить грядку, собрать яблоки, смахнуть листья", steps: ["drink", "water", "apple", "leaf"] },
  { id: "trip", title: "Едем на дачу", story: "Пристегнуться в машине, поднести пустую руку ко рту, а на месте — сорвать яблоки", steps: ["belt", "drink", "apple"] },
  { id: "short", title: "Короткая разминка", story: "Когда мало сил: поднести пустую руку ко рту и полить грядку", steps: ["drink", "water"] },
];

/** Шаги сценария, которые разрешены программой (включённые движения). */
export const scenarioSteps = (s: ScenarioConfig) => s.steps.filter((a) => exerciseById(actionById(a).movement).enabled);

/** Итоговое правило задания: движение + действие. */
export interface TaskRule {
  /** Нижняя граница цели, доля диапазона. */
  lo: number;
  /** Верхняя граница цели, не выше измеренного комфортного предела. */
  hi: number;
  holdMs: number;
  reps: number;
  returnFraction: number;
  /** Где рисовать цель, доля диапазона. */
  goal?: number;
  /** Высота цели поперёк груди, от линии плеч вниз в ширинах плеч. */
  depth?: number;
  /** Где должна быть кисть относительно плеча, в ширинах плеч (x — наружу, y — вниз). */
  box?: { x?: [number, number]; y?: [number, number] };
}

export function taskRule(ex: ExerciseConfig, g: ActionConfig, cal?: Calibration | null): TaskRule {
  const lo = Math.min(1, Math.max(0, g.lo ?? ex.targetFraction));
  const hi = Math.min(1, Math.max(lo, g.hi ?? 1));
  const goal = Math.min(hi, Math.max(lo, g.goal ?? lo));
  const rule: TaskRule = {
    lo, hi, goal,
    holdMs: g.holdMs ?? ex.holdMs,
    reps: g.reps ?? ex.repsPerTask,
    returnFraction: ex.returnFraction,
    box: g.box,
  };
  if (g.movement === "crossReach" && cal?.depth) {
    const { rest, max } = cal.depth;
    rule.depth = rest + goal * (max - rest);
    // Касание листка в пределах показанного движения, без фиксированной высоты плеча.
    if (g.id === "leaf" && rest !== max) {
      const start = rest + ex.returnFraction * (max - rest);
      rule.box = { y: [Math.min(start, max), Math.max(start, max)] };
    }
  }
  return rule;
}
