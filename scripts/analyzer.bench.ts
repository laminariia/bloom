// Воспроизводимое сравнение на координатах. Никаких изображений, MediaPipe, DOM или камеры.
import { MovementAnalyzer, syntheticPose, testCalibration } from "../src/services/movementAnalyzer.ts";
import { ACTIONS, exerciseById, taskRule } from "../src/config/exercises.ts";
import { percentile, runs, simulate } from "./analyzer.scenarios.ts";

const action = ACTIONS.find((action) => action.id === "drink")!;
const cal = testCalibration(action.movement, "left");
const cfg = exerciseById(action.movement);
const analyzer = new MovementAnalyzer(cfg, taskRule(cfg, action, cal), cal);
const frames = Array.from({ length: 80 }, (_, i) =>
  syntheticPose(action.movement, "left", Math.min(1, Math.max(0, (i - 5) / 15))));
const elapsed: number[] = [];
for (let i = 0; i < 110_000; i++) {
  const frame = frames[i % frames.length];
  const start = performance.now();
  analyzer.update(frame, 50 * i, 1);
  const end = performance.now();
  if (i >= 10_000) elapsed.push((end - start) * 1000);
}
console.log("update only, µs, p50 / p95:", percentile(elapsed, 0.5)?.toFixed(2), percentile(elapsed, 0.95)?.toFixed(2));
console.table(runs.map((kind) => simulate(kind).metrics));
