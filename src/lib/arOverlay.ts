import type { ActionId, Arm, Calibration } from "@/types";
import type { ChallengeKind, TaskRule } from "@/config/exercises";
import { LM, targetPoint, type Frame, type Landmark } from "@/services/movementAnalyzer";
import { CAN, FLOSS, LEAF, cupPattern } from "./patterns";

/** Что рисовать поверх камеры: предмет в руке и цель, до которой тянуться. */
export interface Overlay {
  action: ActionId;
  kind: ChallengeKind;
  arm: Arm;
  cal: Calibration;
  rule: TaskRule;
  frame: Frame | null;
}

/** Память между кадрами: когда засчитан последний повтор (для анимаций) и сглаженная цель. */
export interface OverlayAnim {
  reps: number;
  at: number;
  tgt?: { x: number; y: number; action: ActionId };
}

type Pt = { x: number; y: number };

const SOIL = ["DdDDdDDdDDdD", "dDDdDDDdDDdD"];
const SPROUT = [".g.g.", "gGgGg", "..G.."];

/** The soil and particle paths share one landing point, even when a target is near a frame edge. */
export function wateringBed(target: Pt, size: { w: number; h: number }, cell: number): Pt {
  const half = Math.min(size.w / 2, cell * (SOIL[0].length / 2 + 0.2));
  return { x: Math.max(half, Math.min(size.w - half, target.x)), y: size.h - cell * 2.2 };
}

export function wateringDrop(tip: Pt, bed: Pt, phase: number, spread: number): Pt {
  const t = Math.min(1, Math.max(0, phase));
  const endX = bed.x + spread;
  // A soft arc: water starts gently, then accelerates towards the patch.
  return {
    x: tip.x + (endX - tip.x) * t * (0.55 + 0.45 * t),
    y: tip.y + (bed.y - tip.y) * t * t,
  };
}


/**
 * Вышивка на холсте: каждая клетка — крестик цвета мулине с тёмной подложкой, чтобы читался
 * на любом видео. (cx, cy) — точка привязки, anchor — клетка схемы, которая в ней окажется.
 */
function stitch(
  ctx: CanvasRenderingContext2D, pattern: string[], cx: number, cy: number, cell: number,
  anchor: [number, number], angle = 0, flip = false, alpha = 1,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  if (flip) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  const k = cell * 0.36;
  for (const pass of [0, 1]) {
    ctx.lineWidth = pass ? cell * 0.3 : cell * 0.55;
    pattern.forEach((row, r) =>
      [...row].forEach((ch, c) => {
        const col = FLOSS[ch];
        if (!col) return;
        const x = (c - anchor[0] + 0.5) * cell, y = (r - anchor[1] + 0.5) * cell;
        ctx.strokeStyle = pass ? col : "rgba(29,58,42,0.55)";
        ctx.beginPath();
        ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k);
        ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k);
        ctx.stroke();
      }),
    );
  }
  ctx.restore();
}

/** Точка клетки схемы в координатах холста при тех же преобразованиях, что у stitch. */
function cellAt(cx: number, cy: number, cell: number, anchor: [number, number], angle: number, flip: boolean, c: number, r: number): Pt {
  const lx = (c - anchor[0] + 0.5) * cell * (flip ? -1 : 1), ly = (r - anchor[1] + 0.5) * cell;
  return { x: cx + lx * Math.cos(angle) - ly * Math.sin(angle), y: cy + lx * Math.sin(angle) + ly * Math.cos(angle) };
}

/** Цель: пунктирное кольцо; пока рука держит цель, по нему бежит золотая дуга удержания. */
function ring(ctx: CanvasRenderingContext2D, p: Pt, r: number, holding: boolean, hold: number, done = false) {
  ctx.save();
  ctx.lineWidth = 4;
  if (done) {
    ctx.strokeStyle = "#6FA84E";
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  } else if (holding) {
    ctx.strokeStyle = "rgba(233,169,58,0.4)";
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#E9A93A";
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + hold * Math.PI * 2); ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** Яблоко: красный бок с бликом, черенок и листок. (x, y) — центр, r — радиус. */
function drawApple(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, flip: boolean) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.shadowColor = "rgba(20,30,20,0.45)";
  ctx.shadowBlur = r * 0.35;
  ctx.shadowOffsetY = r * 0.12;
  const body = new Path2D();
  body.moveTo(0, -r * 0.72);
  body.bezierCurveTo(r * 0.45, -r * 1.08, r * 1.12, -r * 0.82, r * 1.02, -r * 0.05);
  body.bezierCurveTo(r * 0.95, r * 0.62, r * 0.55, r * 1.02, r * 0.22, r * 0.96);
  body.quadraticCurveTo(0, r * 0.9, -r * 0.22, r * 0.96);
  body.bezierCurveTo(-r * 0.55, r * 1.02, -r * 0.95, r * 0.62, -r * 1.02, -r * 0.05);
  body.bezierCurveTo(-r * 1.12, -r * 0.82, -r * 0.45, -r * 1.08, 0, -r * 0.72);
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
  g.addColorStop(0, "#F0644A");
  g.addColorStop(0.55, "#C8352A");
  g.addColorStop(1, "#7E1F1A");
  ctx.fillStyle = g;
  ctx.fill(body);
  ctx.shadowColor = "transparent";
  // Блик
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.48, -r * 0.3, r * 0.14, r * 0.26, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Черенок
  ctx.strokeStyle = "#5B3A22";
  ctx.lineWidth = r * 0.12;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.68);
  ctx.quadraticCurveTo(r * 0.05, -r * 1.0, r * 0.18, -r * 1.2);
  ctx.stroke();
  // Листок
  ctx.fillStyle = "#4E8F3A";
  ctx.beginPath();
  ctx.moveTo(r * 0.12, -r * 0.98);
  ctx.quadraticCurveTo(r * 0.45, -r * 1.42, r * 0.95, -r * 1.2);
  ctx.quadraticCurveTo(r * 0.55, -r * 0.82, r * 0.12, -r * 0.98);
  ctx.fill();
  ctx.strokeStyle = "rgba(29,58,42,0.6)";
  ctx.lineWidth = r * 0.04;
  ctx.beginPath();
  ctx.moveTo(r * 0.15, -r * 0.98);
  ctx.quadraticCurveTo(r * 0.5, -r * 1.12, r * 0.9, -r * 1.18);
  ctx.stroke();
  ctx.restore();
}

/**
 * Рисует предмет в руке и цель движения поверх кадра. toPx переводит нормированные
 * координаты кадра в пиксели холста. Холст сам отзеркален вместе с видео, поэтому схемы
 * отражаются (flip), чтобы на экране они смотрели правильно.
 */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  lms: Landmark[],
  toPx: (p: Pt) => Pt,
  aspect: number,
  size: { w: number; h: number },
  ov: Overlay,
  anim: OverlayAnim,
  now: number,
) {
  const left = ov.arm === "left";
  const sI = left ? LM.leftShoulder : LM.rightShoulder, oI = left ? LM.rightShoulder : LM.leftShoulder;
  const wI = left ? LM.leftWrist : LM.rightWrist;
  const f = ov.frame;
  /*
   * Когда рука идёт вперёд, она закрывает плечо, и распознавание сдвигает и сужает плечи:
   * цель «плыла» и уменьшалась. Поэтому место и размер цели берём из той же позы покоя,
   * от которой анализатор считает движение, — цель и засчитывание всегда совпадают.
   */
  const body = f?.ref ?? lms;
  if (!body[sI] || !body[oI]) return;
  const S = toPx(body[sI]), O = toPx(body[oI]);
  const W = Math.hypot(S.x - O.x, S.y - O.y);
  if (W < 12) return;
  const out = { x: (S.x - O.x) / W, y: (S.y - O.y) / W };
  const down = out.x >= 0 ? { x: -out.y, y: out.x } : { x: out.y, y: -out.x };
  const flip = out.x < 0;
  const sign = out.x >= 0 ? 1 : -1;
  const hand = (lms[wI]?.visibility ?? 0) > 0.3 ? toPx(lms[wI]) : null;

  const reps = f?.reps ?? 0;
  if (reps !== anim.reps) { if (reps > anim.reps) anim.at = now; anim.reps = reps; }
  const since = now - anim.at;
  const holding = f?.phase === "holding";
  const hold = f?.hold ?? 0;
  const progress = Math.min(1, Math.max(0, f?.progress ?? 0));
  /** Повтор засчитан, рука ещё не вернулась в покой. */
  const done = reps > 0 && f?.phase === "returning";
  const { rest, max } = ov.cal;
  const frac = ov.rule.goal ?? ov.rule.lo;
  const goal = rest + frac * (max - rest);
  // Цель всегда в кадре: если по калибровке она за краем, рисуем её у края — видно, куда тянуться.
  const pad = W * 0.25;
  const target = (depth?: number) => {
    const p = targetPoint(ov.cal.movement, body, ov.arm, aspect, goal, depth);
    if (!p) return null;
    const q = toPx(p);
    // Точки позы дрожат от кадра к кадру: цель стоит на месте, пока сдвиг мал, и плавно догоняет большой.
    const s = anim.tgt;
    if (!s || s.action !== ov.action) anim.tgt = { ...q, action: ov.action };
    else if (Math.hypot(q.x - s.x, q.y - s.y) > W * 0.08) { s.x += (q.x - s.x) * 0.08; s.y += (q.y - s.y) * 0.08; }
    const t = anim.tgt!;
    return { x: Math.min(size.w - pad, Math.max(pad, t.x)), y: Math.min(size.h - pad, Math.max(pad, t.y)) };
  };
  const cell = W * 0.075;

  if (ov.action === "water") {
    // Лейка висит в кисти за ручку; поднимаете руку — носик наклоняется над грядкой.
    const guide = target();
    const bed = guide ? wateringBed(guide, size, cell) : null;
    if (guide && bed) {
      ring(ctx, guide, W * 0.3, holding, hold, done && since < 900);
      stitch(ctx, SOIL, bed.x, bed.y, cell, [6, 1]);
      for (let i = 0; i < reps; i++) stitch(ctx, SPROUT, bed.x + (i - (ov.rule.reps - 1) / 2) * cell * 3.4, bed.y - cell * 1.2, cell, [2.5, 2.5]);
    }
    if (!hand) return;
    const angle = sign * progress * 0.7;
    stitch(ctx, CAN, hand.x, hand.y, cell, [3.5, 0.4], angle, flip);
    if (holding && bed) {
      const tip = cellAt(hand.x, hand.y, cell, [3.5, 0.4], angle, flip, 9, 1);
      ctx.fillStyle = FLOSS.w;
      for (let i = 0; i < 10; i++) {
        const k = (now / 590 + i / 10) % 1;
        const p = wateringDrop(tip, bed, k, (i % 3 - 1) * cell * 0.65);
        ctx.beginPath();
        ctx.arc(p.x, p.y, cell * (0.26 + 0.11 * k), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (ov.action === "drink") {
    // Кольцо стоит на личном пороге, реальный стакан не нужен.
    const m = target();
    if (m) ring(ctx, m, W * 0.22, holding, hold, done && since < 900);
    if (!hand) return;
    const glass = cupPattern(Math.ceil((1 - reps / ov.rule.reps) * 4));
    stitch(ctx, glass, hand.x - out.x * cell, hand.y, cell, [3.5, 3.5], -sign * progress * 0.5, false);
    return;
  }

  if (ov.action === "apple") {
    // Высота яблока зависит от текущего замера.
    const t = target();
    const r = W * 0.24;
    if (t) {
      ctx.save();
      ctx.strokeStyle = "#6B4426";
      ctx.lineWidth = W * 0.07;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(t.x + out.x * W * 1.3, t.y - W * 0.85);
      ctx.quadraticCurveTo(t.x + out.x * W * 0.4, t.y - W * 0.8, t.x + out.x * r * 0.18, t.y - r * 1.2);
      ctx.stroke();
      ctx.restore();
      if (holding || done) ring(ctx, t, r * 1.45, holding, hold, done && since < 900);
      if (!done) drawApple(ctx, t.x, t.y, r, flip);
    }
    if (hand && done) drawApple(ctx, hand.x, hand.y, r * 0.8, flip);
    return;
  }

  if (ov.action === "leaf") {
    // Листок лежит у другого плеча; засчитали — он улетает, после покоя падает новый.
    const t = target(ov.rule.depth);
    if (!t) return;
    if (done && since < 1000) {
      const k = since / 1000;
      stitch(ctx, LEAF, t.x - out.x * W * 0.8 * k, t.y - W * 0.9 * k, cell, [3, 3], k * 6, flip, 1 - k);
    } else if (!done) {
      ring(ctx, t, W * 0.26, holding, hold);
      stitch(ctx, LEAF, t.x, t.y, cell, [3, 3], Math.sin(now / 420) * 0.15, flip);
    }
    return;
  }

  // belt: ремень идёт от стойки над плечом к кисти; у другого бедра — пряжка.
  const t = target(ov.rule.depth);
  if (!t) return;
  const buckle = { x: t.x, y: Math.min(t.y, size.h - W * 0.2) };
  const A = { x: S.x - down.x * W * 0.75 + out.x * W * 0.3, y: S.y - down.y * W * 0.75 + out.y * W * 0.3 };
  const E = done ? buckle : hand;
  ring(ctx, buckle, W * 0.32, holding, hold, done && since < 900);
  ctx.save();
  ctx.fillStyle = "#c9d2da";
  ctx.strokeStyle = "rgba(29,58,42,0.6)";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(buckle.x - W * 0.15, buckle.y - W * 0.09, W * 0.3, W * 0.18, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = done ? "#6FA84E" : FLOSS.A;
  ctx.beginPath(); ctx.roundRect(buckle.x - W * 0.07, buckle.y - W * 0.05, W * 0.14, W * 0.1, 4); ctx.fill();
  if (E) {
    ctx.lineCap = "round";
    ctx.strokeStyle = "#3b4552";
    ctx.lineWidth = W * 0.15;
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(E.x, E.y); ctx.stroke();
    ctx.strokeStyle = "#9aa7b5";
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(E.x, E.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#c9d2da";
    ctx.beginPath(); ctx.arc(E.x, E.y, W * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
