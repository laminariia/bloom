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
  if (!L || !R || (L.visibility ?? 0) < 0.5 || (R.visibility ?? 0) < 0.5) return "away" as const;
  const W = Math.hypot((L.x - R.x) * aspect, L.y - R.y);
  if (W < 0.04) return "away" as const;
  let best: { x: number; y: number; hand: number; rel: number } | null = null;
  for (const [i, h] of HANDS.entries()) {
    const pts = h.pts.map((k) => lms[k]).filter((p) => p && (p.visibility ?? 0) > 0.5);
    if (!pts.length) continue;
    const px = pts.reduce((a, p) => a + p.x, 0) / pts.length, py = pts.reduce((a, p) => a + p.y, 0) / pts.length;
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
  return best;
}
