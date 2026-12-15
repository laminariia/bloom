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

const inFrame = (p: Landmark) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
const seen = (p: Landmark | undefined, min: number) =>
  !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.visibility !== undefined &&
  p.visibility >= min && p.visibility <= 1;

/**
 * Система координат корпуса: o — наружу от второго плеча, d — вниз перпендикулярно линии плеч,
 * W — ширина плеч. Все замеры считаются в ней, поэтому наклон корпуса и расстояние до камеры не мешают.
 * aspect = ширина/высота видео (нормированные x и y имеют разный масштаб).
 */
function torso(lms: Landmark[] | null | undefined, arm: Arm, aspect: number, min: number) {
  if (!lms || lms.length < 17 || !Number.isFinite(aspect) || aspect <= 0) return { q: "no-person" as const };
  const { s, o } = sideIdx(arm);
  const sA = lms[s], sB = lms[o];
  if (!seen(sA, min) || !seen(sB, min)) return { q: "no-person" as const };
  if (!inFrame(sA) || !inFrame(sB)) return { q: "out-of-frame" as const };
  const sx = (sB.x - sA.x) * aspect, sy = sB.y - sA.y;
  const W = Math.hypot(sx, sy);
  // Слишком узкая или повёрнутая проекция даёт ненадёжный масштаб.
  if (W < 0.08 || Math.abs(sx) < 0.7 * W) return { q: "unstable" as const };
  const ox = -sx / W, oy = -sy / W;
  // В несзеркаленном кадре левое плечо человека справа (больше x).
  if ((arm === "left" && ox <= 0) || (arm === "right" && ox >= 0)) return { q: "swapped" as const };
  let dx = -oy, dy = ox;
  if (dy < 0) { dx = -dx; dy = -dy; }
  const vec = (p: Landmark) => ({ x: (p.x - sA.x) * aspect, y: p.y - sA.y });
  return { q: "ok" as const, sA, sB, W, o: { x: ox, y: oy }, d: { x: dx, y: dy }, vec };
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
  if (!lms) return { value: null, quality: "no-person" };
  const live = torso(lms, arm, aspect, min);
  if (live.q !== "ok") return { value: null, quality: live.q };
  const t = ref ? torso(ref, arm, aspect, min) : live;
  if (t.q !== "ok") return { value: null, quality: t.q };
  const { e, w } = sideIdx(arm);
  const W = t.W;
  if (ref) {
    const shiftX = (live.sA.x + live.sB.x - t.sA.x - t.sB.x) * aspect / 2;
    const shiftY = (live.sA.y + live.sB.y - t.sA.y - t.sB.y) / 2;
    if (Math.abs(live.W / W - 1) > 0.32 || Math.hypot(shiftX, shiftY) > 0.32 * W || dot(live.o, t.o) < 0.85)
      return { value: null, quality: "unstable" };
  }
  const el = lms[e], wr = lms[w];
  if (!seen(el, min) || !seen(wr, min)) return { value: null, quality: "arm-hidden" };
  if (!inFrame(el) || !inFrame(wr)) return { value: null, quality: "out-of-frame" };

  if (movement === "abduction") {
    const u = t.vec(el);
    if (Math.hypot(u.x, u.y) < 0.3 * W) return { value: null, quality: "facing" };
    const deg = (Math.atan2(dot(u, t.o), dot(u, t.d)) * 180) / Math.PI;
    return { value: Math.max(-30, Math.min(180, deg)), quality: "ok" };
  }

  const u = t.vec(wr);
  const hand = { x: dot(u, t.o) / W, y: dot(u, t.d) / W };

  if (movement === "flexion") {
    // Рука уходит в сторону (отведение), а не вперёд: не засчитываем и подсказываем.
    if (hand.x > 0.8 && hand.y < 1.2) return { value: null, quality: "wrong-plane" };
    return { value: -hand.y, quality: "ok", hand };
  }

  if (movement === "handToMouth") {
    const mL = lms[LM.mouthLeft], mR = lms[LM.mouthRight];
    if (!seen(mL, min) || !seen(mR, min) || !inFrame(mL) || !inFrame(mR)) return { value: null, quality: "face-hidden" };
    const m = t.vec({ x: (mL.x + mR.x) / 2, y: (mL.y + mR.y) / 2 });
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
  if (t.q !== "ok" || !lms || !Number.isFinite(value)) return null;
  const W = t.W, o = t.o, d = t.d;
  const at = (k: number, m: number) => ({ x: k * o.x + m * d.x, y: k * o.y + m * d.y });
  let u: { x: number; y: number };
  if (movement === "abduction") {
    const a = (value * Math.PI) / 180;
    u = at(1.2 * W * Math.sin(a), 1.2 * W * Math.cos(a)); // кисть примерно в 1,2 ширины плеч от плеча
  } else if (movement === "flexion") {
    u = at(0, -value * W); // прямо перед плечом, на нужной высоте: туда в кадре приходит вытянутая вперёд кисть
  } else if (movement === "handToMouth") {
    // Цель лежит на пути от кисти в покое ко рту. Самого рта достигать не нужно.
    const mL = lms[LM.mouthLeft], mR = lms[LM.mouthRight], wrist = lms[sideIdx(arm).w];
    if (!seen(mL, 0.3) || !seen(mR, 0.3) || !seen(wrist, 0.3)) return null;
    const x = (mL.x + mR.x) / 2, y = (mL.y + mR.y) / 2;
    const dist = Math.hypot((wrist.x - x) * aspect, wrist.y - y);
    if (dist === 0) return null;
    const k = -value * W / dist;
    return { x: x + k * (wrist.x - x), y: y + k * (wrist.y - y) };
  } else {
    u = at(-value * W, depth * W);
  }
  return { x: t.sA.x + u.x / aspect, y: t.sA.y + u.y };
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
/** После пропуска кадров нельзя подтвердить непрерывность удержания. */
export const MAX_FRAME_GAP_MS = 320;

/**
 * Конечный автомат повторений: покой → подъём → удержание в цели → засчитано → возврат в покой.
 * Цель — от rule.lo до rule.hi доли комфортного диапазона,
 * и, если задано rule.box, кисть в нужном месте относительно плеча.
 * Следующее повторение возможно только после возврата в покой, поэтому одно движение
 * не засчитывается дважды. Потеря трекинга или выход из цели сбрасывает удержание;
 * такой срыв прерывает ровную серию, но ничего не отнимает.
 * Плечи для замера берутся из позы в покое (ref) и обновляются, пока рука опущена.
 */
export class MovementAnalyzer {
  private ema: number | null = null;
  private armed = false;
  private lastAt: number | null = null;
  private lastIn: number | null = null;
  private heldMs = 0;
  private broken = false;
  private raw: number | null = null;
  private candidate: number | null = null;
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

  private forgetAttempt() {
    this.lastAt = this.lastIn = this.ema = this.raw = this.candidate = null;
    this.heldMs = 0;
    this.armed = this.broken = false;
    this.ref = null;
  }
  private lost(quality: Quality) {
    this.forgetAttempt();
    return this.frame({ quality, phase: "lost" });
  }
  pause() { this.paused = true; this.forgetAttempt(); }
  resume() { this.paused = false; }
  resetReps() {
    this.reps = 0; this.streak = 0; this.clean = true;
    this.forgetAttempt();
  }

  private frame(p: Partial<Frame>): Frame {
    return {
      quality: "ok", phase: "rest", value: this.ema, progress: 0, hold: 0, reps: this.reps,
      streak: this.streak, clean: this.clean, counted: false, otherArmActive: false, ref: this.ref, ...p,
    };
  }

  /** Удержание оборвалось до засчитывания. */
  private breakHold() {
    if (this.lastIn !== null) this.broken = true;
    this.lastIn = null;
    this.heldMs = 0;
  }

  private progressOf(v: number) {
    const range = this.cal.max - this.cal.rest || 1;
    return Math.max(0, Math.min(1.2, (v - this.cal.rest) / range));
  }

  update(lms: Landmark[] | null | undefined, t: number, aspect: number): Frame {
    if (this.paused) return this.frame({ phase: "paused" });
    const min = this.cfg.minVisibility;
    const previous = this.lastAt;
    const dt = previous === null ? 0 : t - previous;
    if (!calibrationOk(this.cal, this.cfg) || !Number.isFinite(t) ||
      (previous !== null && (dt <= 0 || dt > MAX_FRAME_GAP_MS))) return this.lost("unstable");
    this.lastAt = t;
    const m = measure(this.cal.movement, lms, this.cal.arm, aspect, min, this.ref);
    if (m.quality !== "ok" || m.value === null) return this.lost(m.quality);

    // Сглаживание не должно скрывать выход за комфортный предел. Нужен новый покой.
    if (m.value > this.cal.max) {
      this.armed = false;
      this.breakHold();
      this.raw = this.ema = m.value;
      this.candidate = null;
      return this.frame({ phase: "over", progress: this.progressOf(m.value) });
    }

    // Резкий скачок должен подтвердиться соседним замером. Фильтр может отставать от кисти.
    if (this.raw !== null && Math.abs(m.value - this.raw) > this.cfg.maxJump &&
      (this.candidate === null || Math.abs(m.value - this.candidate) > this.cfg.maxJump / 4)) {
      this.candidate = m.value;
      this.breakHold();
      return this.frame({ quality: "unstable", phase: "lost", value: null });
    }
    this.candidate = null;
    this.raw = m.value;
    this.ema = this.ema === null ? m.value : this.ema + this.cfg.smoothing * (m.value - this.ema);

    const { lo, hi, holdMs, returnFraction, box } = this.rule;
    const progress = this.progressOf(this.ema);
    const rawProgress = this.progressOf(m.value);
    const atRest = progress <= returnFraction && rawProgress <= returnFraction;
    if (atRest) this.ref = lms!;
    const inside = (v: number, r?: [number, number]) => !r || (v >= r[0] && v <= r[1]);
    const inBox = !box || (m.hand && inside(m.hand.x, box.x) && inside(m.hand.y, box.y));
    const other = measure(this.cal.movement, lms, this.cal.arm === "left" ? "right" : "left", aspect, this.cfg.minVisibility);
    const otherArmActive =
      progress < returnFraction && other.value !== null && this.progressOf(other.value) > Math.max(0.6, lo);

    if (atRest && !this.armed) { this.armed = true; this.broken = false; }

    let phase: Phase;
    let hold = 0;
    let counted = false;
    const inTarget = progress >= lo && progress <= hi && rawProgress >= lo && rawProgress <= hi && inBox;
    if (this.lastIn !== null && previous !== this.lastIn && t - this.lastIn >= HOLD_GRACE_MS) this.breakHold();
    if (this.armed && inTarget) {
      // Наклон корпуса с неподвижной рукой не должен имитировать достижение цели.
      const live = measure(this.cal.movement, lms, this.cal.arm, aspect, min);
      if (live.value === null) return this.lost(live.quality);
      if (this.progressOf(live.value) <= returnFraction || live.value > this.cal.max) return this.lost("unstable");
      if (this.lastIn !== null && this.lastIn === previous) this.heldMs += dt;
      this.lastIn = t;
      hold = Math.min(1, this.heldMs / holdMs);
      phase = "holding";
      if (hold >= 1) {
        this.reps++;
        if (this.broken) { this.streak = 0; this.clean = false; } else this.streak++;
        counted = true;
        this.armed = false;
        this.lastIn = null;
        this.heldMs = 0;
        phase = "returning";
      }
    } else if (this.armed && !atRest && rawProgress <= hi && this.lastIn !== null && t - this.lastIn < HOLD_GRACE_MS) {
      // Короткое дрожание у нижнего края приостанавливает замер, время вне цели не начисляется.
      hold = this.heldMs / holdMs;
      phase = "holding";
    } else {
      this.breakHold();
      phase = !this.armed ? "returning" : Math.max(progress, rawProgress) > hi ? "over" : progress > returnFraction ? "raising" : "rest";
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
    // Даже на тестовых 120% кисть ещё не прошла мимо рта, замер монотонен.
    wrist = lerp(rest, { x: 0.5, y: 0.29 }, amount / 1.2);
  } else {
    wrist = lerp(rest, { x: o.x, y: o.y + 0.04 }, amount);
  }
  lms[w] = wrist;
  lms[e] = { x: (s.x + wrist.x) / 2, y: (s.y + wrist.y) / 2, visibility: 1 };
  return lms;
}

/** Границы измерителя, не нормативы амплитуды. */
export function isPlausibleValue(movement: MovementId, value: number): boolean {
  if (!Number.isFinite(value)) return false;
  switch (movement) {
    case "abduction": return value >= -30 && value <= 180;
    case "handToMouth": return value >= -4 && value <= 0;
    case "flexion":
    case "crossReach": return Math.abs(value) <= 4;
    default: return false;
  }
}

/** Отсекаем одиночные пики с обоих концов, но не принимаем разброс или дрейф за удержание. */
function stableCenter(samples: number[], cfg: ExerciseConfig): number | null {
  if (samples.length < 10 || !samples.every(v => isPlausibleValue(cfg.id, v))) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const trim = Math.floor(samples.length / 10);
  if (sorted[sorted.length - 1 - trim] - sorted[trim] > cfg.minCalibrationRange * 0.4) return null;
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}

/** Для обоих положений берём медиану устойчивого интервала, не максимум отдельных кадров. */
export function calibrationFromSamples(
  arm: Arm,
  rest: number[],
  max: number[],
  cfg: ExerciseConfig,
): Calibration | null {
  const r = stableCenter(rest, cfg);
  const m = stableCenter(max, cfg);
  if (r === null || m === null) return null;
  const cal = { arm, movement: cfg.id, rest: r, max: m, date: new Date().toISOString() };
  return calibrationOk(cal, cfg) ? cal : null;
}

export function calibrationOk(c: Calibration, cfg: ExerciseConfig) {
  return c.movement === cfg.id && (c.arm === "left" || c.arm === "right") &&
    isPlausibleValue(cfg.id, c.rest) && isPlausibleValue(cfg.id, c.max) &&
    c.max - c.rest >= cfg.minCalibrationRange;
}

const WINDOW_MS = 1500;
export interface CalibrationStatus {
  phase: "lower" | "move" | "return";
  amplitude?: number;
  step: "rest" | "max" | "failed" | "done";
  progress: number;
  quality: Quality;
  calibration: Calibration | null;
}

/** После каждой кнопки ждём опущенных рук. Храним только измерения, без видеокадров. */
export class CalibrationCapture {
  private cfg: ExerciseConfig;
  private arm: Arm;
  private status: CalibrationStatus = { step: "rest", phase: "lower", progress: 0, quality: "ok", calibration: null };
  private samples: { t: number; value: number; depth: number }[] = [];
  private best: Calibration | null = null;
  private demo: boolean;
  private rest = 0;
  private restDepth = 0;

  constructor(cfg: ExerciseConfig, arm: Arm, demo = false) {
    this.demo = demo;
    this.cfg = cfg;
    this.arm = arm;
  }

  private transition(step: CalibrationStatus["step"], phase: CalibrationStatus["phase"], quality: Quality = "ok") {
    this.samples = [];
    this.status = { step, phase, quality, progress: step === "done" ? 1 : 0, calibration: step === "done" ? this.best : null };
    return this.status;
  }

  update(landmarks: Landmark[] | null, t: number, aspect: number): CalibrationStatus {
    const { step, phase } = this.status;
    if (step === "done" || step === "failed") return this.status;
    const last = this.samples.at(-1);
    if (!Number.isFinite(t) || (last && (t <= last.t || t - last.t > MAX_FRAME_GAP_MS)))
      return this.transition(step, phase, "unstable");
    const m = measure(this.cfg.id, landmarks, this.arm, aspect, this.cfg.minVisibility);
    if (!landmarks || m.value === null || m.quality !== "ok") return this.transition(step, phase, m.quality);
    const value = m.value;
    if (!isPlausibleValue(this.cfg.id, value)) return this.transition(step, phase, "unstable");

    const { s, o, w } = sideIdx(this.arm);
    const shoulder = landmarks[s], opposite = landmarks[o];
    const width = Math.hypot((shoulder.x - opposite.x) * aspect, shoulder.y - opposite.y);
    const height = (landmarks[w].y - shoulder.y) / width;
    const other = landmarks[sideIdx(this.arm === "left" ? "right" : "left").w];
    const otherRaised = seen(other, this.cfg.minVisibility) && other.y - opposite.y <= 0.75 * width;
    const delta = value - this.rest;
    const amplitude = step === "max" && phase !== "lower" ? Math.max(0, delta) : undefined;
    const range = this.cfg.minCalibrationRange;
    const atRest = height >= 0.9 && !otherRaised;
    const returning = this.best && atRest && Math.abs(delta) <= (this.best.max - this.rest) * this.cfg.returnFraction;
    const eligible = phase === "lower" ? atRest && (step === "rest" || Math.abs(delta) <= range / 2)
      : returning || (this.best ? value > this.best.max : delta >= range);
    if (!eligible) return { ...this.transition(step, phase), amplitude };

    const depth = m.hand?.y ?? height;
    if (this.samples.some(sample => Math.abs(sample.value - value) > range * 0.4 ||
      Math.abs(sample.depth - depth) > 0.12)) this.samples = [];
    this.samples.push({ t, value, depth });
    const elapsed = t - this.samples[0].t;
    const short = returning || (step === "max" && phase === "lower");
    const progress = Math.min(1, elapsed / (short ? 400 : WINDOW_MS), this.samples.length / (short ? 3 : 10));
    if (progress < 1) return { ...this.status, quality: "ok", progress, amplitude };
    if (returning) return this.transition("done", phase);
    if (short) return this.transition("max", "move");

    const center = stableCenter(this.samples.map(s => s.value), this.cfg);
    const centerDepth = this.cfg.id === "crossReach" ? stableCenter(this.samples.map(s => s.depth), this.cfg) : 0;
    if (center === null || centerDepth === null) return this.transition(step, phase, "unstable");
    if (step === "rest") {
      this.rest = center;
      this.restDepth = centerDepth;
      return this.transition("max", this.demo ? "move" : "lower");
    }
    const cal: Calibration = { arm: this.arm, movement: this.cfg.id, date: new Date().toISOString(), rest: this.rest, max: center };
    if (!calibrationOk(cal, this.cfg)) return this.transition(step, phase, "unstable");
    if (this.cfg.id === "crossReach") cal.depth = { rest: this.restDepth, max: centerDepth };
    this.best = cal;
    return this.transition(this.demo ? "done" : "max", "return");
  }
}

/** Калибровка тестового режима: из искусственных поз, без камеры. */
export function testCalibration(movement: MovementId, arm: Arm): Calibration {
  const at = (k: number) => measure(movement, syntheticPose(movement, arm, k), arm, 1, 0);
  const rest = at(0), max = at(1);
  const c: Calibration = { arm, movement, rest: rest.value!, max: max.value!, date: "" };
  if (movement === "crossReach") c.depth = { rest: rest.hand!.y, max: max.hand!.y };
  return c;
}
