import assert from "node:assert/strict";
import { localDayKey, readHomeActivity } from "../src/components/home-variants/home-model.ts";
import type { SessionRecord } from "../src/types.ts";

const now = new Date(2027, 0, 1, 10);
const day = (offset: number, hours = 12) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hours);
function lesson(id: string, at: Date, patch: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id, startedAt: at.toISOString(), endedAt: new Date(+at + 60_000).toISOString(),
    arm: "right", reps: 2, tasks: [], ...patch,
  };
}

const empty = readHomeActivity([], now);
assert.deepEqual([empty.hasHistory, empty.practicedToday, empty.totalSessions], [false, false, 0]);
assert.deepEqual(empty.days.map(d => d.date), [
  "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
]);
assert.deepEqual(empty.days.filter(d => d.today).map(d => d.date), [localDayKey(now)]);

const history = [
  lesson("camera-demo", day(0, 8), { test: true }),
  lesson("no-practice", day(0, 9), { reps: 0 }),
  lesson("future-day", day(1)),
  lesson("bad-record", day(0), { startedAt: "not a date" }),
  lesson("older-than-week", day(-10)),
  lesson("started-late", day(-1, 23)),
  lesson("same-day", day(-1)),
];
const beforePractice = readHomeActivity(history, now);
assert.equal(beforePractice.todaySessions, 0);
assert.equal(beforePractice.totalSessions, 3);
assert.deepEqual(beforePractice.days.filter(d => d.practiced).map(d => d.date), [localDayKey(day(-1))]);
const today = lesson("task", day(0, 9), { reps: 0, tasks: ["water"] });
const withPractice = readHomeActivity([...history, today], now);
assert.equal(withPractice.practicedToday, true);
assert.equal(withPractice.todaySessions, 1);
assert.deepEqual(withPractice.days.filter(d => d.practiced).map(d => d.date),
  [localDayKey(day(-1)), localDayKey(now)]);

const tomorrow = readHomeActivity([...history, today], day(1, 0));
assert.equal(tomorrow.todaySessions, 1);
assert.equal(tomorrow.days.at(-1)?.date, "2027-01-02");
assert.equal(tomorrow.days.at(-2)?.practiced, true);
console.log("home: empty, test/empty/future exclusion, day count, civil midnight and year rollover");
