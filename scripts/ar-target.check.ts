import assert from "node:assert/strict";
import { advanceARTarget, paintTargetRing, type ARTarget } from "../src/lib/arTarget.ts";

const steps = (hz: number) => {
  let state: ARTarget | undefined;
  const geom = { w:640, h:480, aspect:4/3, arm:"left", action:"water" };
  state = advanceARTarget(state, {x:0,y:0}, geom, 100, 0);
  for (let i=1;i<=hz;i++) state=advanceARTarget(state,{x:100,y:0},geom,100,1000*i/hz);
  assert.ok(state.x>90 && state.x<100);
  return state.x;
};
const tail = [30,60,144].map(steps);
assert.ok(Math.max(...tail)-Math.min(...tail)<1e-8,"paint rate changed position");
const g={w:500,h:500,aspect:1,arm:"left",action:"water"};
const start=advanceARTarget(undefined,{x:50,y:50},g,100,10);
assert.equal(advanceARTarget(start,{x:51,y:53},g,100,20).x,50,"noise should not drift");
for(const changed of [{...g,w:300},{...g,h:280},{...g,aspect:1.3},{...g,arm:"right"},{...g,action:"leaf"}])
  assert.equal(advanceARTarget(start,{x:130,y:227},changed,100,23).y,227,"geometry reset");
assert.equal(advanceARTarget(start,{x:130,y:227},g,100,500).y,227,"stale anchor");
assert.equal(advanceARTarget(start,{x:130,y:227},g,100,1).y,227,"clock reset");

function strokes(holding:boolean,done:boolean){
  const seq:{ color: string; width: number; dash:number[] }[]=[];
  const c={strokeStyle:"",lineWidth:0,dash:[] as number[],save(){},restore(){},beginPath(){},arc(){},setLineDash(v:number[]){this.dash=v},stroke(){seq.push({color:this.strokeStyle,width:this.lineWidth,dash:this.dash})}};
  paintTargetRing(c as unknown as CanvasRenderingContext2D,{x:20,y:20},16,holding,.4,done);
  return seq;
}
for(const pair of [[false,false],[true,false],[false,true]]){
  const seq=strokes(...(pair as [boolean,boolean]));
  assert.match(seq[0].color,/^#1b2924$/i);
  assert.ok(seq[0].width>seq[1].width,"visible dark rim on white backgrounds");
  assert.deepEqual(seq[0].dash,seq[1].dash);
}
console.log("AR target: 30/60/144 Hz agree; jitter, resize, re-entry, both arms and two-tone ring states OK");