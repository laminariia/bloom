// Самопроверка movementAnalyzer: node scripts/analyzer.check.ts
import assert from "node:assert/strict";
import {
  MovementAnalyzer, abductionAngle, calibrationFromSamples, calibrationOk, measure, syntheticPose, targetPoint, testCalibration, type Landmark,
} from "../src/services/movementAnalyzer.ts";
import { ACTIONS, EXERCISES, taskRule, type ExerciseConfig, type TaskRule } from "../src/config/exercises.ts";

const cfg: ExerciseConfig = {
  id: "abduction", title: "", steps: "", instruction: "", calibrateMax: "", targetFraction: 0.7, returnFraction: 0.3,
  holdMs: 600, repsPerTask: 5, minVisibility: 0.6, smoothing: 1, minCalibrationRange: 12, maxJump: 45,
  enabled: true, approvedBySpecialist: false,
};
const rule: TaskRule = { lo: 0.7, hi: Infinity, holdMs: 600, reps: 5, returnFraction: 0.3 };

/** Поза в несзеркаленном кадре: левое плечо справа. Углы отведения в градусах. */
function pose(leftDeg: number, rightDeg = 5, vis = 0.9): Landmark[] {
  const lms: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: vis }));
  const L = 0.15, r = (d: number) => (d * Math.PI) / 180;
  lms[11] = { x: 0.6, y: 0.4, visibility: vis };
  lms[12] = { x: 0.4, y: 0.4, visibility: vis };
  lms[13] = { x: 0.6 + L * Math.sin(r(leftDeg)), y: 0.4 + L * Math.cos(r(leftDeg)), visibility: vis };
  lms[14] = { x: 0.4 - L * Math.sin(r(rightDeg)), y: 0.4 + L * Math.cos(r(rightDeg)), visibility: vis };
  return lms;
}

// Геометрия отведения
assert.ok(Math.abs(abductionAngle(pose(0), "left", 1, 0.6).value!) < 0.01);
assert.ok(Math.abs(abductionAngle(pose(90), "left", 1, 0.6).value! - 90) < 0.01);
assert.ok(Math.abs(abductionAngle(pose(5, 60), "right", 1, 0.6).value! - 60) < 0.01);
assert.equal(abductionAngle(pose(30, 5, 0.2), "left", 1, 0.6).quality, "no-person");
const swapped = pose(30); [swapped[11], swapped[12]] = [swapped[12], swapped[11]];
assert.equal(abductionAngle(swapped, "left", 1, 0.6).quality, "swapped");

// Остальные движения: замер растёт от покоя к максимуму, для обеих рук.
for (const mv of ["flexion", "handToMouth", "crossReach", "abduction"] as const) {
  for (const arm of ["left", "right"] as const) {
    const v = (k: number) => measure(mv, syntheticPose(mv, arm, k), arm, 1, 0.6);
    assert.equal(v(0).quality, "ok", `${mv} ${arm}`);
    assert.ok(v(1).value! - v(0).value! > 0.3, `${mv} ${arm} растёт`);
    assert.ok(v(0.5).value! > v(0).value! && v(0.5).value! < v(1).value!, `${mv} ${arm} монотонно`);
  }
}
// «Рука вперёд»: отведение в сторону не засчитывается.
assert.equal(measure("flexion", syntheticPose("abduction", "left", 0.8), "left", 1, 0.6).quality, "wrong-plane");
// «Рука ко рту» без видимого рта — подсказка, а не замер.
const noMouth = syntheticPose("handToMouth", "left", 1); noMouth[9] = { ...noMouth[9], visibility: 0 };
assert.equal(measure("handToMouth", noMouth, "left", 1, 0.6).quality, "face-hidden");

const cal = { arm: "left" as const, movement: "abduction" as const, rest: 10, max: 70, date: "" };
const run = (a: MovementAnalyzer, seq: (Landmark[] | null)[], t0 = 0) =>
  seq.map((l, i) => a.update(l, t0 + i * 100, 1));

// 1. Нормальное повторение засчитывается один раз, даже при долгом удержании.
let a = new MovementAnalyzer(cfg, rule, cal);
let f = run(a, [pose(10), pose(30), ...Array(20).fill(pose(60)), pose(10)]);
assert.equal(a.reps, 1);
assert.equal(f.filter((x) => x.counted).length, 1);
assert.equal(a.streak, 1);

// 2. Слишком короткое удержание не засчитывается.
a = new MovementAnalyzer(cfg, rule, cal);
run(a, [pose(10), pose(35), pose(60), pose(60), pose(35), pose(10)]);
assert.equal(a.reps, 0);

// 3. Потеря трекинга во время удержания отменяет повтор, нужен новый покой.
a = new MovementAnalyzer(cfg, rule, cal);
run(a, [pose(10), pose(35), pose(60), pose(60), pose(60), null, ...Array(10).fill(pose(60))]);
assert.equal(a.reps, 0);
run(a, [pose(35), pose(10), pose(35), ...Array(8).fill(pose(60))], 5000);
assert.equal(a.reps, 1);

// 4. Движение здоровой руки не засчитывается и даёт подсказку.
a = new MovementAnalyzer(cfg, rule, cal);
f = run(a, [pose(10, 5), ...Array(10).fill(pose(10, 80))]);
assert.equal(a.reps, 0);
assert.ok(f.at(-1)!.otherArmActive);

// 5. Пауза ничего не считает.
a = new MovementAnalyzer(cfg, rule, cal);
a.pause();
run(a, [pose(10), ...Array(10).fill(pose(60))]);
assert.equal(a.reps, 0);

// 6. «Окошко»: выше цели удержание не идёт; сорванное удержание прерывает ровную серию.
const zone: TaskRule = { lo: 0.5, hi: 0.8, holdMs: 600, reps: 3, returnFraction: 0.3 };
a = new MovementAnalyzer(cfg, zone, cal); // диапазон 10..70: окошко 40..58 градусов
f = run(a, [pose(10), ...Array(10).fill(pose(68))]);
assert.equal(a.reps, 0);
assert.equal(f.at(-1)!.phase, "over");
run(a, [pose(50), pose(50), ...Array(4).fill(pose(68)), ...Array(8).fill(pose(50)), pose(10)], 3000); // дольше 300 мс выше окошка
assert.equal(a.reps, 1);
assert.equal(a.streak, 0);
assert.equal(a.clean, false);
run(a, [pose(10), ...Array(9).fill(pose(50)), pose(10)], 6000);
assert.equal(a.reps, 2);
assert.equal(a.streak, 1);

// 7. Калибровка: слишком маленький диапазон отклоняется.
assert.equal(calibrationFromSamples("left", Array(20).fill(10), Array(20).fill(15), cfg), null);
assert.ok(calibrationFromSamples("left", Array(20).fill(10), Array(20).fill(50), cfg));

// 8. Тестовая калибровка даёт рабочий диапазон для каждого движения.
for (const mv of ["abduction", "flexion", "handToMouth", "crossReach"] as const) {
  const c = testCalibration(mv, "right");
  assert.ok(c.max > c.rest, mv);
}

// 9. Цель на экране: кисть, поставленная в targetPoint, даёт замер, равный цели (обратная задача).
for (const aspect of [1, 4 / 3]) {
  for (const arm of ["left", "right"] as const) {
    for (const [mv, v] of [["flexion", -0.6], ["crossReach", 0.5], ["abduction", 70]] as const) {
      const lms = syntheticPose(mv, arm, 0);
      const p = targetPoint(mv, lms, arm, aspect, v)!;
      const w = arm === "left" ? 15 : 16, e = arm === "left" ? 13 : 14;
      lms[w] = { x: p.x, y: p.y, visibility: 1 };
      // для отведения замер идёт по локтю: ставим его на ту же линию от плеча
      const s = lms[arm === "left" ? 11 : 12];
      lms[e] = { x: (s.x + p.x) / 2, y: (s.y + p.y) / 2, visibility: 1 };
      const m = measure(mv, lms, arm, aspect, 0).value!;
      assert.ok(Math.abs(m - v) < 1e-6, `${mv} ${arm} ${aspect}: ${m} != ${v}`);
    }
  }
}

// 10. Короткий выход из цели (< 300 мс) не обрывает удержание, длинный — обрывает.
{
  const cal = { arm: "left" as const, movement: "abduction" as const, rest: 0, max: 100, date: "" };
  const run = (outMs: number) => {
    const a = new MovementAnalyzer(cfg, rule, cal);
    a.update(pose(5), 0, 1);
    a.update(pose(45), 50, 1); // без скачка больше maxJump
    a.update(pose(80), 100, 1);
    a.update(pose(50), 200, 1);
    a.update(pose(50), 100 + outMs, 1);
    a.update(pose(80), 150 + outMs, 1);
    return a.update(pose(80), 700, 1).counted;
  };
  assert.equal(run(150), true, "дрожание прощается");
  assert.equal(run(450), false, "долгий выход обрывает удержание");
}

// 11. Калибровка подъёма вперёд с рукой «на колене» (кисть почти у плеча) отклоняется.
{
  const f = { ...cfg, id: "flexion" as const, minCalibrationRange: 0.35 };
  const c = (rest: number, max: number) => ({ arm: "left" as const, movement: "flexion" as const, rest, max, date: "" });
  assert.equal(calibrationOk(c(-0.3, 0.2), f), false);
  assert.equal(calibrationOk(c(-1.4, -0.2), f), true);
}

// 12. Яблоко — на уровне плеча, но никогда не выше личного максимума.
{
  const apple = ACTIONS.find((x) => x.id === "apple")!, fx = EXERCISES.find((x) => x.id === "flexion")!;
  const c = (rest: number, max: number) => ({ arm: "left" as const, movement: "flexion" as const, rest, max, date: "" });
  const r1 = taskRule(fx, apple, c(-1.5, 0.5));
  assert.ok(Math.abs(r1.goal! - 0.675) < 1e-9 && r1.lo < r1.goal! && r1.hi > r1.goal! && r1.lo > fx.returnFraction);
  assert.equal(taskRule(fx, apple, c(-1.5, -0.5)).goal, 0.85); // до плеча не достаёт — цель ниже его максимума
}

console.log("movementAnalyzer: all checks passed");
