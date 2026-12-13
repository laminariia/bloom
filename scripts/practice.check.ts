import assert from "node:assert/strict";
import { dailyMeasurements, dateKey, practiceDays, withinPeriod } from "../src/services/practice.ts";
import type { JournalEntry } from "../src/types.ts";

const today = new Date(2026, 0, 3, 1);
assert.equal(dateKey(today, -6), "2025-12-28");
const template: JournalEntry = {
  date: "2025-12-28", action: "water", movement: "abduction", arm: "right", unit: "degrees",
  measurementVersion: 1, rest: 10, max: 30, targetLow: 20, targetHigh: 30,
  reps: 2, planned: 3, activeMs: 1000, trackedMs: 500, outcome: "stopped",
};
const noMovement = { ...template, date: "2026-01-01", reps: 0, outcome: "skipped" } as const;
const completed = { ...template, date: "2026-01-02", reps: 3, outcome: "completed" } as const;
const entries = [
  template, { ...template, date: "2025-12-27" }, completed, noMovement,
  { ...template, date: "2026-01-04" }, { ...completed, action: "drink", movement: "handToMouth" } as const,
];
assert.equal(withinPeriod(entries, 7, today).length, 4);
assert.deepEqual(withinPeriod(entries, "all", today), entries);
assert.deepEqual(practiceDays(entries, today).filter(d => d.practiced).map(d => d.date), ["2025-12-28", "2026-01-02"]);

const measurements = dailyMeasurements([
  template,
  { ...template, max: 50, targetHigh: 50, activeMs: 3000, trackedMs: 1500 },
  completed,
  { ...completed, arm: "left", max: 100 },
  { ...completed, action: "drink", movement: "handToMouth", unit: "shoulderWidths" },
  { ...completed, date: "2026-01-03", activeMs: null, trackedMs: null },
  { ...completed, date: "2026-01-03", rest: null, max: null },
]);
assert.deepEqual(measurements, [
  { date: "2025-12-28", range: 30, attempts: 2, reps: 4, planned: 6, coverage: 0.5 },
  { date: "2026-01-02", range: 20, attempts: 1, reps: 3, planned: 3, coverage: 0.5 },
  { date: "2026-01-03", range: 20, attempts: 1, reps: 3, planned: 3, coverage: null },
]);
console.log("practice: calendar boundaries, compassionate daily marks, comparable measures and signal passed");
