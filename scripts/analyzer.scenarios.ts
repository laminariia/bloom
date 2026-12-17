// Воспроизводимое сравнение на координатах. Никаких изображений, MediaPipe, DOM или камеры.
import { MovementAnalyzer, measure, syntheticPose, testCalibration } from "../src/services/movementAnalyzer.ts";
import { ACTIONS, exerciseById, taskRule } from "../src/config/exercises.ts";

export const runs = [
  "clean", "jitter", "scale", "slow", "occluded", "turn", "narrow", "low-confidence", "gap", "other-arm",
] as const;
export const percentile = (a: number[], p: number) => {
  const sorted = [...a].sort((a, b) => a - b);
  return sorted[Math.ceil(p * sorted.length) - 1] ?? null;
};

export function simulate(kind: typeof runs[number]) {
  const dt = kind === "slow" ? 125 : 50;
  let received = 0, lost = 0, reps = 0, skipped = 0;
  const delay: number[] = [];
  const trials = new Map<string, number>();
  for (const action of ACTIONS) {
    for (const arm of ["left", "right"] as const) {
      const movement = action.movement;
      const cfg = exerciseById(movement);
      const cal = testCalibration(movement, arm);
      const rule = taskRule(cfg, action, cal);
      const analyzer = new MovementAnalyzer(cfg, rule, cal);
      let firstRaw = -1;
      // 4 секунды: покой, подъём за 750 мс, затем неподвижная цель.
      for (let t = 0; t < 4000; t += dt) {
        if (kind === "gap" && t >= 850 && t < 1850) { skipped++; continue; }
        const amount = Math.min(1, Math.max(0, (t - 250) / 750));
        const side = kind === "other-arm" ? (arm === "left" ? "right" : "left") : arm;
        const pose = syntheticPose(movement, side, amount);
        // Задержка сверх заданного удержания от пересечения порога чистой траекторией.
        const raw = measure(movement, pose, arm, 1, cfg.minVisibility).value;
        if (raw !== null && firstRaw === -1 && raw >= cal.rest + (cal.max - cal.rest) * rule.lo) firstRaw = t;
        if (kind === "scale") {
          const scale = arm === "left" ? 0.72 : 1.22;
          for (const p of pose) {
            p.x = 0.5 + (p.x - 0.5) * scale;
            p.y = 0.5 + (p.y - 0.5) * scale;
          }
        }
        if (kind === "jitter") {
          pose.forEach((p, i) => {
            p.x += 0.004 * Math.sin(t / 63 + i);
            p.y += 0.004 * Math.cos(t / 57 + i);
          });
        }
        if (t >= 650) {
          if (kind === "occluded") pose[arm === "left" ? 11 : 12].visibility = 0.15;
          if (kind === "narrow") { pose[11].x = 0.55; pose[12].x = 0.45; }
          if (kind === "turn") [pose[11], pose[12]] = [pose[12], pose[11]];
          if (kind === "low-confidence") for (const point of pose) point.visibility = 0.2;
        }
        const frame = analyzer.update(pose, t, 1);
        received++;
        if (frame.phase === "lost") lost++;
        if (frame.counted) {
          reps++;
          if (firstRaw !== -1) delay.push(t - firstRaw - rule.holdMs);
        }
      }
      trials.set(`${action.id} ${arm}`, analyzer.reps);
    }
  }
  return { trials, metrics: { kind, hz: 1000 / dt, received, skipped, lost, reps, overHoldP50ms: percentile(delay, 0.5), p95ms: percentile(delay, 0.95) } };
}

