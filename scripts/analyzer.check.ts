// Самопроверка movementAnalyzer: node scripts/analyzer.check.ts
import assert from "node:assert/strict";
import {
  MovementAnalyzer, abductionAngle, calibrationFromSamples, calibrationOk, createCalibration, measure, syntheticPose, targetPoint, testCalibration, type Landmark,
} from "../src/services/movementAnalyzer.ts";
import { runs, simulate } from "./analyzer.scenarios.ts";
import { pointer } from "../src/lib/handPointer.ts";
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
run(a, [pose(10), pose(30), pose(50), pose(50), ...Array(4).fill(pose(68)), ...Array(8).fill(pose(50)), pose(10)], 1200); // дольше 300 мс выше окошка
assert.equal(a.reps, 1);
assert.equal(a.streak, 0);
assert.equal(a.clean, false);
run(a, [pose(10), ...Array(9).fill(pose(50)), pose(10)], 2900);
assert.equal(a.reps, 2);
assert.equal(a.streak, 1);

// 7. Калибровка: слишком маленький диапазон отклоняется.
assert.equal(calibrationFromSamples("left", Array(20).fill(10), Array(20).fill(15), cfg), null);
assert.ok(calibrationFromSamples("left", Array(20).fill(10), Array(20).fill(50), cfg));

for (const ex of EXERCISES) for (const arm of ["left", "right"] as const) {
  const update = createCalibration(arm, ex);
  let t = 0;
  function feed(amount: number | null, count: number) {
    const pose = amount === null ? null : syntheticPose(ex.id, arm, amount);
    let state = update(pose, 1, t += 80);
    for (let i = 1; i < count; i++) state = update(pose, 1, t += 80);
    return state;
  }
  assert.equal(feed(1, 100).hold, 0, "поднятая для выбора рука");
  const otherRaised = syntheticPose("handToMouth", arm === "left" ? "right" : "left", 1);
  for (let i = 0; i < 30; i++) assert.equal(update(otherRaised, 1, t += 80).hold, 0);
  assert.equal(feed(0, 30).step, "max");
  assert.equal(feed(0, 120).hold, 0, "можно не спешить");
  feed(0.5, 9);
  assert.equal(feed(null, 3).hold, 0);
  feed(0.5, 9);
  t += 1000;
  assert.equal(feed(0.5, 1).hold, 0);
  assert.equal(feed(0, 15).step, "max", "короткий взмах не считается");
  for (let i = 1; i <= 60; i++) assert.equal(feed(i / 100, 1).result, null);
  assert.equal(feed(0.65, 25).step, "return");
  feed(1, 1);
  const result = feed(0, 12).result;
  assert.ok(result);
  assert.equal(result.max, measure(ex.id, syntheticPose(ex.id, arm, 0.65), arm, 1, ex.minVisibility).value);
}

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
    for (let t = 250; t <= 100 + outMs; t += 50) a.update(pose(50), t, 1);
    for (let t = 150 + outMs; t <= 700; t += 50) a.update(pose(80), t, 1);
    assert.equal(a.reps, 0, "время вне цели не идёт в зачёт");
    a.update(pose(80), 800, 1);
    return a.update(pose(80), 900, 1).counted;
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

// 13. Подъём вперёд: рука закрыла плечо, и оно «съехало» — замер идёт от плеч покоя, повтор засчитан.
{
  const fx = EXERCISES.find((x) => x.id === "flexion")!;
  const c = testCalibration("flexion", "left");
  const r: TaskRule = { lo: 0.7, hi: Infinity, holdMs: 100, reps: 5, returnFraction: 0.3, box: { x: [-0.75, 0.75] } };
  const a = new MovementAnalyzer({ ...fx, smoothing: 1 }, r, c);
  [0, 0.3, 0.6].forEach((k, i) => a.update(syntheticPose("flexion", "left", k), i * 50, 1));
  const up = () => {
    const l = syntheticPose("flexion", "left", 1);
    l[11] = { x: 0.56, y: 0.34, visibility: 1 }; // плечо поднялось и сузилось
    return l;
  };
  assert.ok(a.update(up(), 150, 1).progress > 0.9);
  assert.equal(a.update(up(), 300, 1).counted, true);

  // Кисть на той же высоте, но перед другим плечом — мимо яблока, не засчитывается.
  const b = new MovementAnalyzer({ ...fx, smoothing: 1 }, r, c);
  [0, 0.3, 0.6].forEach((k, i) => b.update(syntheticPose("flexion", "left", k), i * 50, 1));
  const across = syntheticPose("flexion", "left", 1);
  across[15] = { x: 0.41, y: 0.4, visibility: 1 };
  const fr = [150, 300, 450, 600].map((t) => b.update(across, t, 1));
  assert.equal(b.reps, 0, JSON.stringify(fr.at(-1)!.phase));
}

// 14. Листок: быстрое касание через грудь засчитывается, у живота — нет.
{
  const leaf = ACTIONS.find((x) => x.id === "leaf")!, cr = EXERCISES.find((x) => x.id === "crossReach")!;
  const c = testCalibration("crossReach", "left");
  const r = taskRule(cr, leaf, c);
  const swipe = (y: number) => {
    const a = new MovementAnalyzer(cr, r, c);
    a.update(syntheticPose("crossReach", "left", 0), 0, 1);
    const l = syntheticPose("crossReach", "left", 1);
    l[15] = { ...l[15], y };
    for (let t = 33; t <= 200; t += 33) a.update(l, t, 1);
    return a.reps;
  };
  assert.equal(swipe(0.44), 1, "у плеча — смахнули");
  assert.equal(swipe(0.72), 0, "у живота — мимо листка");
}

// 15. Управление рукой: опущенные руки — кружка нет; поднятая правая рука вправо — кружок справа (зеркально).
{
  const body = (rw: { x: number; y: number }) => {
    const l: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.9, visibility: 0 }));
    l[11] = { x: 0.6, y: 0.4, visibility: 1 };
    l[12] = { x: 0.4, y: 0.4, visibility: 1 };
    l[15] = { x: 0.62, y: 0.75, visibility: 1 }; // левая опущена
    l[16] = { ...rw, visibility: 1 };
    l[17] = { ...l[15] }; // у каждой видимой кисти хотя бы две точки
    l[18] = { ...l[16] };
    return l;
  };
  assert.equal(pointer(body({ x: 0.38, y: 0.76 }), 1, -1), null, "руки опущены");
  const right = pointer(body({ x: 0.25, y: 0.35 }), 1, -1);
  const mid = pointer(body({ x: 0.45, y: 0.35 }), 1, -1);
  assert.ok(right && mid && right !== "away" && mid !== "away");
  assert.ok(right.x > mid.x && right.x > 0.5, "правая рука правее — кружок правее");
  assert.ok(Math.abs(mid.x - 0.5) < 0.05, "перед плечом, ближе к груди — середина экрана");
  const high = pointer(body({ x: 0.45, y: 0.2 }), 1, -1);
  assert.ok(high && high !== "away" && high.y < mid.y, "выше рука — выше кружок");
  const away = body({ x: 0.4, y: 0.3 });
  away[11] = { ...away[11], visibility: 0.1 };
  assert.equal(pointer(away, 1, -1), "away");
  const missing = body({ x: 0.38, y: 0.76 });
  for (const i of [15, 16, 17, 18]) missing[i].visibility = 0;
  assert.equal(pointer(missing, 1, -1), "away", "исчезновение обеих кистей не взводит курсор");
}

// 16. Фоновые вкладки, пропуски и немонотонные метки не продлевают удержание.
// После паузы или потери кадра ждём новый покой, ранее набранные повторы остаются.
for (const t of [300, 200, 1500, NaN]) {
  const a = new MovementAnalyzer(cfg, rule, cal);
  run(a, [pose(10), pose(30), pose(60), pose(60)]);
  assert.equal(a.update(pose(60), t, 1).quality, "interrupted");
  run(a, Array(10).fill(pose(60)), 2000);
  assert.equal(a.reps, 0);
  run(a, [pose(35), pose(10), pose(35), ...Array(8).fill(pose(60))], 3000);
  assert.equal(a.reps, 1);
  a.pause();
  a.resume();
  run(a, Array(10).fill(pose(60)), 5000);
  assert.equal(a.reps, 1);
  assert.equal(a.streak, 1);
  assert.equal(a.clean, true);
}

// 17. Поза покоя уменьшает шум, но не подменяет текущую проверку видимости и сторон.
for (const arm of ["left", "right"] as const) {
  const ref = syntheticPose("flexion", arm, 0);
  const check = (l: Landmark[]) => measure("flexion", l, arm, 1, 0.6, ref);
  for (const index of [11, 12, arm === "left" ? 13 : 14, arm === "left" ? 15 : 16]) {
    for (const visibility of [0.2, undefined, NaN]) {
      const up = syntheticPose("flexion", arm, 1);
      up[index].visibility = visibility;
      assert.equal(check(up).value, null);
    }
  }
  const up = syntheticPose("flexion", arm, 1);
  [up[11], up[12]] = [up[12], up[11]];
  assert.equal(check(up).quality, "swapped");
  up[11].x = 0.55; up[12].x = 0.45;
  assert.equal(check(up).quality, "position-changed");
  assert.equal(measure("flexion", null, arm, 1, 0.6, ref).quality, "no-person");
  assert.equal(measure("flexion", ref, arm, NaN, 0.6).value, null);
}

// 18. Небольшой сдвиг всего корпуса с неподвижной рукой не имитирует личную цель.
{
  const a = new MovementAnalyzer(cfg, rule, { ...cal, max: 22 });
  const shift = pose(10).map((p) => ({ ...p, x: p.x + 0.03 }));
  const result = run(a, [pose(10), ...Array(16).fill(shift)]);
  assert.ok(result.some((f) => f.quality === "position-changed"));
  assert.equal(a.reps, 0);
}

// 19. Калибровка отбрасывает неустойчивую серию и не поднимает цель из-за пиков.
{
  const rest = Array(20).fill(10);
  const peaks = [...Array(18).fill(40), 100, 95];
  assert.equal(calibrationFromSamples("left", rest, peaks, cfg)?.max, 40);
  assert.equal(calibrationFromSamples("left", rest, peaks.map((v, i) => i % 2 ? v : 10), cfg), null);
  assert.equal(calibrationFromSamples("left", rest, [...peaks, NaN], cfg), null);
  assert.equal(calibrationOk({ ...cal, max: Infinity }, cfg), false);
  assert.equal(calibrationOk({ ...cal, movement: "crossReach" }, cfg), false);
}

// 20. Каждое действие, обе руки. Независимо от частоты входа долгое удержание даёт один повтор.
// Подмена плеч, потеря уверенности или секундный перерыв до цели требуют нового покоя.
for (const kind of runs) {
  const expected = ["clean", "jitter", "scale", "slow"].includes(kind) ? 1 : 0;
  for (const [label, reps] of simulate(kind).trials) assert.equal(reps, expected, `${label} ${kind}`);
}

console.log("movementAnalyzer: all checks passed");
