import assert from "node:assert/strict";
import { SqueezeSeries, handSignal, type Signal } from "../src/lib/gestures.ts";
const series = new SqueezeSeries();
let t = 0;
const commands: string[] = [];
function frames(s: Signal, n: number) {
  for (let i = 0; i < n; i++) {
    const result = series.update(s, t += 50);
    if (result) commands.push(result);
  }
}
function cycle() { frames("closed", 4); frames("open", 4); }
frames("closed", 18); frames("open", 20); // входит в кадр со сжатой кистью
cycle(); frames("open", 12);
assert.deepEqual(commands, []);
frames("open", 5);
assert.deepEqual(commands, ["next"]);
frames("open", 15); cycle(); cycle(); frames("open", 22);
assert.deepEqual(commands.splice(0), ["next", "activate"]);
frames("open", 20); cycle(); cycle(); cycle(); frames("open", 30);
assert.deepEqual(commands.splice(0), ["cancel"]);
frames("closed", 120);
assert.deepEqual(commands, []);
frames("open", 40);
assert.deepEqual(commands.splice(0), ["next"]);
for (let i=0;i<40;i++) { frames("closed", 1); frames("between", 1); frames("open", 2); }
frames("open", 30); cycle(); frames("lost", 1); frames("open", 30);
cycle(); t += 600; frames("open", 30);
cycle(); frames("between", 9); frames("open", 30);
assert.deepEqual(commands, []);
for (const aspect of [0.75, 1, 16/9]) for (const scale of [0.8, 1, 1.3]) {
  const p = (x: number, y: number) => ({x: .5 + x * scale / aspect, y: .7 + y * scale});
  const hand = Array.from({length:21}, () => p(0, 0));
  for (const i of [5,9,13,17]) {
    hand[i] = p((i-11)*.01,-.14);
    hand[i+3] = p((i-11)*.012,-.29);
  }
  hand[4] = p(-.13,-.13);
  assert.equal(handSignal(hand,aspect,"palm"),"open");
  assert.equal(handSignal(hand,aspect,"pinch"),"open");
  hand[4] = hand[8];
  assert.equal(handSignal(hand,aspect,"pinch"),"closed");
  for (const i of [8,12,16]) hand[i] = p(0,-.09);
  assert.equal(handSignal(hand,aspect,"palm"),"closed");
  hand[17] = hand[5];
  assert.equal(handSignal(hand,aspect,"pinch"),"lost");
}
assert.equal(handSignal(undefined,1,"palm"),"lost");
// Боковой ракурс. При узкой проекции ширины кисти щипок виден по длине ладони.
const side = Array.from({length:21}, () => ({x:.5,y:.75}));
side[9] = {x:.5,y:.5};
side[5] = {x:.5,y:.51};
side[17] = {x:.5,y:.555};
side[4] = {x:.64,y:.6};
side[8] = {x:.65,y:.57};
assert.equal(handSignal(side,4/3,"pinch"),"closed");
assert.equal(handSignal(side,4/3,"palm"),"lost");
side[8].y = .54;
assert.equal(handSignal(side,4/3,"pinch"),"between");
side[8].y = .38;
assert.equal(handSignal(side,4/3,"pinch"),"open");
side[17] = side[5];
assert.equal(handSignal(side,4/3,"pinch"),"lost");
// Реальный ритм 10 Гц. После завершения одиночного жеста через 300 мс начинается двойной.
const rapid = new SqueezeSeries();
const rapidCommands: string[] = [];
let time = 0;
function feed(signal: Signal, count: number) {
  for (let i = 0; i < count; i++) {
    const result = rapid.update(signal, time += 100);
    if (result) rapidCommands.push(result);
  }
}
feed("open", 5); feed("closed", 3); feed("open", 12);
feed("closed", 3); feed("open", 3); feed("closed", 3); feed("open", 14);
assert.deepEqual(rapidCommands, ["next", "activate"]);
console.log("Gesture sequences, timing, noise, loss, scale & aspect OK");
