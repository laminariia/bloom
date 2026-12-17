import type { Landmark } from "@/services/movementAnalyzer";

/** Кисть выше этого уровня (в ширинах плеч ниже линии плеч) — рука поднята для управления. */
const RAISED = 0.75;

/** Кисть: запястье, мизинец, указательный — в среднем точнее одного запястья. */
const HANDS = [
  { s: 11, o: 12, pts: [15, 17, 19] },
  { s: 12, o: 11, pts: [16, 18, 20] },
];

/**
 * Где на экране кружок: поднятая кисть относительно своего плеча. Кадр зеркальный, как в камере:
 * рука вправо — кружок вправо. Возвращает null, если руки опущены или человека не видно.
 */
export function pointer(lms: Landmark[], aspect: number, prefer: number) {
  const L = lms[11], R = lms[12];
  if (!L || !R || !Number.isFinite(aspect) || aspect <= 0 || (L.visibility ?? 0) < 0.5 || (R.visibility ?? 0) < 0.5) return "away" as const;
  const W = Math.hypot((L.x - R.x) * aspect, L.y - R.y);
  if (!Number.isFinite(W) || W < 0.04) return "away" as const;
  let best: { x: number; y: number; hand: number; rel: number } | null = null;
  let sawHand = false;
  for (const [i, h] of HANDS.entries()) {
    const pts = h.pts.map((k,j) => ({p:lms[k],w:j === 0 ? 2 : 1})).filter(({p}) =>
      p && (p.visibility ?? 0) > .5 && Number.isFinite(p.x) && Number.isFinite(p.y) &&
        p.x >= -.02 && p.x <= 1.02 && p.y >= -.02 && p.y <= 1.02);
    if (pts.length < 2) continue;
    sawHand = true;
    const sum = pts.reduce((a,{w}) => a+w,0);
    const px = pts.reduce((a,{p,w}) => a+p.x*w,0)/sum, py = pts.reduce((a,{p,w}) => a+p.y*w,0)/sum;
    const S = lms[h.s], O = lms[h.o];
    const rel = (py - S.y) / W;
    // У уже выбранной руки порог чуть ниже, чтобы кружок не мигал на границе.
    if (rel > RAISED + (i === prefer ? 0.15 : 0)) continue;
    // Центр зоны — на четверть пути от своего плеча к другому: так до обоих краёв экрана тянуться одинаково.
    const cx = S.x + (O.x - S.x) * 0.25;
    const x = 0.5 - ((px - cx) * aspect) / W / 2.4;
    const y = (rel + 1.1) / (RAISED + 1.1);
    if (!best || i === prefer || (best.hand !== prefer && rel < best.rel)) {
      best = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)), hand: i, rel };
    }
  }
  return sawHand ? best : "away" as const;
}
