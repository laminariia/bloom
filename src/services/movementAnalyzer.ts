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
  | "position-changed" // поворот, смещение или слишком маленький силуэт
  | "interrupted" // слишком большой интервал между замерами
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
  !!p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
  (p.visibility ?? 0) >= min && (p.visibility ?? 0) <= 1;

/**
 * Система координат корпуса: o — наружу от второго плеча, d — вниз перпендикулярно линии плеч,
 * W — ширина плеч. Это уменьшает влияние наклона и расстояния до камеры в плоскости кадра.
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
  // Порог качества проекции, в долях высоты кадра. Не норматив движения.
  if (W < 0.08 || Math.abs(sx) < 0.7 * W) return { q: "position-changed" as const };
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
    // Калибровочные плечи уменьшают шум, но не заменяют проверку живой позы.
    // Допускаем локальное смещение видимого плеча при движении руки перед корпусом.
    const mx = (live.sA.x + live.sB.x - t.sA.x - t.sB.x) * aspect / 2;
    const my = (live.sA.y + live.sB.y - t.sA.y - t.sB.y) / 2;
    if (Math.abs(live.W / W - 1) > 0.32 || Math.hypot(mx, my) > 0.32 * W || dot(live.o, t.o) < 0.85)
      return { value: null, quality: "position-changed" };
  }

  // С видимой кистью, но без локтя нельзя надёжно подтвердить выбранную сторону.
  const el = lms[e];
  if (!seen(el, min)) return { value: null, quality: "arm-hidden" };
  if (!inFrame(el)) return { value: null, quality: "out-of-frame" };
  if (movement === "abduction") {
    const u = t.vec(el);
    if (Math.hypot(u.x, u.y) < 0.3 * W) return { value: null, quality: "facing" };
    const deg = (Math.atan2(dot(u, t.o), dot(u, t.d)) * 180) / Math.PI;
    return { value: Math.max(-30, Math.min(180, deg)), quality: "ok" };
  }

  const wr = lms[w];
  if (!seen(wr, min)) return { value: null, quality: "arm-hidden" };
  if (!inFrame(wr)) return { value: null, quality: "out-of-frame" };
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
  if (t.q !== "ok") return null;
  const W = t.W, o = t.o, d = t.d;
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
/** При большем промежутке между кадрами невозможно подтвердить непрерывность движения. */
export const MAX_FRAME_GAP_MS = 320;

/**
 * Конечный автомат повторений: покой → подъём → удержание в цели → засчитано → возврат в покой.
 * Цель — от rule.lo до rule.hi доли диапазона («окошко» сверху ограничено, обычная цель — нет),
 * и, если задано rule.box, кисть в нужном месте относительно плеча.
 * Следующее повторение возможно только после возврата в покой, поэтому одно движение
 * не засчитывается дважды. Потеря трекинга сбрасывает удержание без штрафа.
 * Длительный выход из цели прерывает ровную серию.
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

  private forgetPose(reference: Landmark[] | null = null) {
    this.lastAt = this.lastIn = this.raw = this.ema = this.candidate = null;
    this.heldMs = 0;
    this.armed = this.broken = false;
    this.ref = reference;
  }

  private lost(quality: Quality) {
    // Даже после нескольких плохих кадров не принимаем суженный силуэт за новый масштаб.
    // Пересесть и заново привязать плечи можно через паузу.
    this.forgetPose(this.ref);
    return this.frame({ quality, phase: "lost" });
  }

  pause() { this.paused = true; this.forgetPose(); }
  resume() { this.paused = false; }
  resetReps() {
    this.reps = 0; this.streak = 0; this.clean = true;
    this.forgetPose();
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
    if (!Number.isFinite(t) || (previous !== null && (dt <= 0 || dt > MAX_FRAME_GAP_MS))) {
      return this.lost("interrupted");
    }
    this.lastAt = t;
    const m = measure(this.cal.movement, lms, this.cal.arm, aspect, min, this.ref);
    if (m.quality !== "ok" || m.value === null) return this.lost(m.quality);

    // Сравниваем соседние замеры, а не руку с запаздывающим фильтром.
    // После скачка нужна вторая близкая точка. Чередование выбросов таймер не запускает.
    if (this.raw !== null && Math.abs(m.value - this.raw) > this.cfg.maxJump) {
      if (this.candidate === null || Math.abs(m.value - this.candidate) > this.cfg.maxJump / 4) {
        this.candidate = m.value;
        this.breakHold();
        return this.frame({ quality: "unstable", phase: "lost", value: null });
      }
    }
    this.candidate = null;
    this.raw = m.value;
    // Привязываем сглаживание ко времени: настройка сохранена для шага 50 мс.
    const alpha = 1 - (1 - this.cfg.smoothing) ** Math.min(3, dt / 50);
    this.ema = this.ema === null ? m.value : this.ema + alpha * (m.value - this.ema);

    const { lo, hi, holdMs, returnFraction, box } = this.rule;
    const progress = this.progressOf(this.ema);
    const rawProgress = this.progressOf(m.value);
    const atRest = progress <= returnFraction && rawProgress <= returnFraction;
    if (atRest) this.ref = lms!;
    const inside = (v: number, r?: [number, number]) => !r || (v >= r[0] && v <= r[1]);
    const inBox = !box || (m.hand && inside(m.hand.x, box.x) && inside(m.hand.y, box.y));
    let otherArmActive = false;
    if (atRest) {
      const other = measure(this.cal.movement, lms, this.cal.arm === "left" ? "right" : "left", aspect, min);
      otherArmActive = other.value !== null && this.progressOf(other.value) > Math.max(0.6, lo);
    }

    if (atRest && !this.armed) { this.armed = true; this.broken = false; }

    let phase: Phase;
    let hold = 0;
    let counted = false;
    const inTarget = progress >= lo && progress <= hi && rawProgress >= lo && rawProgress <= hi && inBox;
    if (this.lastIn !== null && this.lastIn !== previous && t - this.lastIn >= HOLD_GRACE_MS) this.breakHold();
    if (this.armed && inTarget) {
      // Даже небольшой сдвиг корпуса при малом личном диапазоне может имитировать подъём.
      // Цель по-прежнему измеряем от покоя, но рука должна двигаться и относительно живых плеч.
      const live = measure(this.cal.movement, lms, this.cal.arm, aspect, min);
      if (live.value === null) return this.lost(live.quality);
      if (this.progressOf(live.value) <= returnFraction) return this.lost("position-changed");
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
    } else if (this.armed && !atRest && this.lastIn !== null && t - this.lastIn < HOLD_GRACE_MS) {
      // Дрожание у края цели приостанавливает таймер, время вне цели не начисляется.
      hold = this.heldMs / holdMs;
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
  return s.length ? s[Math.floor((s.length - 1) * p)] : NaN;
};

/** Медианы покоя и второй половины комфортного удержания. Отдельные пики не повышают цель. */
export function calibrationFromSamples(
  arm: Arm,
  rest: number[],
  max: number[],
  cfg: ExerciseConfig,
): Calibration | null {
  if (rest.length < 10 || max.length < 10) return null;
  if (!rest.every(Number.isFinite) || !max.every(Number.isFinite)) return null;
  const held = max.slice(Math.floor(max.length / 2));
  const r = median(rest);
  const m = median(held);
  // Если разброс сравним с самим движением, по этим данным задавать цель нельзя.
  const spread = (a: number[]) => percentile(a, 0.8) - percentile(a, 0.2);
  if (Math.max(spread(rest), spread(held)) > (m - r) * 0.4) return null;
  const cal = { arm, movement: cfg.id, rest: r, max: m, date: new Date().toISOString() };
  return calibrationOk(cal, cfg) ? cal : null;
}

/**
 * Правдоподобна ли калибровка. Для подъёма вперёд покой — кисть заметно ниже плеча:
 * если рука лежала на колене или подлокотнике, цель окажется не там и повторы не засчитаются.
 */
export function calibrationOk(c: Calibration, cfg: ExerciseConfig) {
  if (c.movement !== cfg.id || !Number.isFinite(c.max) || !Number.isFinite(c.rest)) return false;
  if (!(c.max - c.rest >= cfg.minCalibrationRange)) return false;
  return c.movement !== "flexion" || c.rest <= -0.9;
}

export interface CalibrationFrame {
  step: "rest" | "max" | "return";
  quality: Quality;
  hold: number;
  amplitude: number | null;
  result: Calibration | null;
}

/** Время подтверждает неподвижность. Амплитуду задаёт только положение руки. */
export function createCalibration(arm: Arm, cfg: ExerciseConfig) {
  let ref: Landmark[] | null = null;
  let rest: number[] = [];
  let baseline = 0;
  let best: Calibration | null = null;
  let last = -Infinity;
  let since = 0;
  let samples: number[] = [];
  let startHeight = 0;
  const { w, s, o } = sideIdx(arm);
  const other = sideIdx(arm === "left" ? "right" : "left");

  return (pose: Landmark[] | null, aspect: number, t: number): CalibrationFrame => {
    const m = measure(cfg.id, pose, arm, aspect, cfg.minVisibility, ref);
    const frame: CalibrationFrame = {
      step: best ? "return" : ref ? "max" : "rest", quality: m.quality,
      hold: 0, amplitude: null, result: null,
    };
    if (t <= last || t - last > MAX_FRAME_GAP_MS) samples = [];
    last = t;
    if (!pose || m.value === null || !Number.isFinite(t)) {
      samples = [];
      return frame;
    }

    const width = Math.hypot((pose[s].x - pose[o].x) * aspect, pose[s].y - pose[o].y);
    const wrist = pose[w];
    if (!seen(wrist, cfg.minVisibility) || !inFrame(wrist)) {
      samples = [];
      frame.quality = "arm-hidden";
      return frame;
    }
    // Ниже зоны управления курсором, включая запас на дрожание кисти.
    const height = (wrist.y - pose[s].y) / width;
    const down = height >= 0.9;
    const otherWrist = pose[other.w];
    const otherRaised = seen(otherWrist, cfg.minVisibility) && otherWrist.y - pose[o].y <= 0.75 * width;
    const value = m.value;
    const delta = value - baseline;
    if (ref) frame.amplitude = Math.max(0, delta);
    const returning = best && down && Math.abs(delta) <= (best.max - baseline) * cfg.returnFraction;
    const eligible = !ref ? down && !otherRaised && (cfg.id !== "flexion" || value <= -0.9)
      : returning || (best ? value > best.max : delta >= cfg.minCalibrationRange);
    if (!eligible) {
      samples = [];
      return frame;
    }

    const tolerance = cfg.minCalibrationRange * 0.35;
    if (samples.some(v => Math.abs(v - value) > tolerance) || (!ref && Math.abs(height - startHeight) > 0.12)) samples = [];
    if (!samples.length) {
      since = t;
      startHeight = height;
    }
    samples.push(value);
    frame.hold = Math.min(1, (t - since) / (returning ? 400 : 1400), samples.length / (returning ? 3 : 10));
    if (frame.hold < 1) return frame;

    if (!ref) {
      ref = pose;
      rest = samples;
      baseline = median(rest);
      frame.step = "max";
    } else if (returning) {
      frame.result = best;
      samples = [];
      return frame;
    } else {
      const cal = calibrationFromSamples(arm, rest, samples, cfg);
      if (cal && (!best || cal.max > best.max)) best = cal;
      if (best) frame.step = "return";
    }
    samples = [];
    frame.hold = 0;
    return frame;
  };
}

/** Калибровка тестового режима: из искусственных поз, без камеры. */
export function testCalibration(movement: MovementId, arm: Arm): Calibration {
  const at = (k: number) => measure(movement, syntheticPose(movement, arm, k), arm, 1, 0).value ?? 0;
  return { arm, movement, rest: at(0), max: at(1), date: "" };
}
