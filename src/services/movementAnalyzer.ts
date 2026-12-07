import type { Arm, Calibration, MovementId } from "../types";
import type { ExerciseConfig, TaskRule } from "../config/exercises";

/** Точка MediaPipe Pose: нормированные координаты кадра (без зеркалирования). */
export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export const LM = {
  nose: 0,
  mouthLeft: 9,
  mouthRight: 10,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
} as const;

export type Quality =
  | "ok"
  | "no-person" // человек не найден
  | "arm-hidden" // плечо, локоть или кисть плохо видны
  | "face-hidden" // не видно рта (для «рука ко рту»)
  | "out-of-frame" // рука вышла за край кадра
  | "facing" // рука направлена в камеру, угол не измерить
  | "wrong-plane" // рука идёт в сторону, а нужно вперёд
  | "swapped" // стороны тела перепутаны (человек отвернулся)
  | "unstable"; // резкий скачок координат

export type Phase = "paused" | "lost" | "rest" | "raising" | "holding" | "over" | "returning";

export interface Measure {
  value: number | null;
  quality: Quality;
  /** Кисть относительно плеча в ширинах плеч: x — наружу от тела, y — вниз. Есть у движений, где важна кисть. */
  hand?: { x: number; y: number };
}

const sideIdx = (arm: Arm) =>
  arm === "left"
    ? { s: LM.leftShoulder, o: LM.rightShoulder, e: LM.leftElbow, w: LM.leftWrist }
    : { s: LM.rightShoulder, o: LM.leftShoulder, e: LM.rightElbow, w: LM.rightWrist };

const inFrame = (p: Landmark) => p.x > -0.02 && p.x < 1.02 && p.y > -0.02 && p.y < 1.02;
const seen = (p: Landmark | undefined, min: number) => !!p && (p.visibility ?? 1) >= min;

/**
 * Система координат корпуса: o — наружу от второго плеча, d — вниз перпендикулярно линии плеч,
 * W — ширина плеч. Все замеры считаются в ней, поэтому наклон корпуса и расстояние до камеры не мешают.
 * aspect = ширина/высота видео (нормированные x и y имеют разный масштаб).
 */
function torso(lms: Landmark[] | null | undefined, arm: Arm, aspect: number, min: number) {
  if (!lms || lms.length < 17) return { q: "no-person" as Quality };
  const { s, o } = sideIdx(arm);
  const sA = lms[s], sB = lms[o];
  if (!seen(sA, min) || !seen(sB, min)) return { q: "no-person" as Quality };
  const sx = (sB.x - sA.x) * aspect, sy = sB.y - sA.y;
  const W = Math.hypot(sx, sy);
  if (W < 1e-3) return { q: "no-person" as Quality };
  const ox = -sx / W, oy = -sy / W;
  // В несзеркаленном кадре левое плечо человека справа (больше x).
  if ((arm === "left" && ox <= 0) || (arm === "right" && ox >= 0)) return { q: "swapped" as Quality };
  let dx = -oy, dy = ox;
  if (dy < 0) { dx = -dx; dy = -dy; }
  const vec = (p: Landmark) => ({ x: (p.x - sA.x) * aspect, y: p.y - sA.y });
  return { q: "ok" as Quality, sA, sB, W, o: { x: ox, y: oy }, d: { x: dx, y: dy }, vec };
}

const dot = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x * b.x + a.y * b.y;

/**
 * Замер движения. Чем больше значение, тем дальше рука от покоя.
 * ref — поза, из которой брать плечи (обычно поза в покое). Когда рука идёт вперёд или через грудь,
 * она закрывает плечо, корпус поворачивается, и живые точки плеч «плывут» — замер от них врёт.
 * Кисть, локоть и рот всегда берутся из живого кадра lms.
 * - abduction: угол отведения плеча, градусы (0 — вдоль тела, 90 — горизонтально в сторону);
 * - flexion: высота кисти относительно плеча в ширинах плеч (−1.5 — внизу, 0 — на уровне плеча);
 * - handToMouth: минус расстояние кисть–рот в ширинах плеч;
 * - crossReach: насколько кисть ушла через грудь к другому плечу (1 — у другого плеча).
 */
export function measure(
  movement: MovementId,
  lms: Landmark[] | null | undefined,
  arm: Arm,
  aspect: number,
  min: number,
  ref?: Landmark[] | null,
): Measure {
  const t = torso(ref ?? lms, arm, aspect, min);
  if (t.q !== "ok" || !lms || !("W" in t)) return { value: null, quality: t.q };
  const { e, w } = sideIdx(arm);
  const W = t.W!;

  if (movement === "abduction") {
    const el = lms[e];
    if (!seen(el, min)) return { value: null, quality: "arm-hidden" };
    if (![t.sA!, t.sB!, el].every(inFrame)) return { value: null, quality: "out-of-frame" };
    const u = t.vec!(el);
    if (Math.hypot(u.x, u.y) < 0.3 * W) return { value: null, quality: "facing" };
    const deg = (Math.atan2(dot(u, t.o!), dot(u, t.d!)) * 180) / Math.PI;
    return { value: Math.max(-30, Math.min(180, deg)), quality: "ok" };
  }

  const wr = lms[w];
  if (!seen(wr, min)) return { value: null, quality: "arm-hidden" };
  if (![t.sA!, t.sB!, wr].every(inFrame)) return { value: null, quality: "out-of-frame" };
  const u = t.vec!(wr);
  const hand = { x: dot(u, t.o!) / W, y: dot(u, t.d!) / W };

  if (movement === "flexion") {
    // Рука уходит в сторону (отведение), а не вперёд: не засчитываем и подсказываем.
    if (hand.x > 0.8 && hand.y < 1.2) return { value: null, quality: "wrong-plane" };
    return { value: -hand.y, quality: "ok", hand };
  }

  if (movement === "handToMouth") {
    const mL = lms[LM.mouthLeft], mR = lms[LM.mouthRight];
    if (!seen(mL, min) || !seen(mR, min)) return { value: null, quality: "face-hidden" };
    const m = t.vec!({ x: (mL.x + mR.x) / 2, y: (mL.y + mR.y) / 2 });
    return { value: -Math.hypot(u.x - m.x, u.y - m.y) / W, quality: "ok", hand };
  }

  // crossReach
  return { value: -hand.x, quality: "ok", hand };
}

/**
 * Обратная задача к measure: где в кадре кисть, когда замер равен value. Нужна, чтобы нарисовать
 * цель (яблоко, пряжку, листок) там, куда человеку по его калибровке нужно дотянуться.
 * depth — для crossReach: насколько ниже линии плеч цель, в ширинах плеч.
 * Возвращает нормированные координаты кадра или null, если плечи не видны.
 */
export function targetPoint(
  movement: MovementId,
  lms: Landmark[] | null | undefined,
  arm: Arm,
  aspect: number,
  value: number,
  depth = 0.3,
): { x: number; y: number } | null {
  const t = torso(lms, arm, aspect, 0.3);
  if (t.q !== "ok" || !("W" in t)) return null;
  const W = t.W!, o = t.o!, d = t.d!;
  const at = (k: number, m: number) => ({ x: k * o.x + m * d.x, y: k * o.y + m * d.y });
  let u: { x: number; y: number };
  if (movement === "abduction") {
    const a = (value * Math.PI) / 180;
    u = at(1.2 * W * Math.sin(a), 1.2 * W * Math.cos(a)); // кисть примерно в 1,2 ширины плеч от плеча
  } else if (movement === "flexion") {
    u = at(0, -value * W); // прямо перед плечом, на нужной высоте: туда в кадре приходит вытянутая вперёд кисть
  } else if (movement === "handToMouth") {
    const mL = lms![LM.mouthLeft], mR = lms![LM.mouthRight];
    if (!mL || !mR) return null;
    return { x: (mL.x + mR.x) / 2, y: (mL.y + mR.y) / 2 };
  } else {
    u = at(-value * W, depth * W);
  }
  return { x: t.sA!.x + u.x / aspect, y: t.sA!.y + u.y };
}

/** Замер отведения в градусах (для проверки положения и обратной совместимости). */
export const abductionAngle = (lms: Landmark[] | null | undefined, arm: Arm, aspect: number, min: number) =>
  measure("abduction", lms, arm, aspect, min);

export interface Frame {
  quality: Quality;
  phase: Phase;
  /** Сглаженный замер. */
  value: number | null;
  /** Положение руки в калиброванном диапазоне: 0 — покой, 1 — максимум. */
  progress: number;
  /** Доля удержания цели (0..1). */
  hold: number;
  reps: number;
  /** Повторы без единого сорванного удержания подряд. */
  streak: number;
  /** Все повторы задания пока ровные. */
  clean: boolean;
  /** Повторение засчитано именно в этом кадре. */
  counted: boolean;
  /** Двигается здоровая рука, а поражённая в покое. */
  otherArmActive: boolean;
  /** Поза в покое, от плеч которой идёт замер (и рисуется цель). */
  ref?: Landmark[] | null;
}

/** Сколько рука может «выскочить» из цели, не обрывая удержание. */
const HOLD_GRACE_MS = 300;

/**
 * Конечный автомат повторений: покой → подъём → удержание в цели → засчитано → возврат в покой.
 * Цель — от rule.lo до rule.hi доли диапазона («окошко» сверху ограничено, обычная цель — нет),
 * и, если задано rule.box, кисть в нужном месте относительно плеча.
 * Следующее повторение возможно только после возврата в покой, поэтому одно движение
 * не засчитывается дважды. Потеря трекинга или выход из цели сбрасывает удержание;
 * такой срыв прерывает ровную серию, но ничего не отнимает.
 * Плечи для замера берутся из позы в покое (ref) и обновляются, пока рука опущена.
 */
export class MovementAnalyzer {
  private ema: number | null = null;
  private armed = false;
  private holdStart: number | null = null;
  private lastIn = 0;
  private broken = false;
  private outliers = 0;
  private paused = false;
  private ref: Landmark[] | null = null;
  reps = 0;
  streak = 0;
  clean = true;
  private cfg: ExerciseConfig;
  private rule: TaskRule;
  private cal: Calibration;

  constructor(cfg: ExerciseConfig, rule: TaskRule, cal: Calibration) {
    this.cfg = cfg;
    this.rule = rule;
    this.cal = cal;
  }

  pause() { this.paused = true; this.holdStart = null; this.armed = false; }
  resume() { this.paused = false; }
  resetReps() {
    this.reps = 0; this.streak = 0; this.clean = true;
    this.armed = false; this.holdStart = null; this.broken = false;
  }

  private frame(p: Partial<Frame>): Frame {
    return {
      quality: "ok", phase: "rest", value: this.ema, progress: 0, hold: 0, reps: this.reps,
      streak: this.streak, clean: this.clean, counted: false, otherArmActive: false, ref: this.ref, ...p,
    };
  }

  /** Удержание оборвалось до засчитывания. */
  private breakHold() {
    if (this.holdStart !== null) this.broken = true;
    this.holdStart = null;
  }

  private progressOf(v: number) {
    const range = this.cal.max - this.cal.rest || 1;
    return Math.max(0, Math.min(1.2, (v - this.cal.rest) / range));
  }

  update(lms: Landmark[] | null | undefined, t: number, aspect: number): Frame {
    if (this.paused) return this.frame({ phase: "paused" });
    const min = this.cfg.minVisibility;
    // Человек сдвинулся (пересел, наклонился) — старая поза покоя больше не годится.
    if (this.ref && lms && seen(lms[LM.leftShoulder], min) && seen(lms[LM.rightShoulder], min)) {
      const a = this.ref, mid = (l: Landmark[]) => ({
        x: ((l[LM.leftShoulder].x + l[LM.rightShoulder].x) / 2) * aspect, y: (l[LM.leftShoulder].y + l[LM.rightShoulder].y) / 2,
      });
      const W = Math.hypot((a[LM.leftShoulder].x - a[LM.rightShoulder].x) * aspect, a[LM.leftShoulder].y - a[LM.rightShoulder].y);
      const p = mid(lms), q = mid(a);
      if (Math.hypot(p.x - q.x, p.y - q.y) > 0.6 * W) this.ref = null;
    }
    const m = measure(this.cal.movement, lms, this.cal.arm, aspect, min, this.ref);

    if (m.quality !== "ok" || m.value === null) {
      this.breakHold();
      this.armed = false;
      this.ema = null;
      this.outliers = 0;
      return this.frame({ quality: m.quality, phase: "lost", value: null });
    }

    if (this.ema !== null && Math.abs(m.value - this.ema) > this.cfg.maxJump && this.outliers < 3) {
      this.outliers++;
      this.breakHold();
      return this.frame({ quality: "unstable", phase: "lost" });
    }
    this.outliers = 0;
    this.ema = this.ema === null ? m.value : this.ema + this.cfg.smoothing * (m.value - this.ema);

    const { lo, hi, holdMs, returnFraction, box } = this.rule;
    const progress = this.progressOf(this.ema);
    if (progress <= returnFraction && seen(lms![LM.leftShoulder], min) && seen(lms![LM.rightShoulder], min)) this.ref = lms!;
    const inside = (v: number, r?: [number, number]) => !r || (v >= r[0] && v <= r[1]);
    const inBox = !box || !m.hand || (inside(m.hand.x, box.x) && inside(m.hand.y, box.y));
    const other = measure(this.cal.movement, lms, this.cal.arm === "left" ? "right" : "left", aspect, this.cfg.minVisibility);
    const otherArmActive =
      progress < returnFraction && other.value !== null && this.progressOf(other.value) > Math.max(0.6, lo);

    if (progress <= returnFraction && !this.armed) { this.armed = true; this.broken = false; }

    let phase: Phase;
    let hold = 0;
    let counted = false;
    if (this.armed && progress >= lo && progress <= hi && inBox) {
      this.lastIn = t;
      this.holdStart ??= t;
      hold = Math.min(1, (t - this.holdStart) / holdMs);
      phase = "holding";
      if (hold >= 1) {
        this.reps++;
        if (this.broken) { this.streak = 0; this.clean = false; } else this.streak++;
        counted = true;
        this.armed = false;
        this.holdStart = null;
        phase = "returning";
      }
    } else if (this.armed && this.holdStart !== null && t - this.lastIn < HOLD_GRACE_MS) {
      // Короткое дрожание у края цели (или шум распознавания) не обрывает удержание.
      hold = Math.min(0.99, (t - this.holdStart) / holdMs);
      phase = "holding";
    } else {
      this.breakHold();
      phase = !this.armed ? "returning" : progress > hi ? "over" : progress > returnFraction ? "raising" : "rest";
    }
    return this.frame({ phase, progress, hold, counted, otherArmActive });
  }
}

/**
 * ТОЛЬКО ДЛЯ ТЕСТОВОГО РЕЖИМА: искусственная поза. amount — 0 (покой) … 1 (комфортный максимум).
 * Плечи на 0.4/0.6, ширина плеч 0.2, рот над серединой плеч.
 */
export function syntheticPose(movement: MovementId, arm: Arm, amount: number): Landmark[] {
  const lms: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  const L = { x: 0.6, y: 0.4, visibility: 1 }, R = { x: 0.4, y: 0.4, visibility: 1 };
  lms[LM.leftShoulder] = L;
  lms[LM.rightShoulder] = R;
  lms[LM.mouthLeft] = { x: 0.51, y: 0.29, visibility: 1 };
  lms[LM.mouthRight] = { x: 0.49, y: 0.29, visibility: 1 };
  const s = arm === "left" ? L : R, o = arm === "left" ? R : L, out = arm === "left" ? 1 : -1;
  const { e, w } = sideIdx(arm);
  const other = sideIdx(arm === "left" ? "right" : "left");
  lms[other.e] = { x: o.x, y: o.y + 0.15, visibility: 1 };
  lms[other.w] = { x: o.x, y: o.y + 0.3, visibility: 1 };

  const rest = { x: s.x + out * 0.02, y: s.y + 0.3 };
  const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) =>
    ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, visibility: 1 });
  let wrist: Landmark;
  if (movement === "abduction") {
    const r = ((10 + amount * 70) * Math.PI) / 180;
    wrist = { x: s.x + out * 0.3 * Math.sin(r), y: s.y + 0.3 * Math.cos(r), visibility: 1 };
  } else if (movement === "flexion") {
    wrist = lerp(rest, { x: s.x + out * 0.03, y: s.y }, amount);
  } else if (movement === "handToMouth") {
    wrist = lerp(rest, { x: 0.5 + out * 0.03, y: 0.3 }, amount);
  } else {
    wrist = lerp(rest, { x: o.x, y: o.y + 0.04 }, amount);
  }
  lms[w] = wrist;
  lms[e] = { x: (s.x + wrist.x) / 2, y: (s.y + wrist.y) / 2, visibility: 1 };
  return lms;
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};
const percentile = (a: number[], p: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN;
};

/** Калибровка из замеров: покой — медиана, максимум — 90-й перцентиль удержания. */
export function calibrationFromSamples(
  arm: Arm,
  rest: number[],
  max: number[],
  cfg: ExerciseConfig,
): Calibration | null {
  if (rest.length < 10 || max.length < 10) return null;
  const r = median(rest);
  const m = percentile(max, 0.9);
  const cal = { arm, movement: cfg.id, rest: r, max: m, date: new Date().toISOString() };
  return calibrationOk(cal, cfg) ? cal : null;
}

/**
 * Правдоподобна ли калибровка. Для подъёма вперёд покой — кисть заметно ниже плеча:
 * если рука лежала на колене или подлокотнике, цель окажется не там и повторы не засчитаются.
 */
export function calibrationOk(c: Calibration, cfg: ExerciseConfig) {
  if (!(c.max - c.rest >= cfg.minCalibrationRange)) return false;
  return c.movement !== "flexion" || c.rest <= -0.9;
}

/** Калибровка тестового режима: из искусственных поз, без камеры. */
export function testCalibration(movement: MovementId, arm: Arm): Calibration {
  const at = (k: number) => measure(movement, syntheticPose(movement, arm, k), arm, 1, 0).value ?? 0;
  return { arm, movement, rest: at(0), max: at(1), date: "" };
}
