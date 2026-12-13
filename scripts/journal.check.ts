// node --no-warnings scripts/journal.check.ts (Node 22.15+). Только фикстуры в памяти.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import type { ExerciseResult } from "../src/services/journal.ts";
import type { JournalEntry } from "../src/types.ts";

// В браузерной сборке Next разрешает относительные импорты без расширения.
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier.startsWith(".") && !specifier.endsWith(".ts") ? specifier + ".ts" : specifier, context);
  },
});
const { exerciseEntry, journalReport, measurementGroups, readJournal } = await import("../src/services/journal.ts");
const { clearJournal, getState, getStorageError, recordExercise, setState } = await import("../src/services/storage.ts");

const stamp = "2026-06-10T07:00:00.000Z";
const exercise: ExerciseResult = {
  test: false, arm: "left", action: "water",
  calibration: { arm: "left", movement: "abduction", rest: 10, max: 60, date: stamp },
  rule: { lo: 0.7, hi: 1, holdMs: 1500, reps: 3, returnFraction: 0.3 },
  reps: 3, outcome: "completed", activeMs: 15234.6, trackedMs: 10732.8,
};
const row = exerciseEntry(exercise, new Date(2026, 5, 10, 0, 1));
assert.deepEqual(row, {
  date: "2026-06-10", source: "camera", arm: "left", action: "water",
  movement: "abduction", unit: "degrees", measurementVersion: 1,
  rest: 10, max: 60, targetLow: 45, targetHigh: 60,
  planned: 3, reps: 3, outcome: "completed", activeMs: 15235, trackedMs: 10733,
});
assert.equal(exerciseEntry({ ...exercise, test: true }), null);
assert.equal(exerciseEntry({ ...exercise, calibration: { ...exercise.calibration!, date: "" } }), null);
assert.equal(exerciseEntry({ ...exercise, arm: "right" }), null);
assert.equal(exerciseEntry({ ...exercise, rule: { ...exercise.rule, hi: 1.01 } }), null);
assert.equal(exerciseEntry({ ...exercise, calibration: { ...exercise.calibration!, max: 10.01 } }), null);
const skip = exerciseEntry({
  ...exercise, calibration: null, outcome: "skipped", reps: 0, activeMs: null, trackedMs: null,
}, new Date(2026, 5, 11));
assert.ok(skip && skip.rest === null && skip.targetLow === null && skip.planned === 3);
const stopped = exerciseEntry({
  ...exercise, action: "apple", outcome: "stopped", reps: 1,
  calibration: { arm: "left", movement: "flexion", rest: -1.5, max: -0.5, date: stamp },
  rule: { ...exercise.rule, lo: 0.5, hi: 0.75 },
}, new Date(2026, 5, 12));
assert.ok(stopped && stopped.unit === "shoulderWidths" && stopped.targetLow === -1 && stopped.targetHigh === -0.75);

// Невалидные строки не могут ни сломать чтение остальных, ни попасть в файл.
const bad = [
  { source: "demo" }, { source: undefined }, { test: true }, { name: "extra" }, { landmarks: [] }, { video: true },
  { date: "2026-02-30" }, { date: stamp }, { arm: "both" }, { action: "=1+1" }, { movement: "crossReach" },
  { unit: "shoulderWidths" }, { measurementVersion: 2 }, { rest: null }, { max: 181 }, { targetHigh: Infinity },
  { targetLow: NaN }, { targetLow: 9 }, { targetHigh: 70 }, { targetLow: 55, targetHigh: 50 },
  { planned: -1 }, { reps: 1.5 }, { outcome: "skipped" }, { reps: 4 }, { trackedMs: -1 }, { trackedMs: null },
  { activeMs: 10 }, { activeMs: "20000" },
].map((change) => ({ ...row, ...change }));
const journal = { version: 1, entries: [null, ...bad, row, { ...row, date: "2026-06-09" }, skip, stopped] };
assert.equal(readJournal({ ...journal, version: 2 }).entries.length, 0);
assert.equal(readJournal({ version: 1, entries: "invalid" }).entries.length, 0);
const report = journalReport(journal);
assert.equal(report.entries.length, 4);
assert.equal(report.entries[0].date, "2026-06-09");
assert.ok(!JSON.stringify(report).includes("source"));
assert.deepEqual(measurementGroups(report.entries).map((g) => g.length), [2, 1]); // пропуск без замера исключён
const a = report.entries[0];
const different = [a, { ...a, arm: "right" }, { ...a, unit: "shoulderWidths" }, { ...a, measurementVersion: 2 }];
assert.equal(measurementGroups(different as JournalEntry[]).length, 4);

// Старый формат сада не добавляет измерений. Проверяем обновление и удаление без реального браузера.
const legacy = { id: stamp, startedAt: stamp, endedAt: stamp, arm: "left", tasks: ["plant"], reps: 1 };
let saved = JSON.stringify({
  version: 1, drops: 17, arm: "left", calibration: { arm: "left", restAngle: 10, maxAngle: 60, date: stamp },
  sessions: [legacy, { ...legacy, test: true }, { ...legacy, startedAt: "invalid" }],
});
let blocked = false;
Object.defineProperty(globalThis, "window", { value: { localStorage: {
  getItem: () => saved,
  setItem(key: string, value: string) {
    assert.equal(key, "bloom.garden.v1");
    if (blocked) throw new Error("QuotaExceededError");
    saved = value;
  },
} } });
assert.equal(getState().sessions.length, 2);
assert.equal(getState().calibrations.abduction?.max, 60);
recordExercise({ ...exercise, test: true });
assert.equal(getState().journal.entries.length, 0);
setState((s) => ({ ...s, journal: { version: 1, entries: [{ ...row!, landmarks: [], test: true }] }, calibrations: { crossReach: {
  movement: "crossReach", arm: "left", rest: 0, max: 1, date: stamp, depth: { rest: 1, max: 0.4 },
} } }));
recordExercise(exercise);
assert.ok(!saved.includes("depth") && !saved.includes("landmarks"));
assert.equal(journalReport(JSON.parse(saved).journal).entries.length, 1);
blocked = true;
assert.equal(clearJournal(), false);
assert.equal(getState().journal.entries.length, 1);
assert.equal(JSON.parse(saved).journal.entries.length, 1);
blocked = false;
assert.equal(clearJournal(), true);
assert.equal(getStorageError(), null);
const after = JSON.parse(saved);
assert.equal(after.drops, 17);
assert.equal(after.arm, null);
assert.deepEqual(after.sessions, []);
assert.deepEqual(after.calibrations, {});
assert.deepEqual(after.journal, { version: 1, entries: [] });
console.log("journal: validation, comparison, legacy storage, demo exclusion and deletion passed");
