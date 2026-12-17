import assert from "node:assert/strict";
import {SqueezeSeries, handSignal, type GestureMode, type Signal} from "../src/lib/gestures.ts";

function hand(pose: Signal, aspect:number, time:number) {
  if (pose==="lost") return undefined;
  const point=(x:number,y:number)=>({x:.5+x/aspect+.001*Math.sin(time),y:.70+y+.001*Math.cos(time)});
  const points=Array.from({length:21},()=>point(0,0));
  for(const finger of [5,9,13,17]) {
    points[finger]=point((finger-11)*.010,-.14);
    points[finger+3]=point((finger-11)*.012,pose==="closed"?-.095:pose==="between"?-.19:-.28);
  }
  points[4]=pose==="closed"?points[8]:pose==="between"?point(-.14,-.23):point(-.17,-.14);
  return points;
}

type Span=[Signal,number];
function replay(mode: GestureMode, fps: number, spans: Span[], {aspect=16/9,jitter=0,phase=0}={}) {
  const seq=new SqueezeSeries();
  const result:{command:string,time:number}[]=[];
  let t=phase,i=0,end=spans[0][1];
  while(i<spans.length) {
    while(t>=end && ++i<spans.length)end+=spans[i][1];
    if(i>=spans.length)break;
    const signal=spans[i][0], points=hand(signal,aspect,t);
    const detected=handSignal(points,aspect,mode);
    assert.equal(detected,signal);
    const command=seq.update(detected,t);
    if(command)result.push({command,time:t});
    t+=1000/fps+(jitter ? Math.sin(t*.021)*jitter:0);
  }
  return result;
}
const names=(r:{command:string}[])=>r.map(x=>x.command);
const release=400+270+270+270;
const samples:string[]=[];
for(const mode of ["pinch","palm"] as const)for(const fps of [8,10,15,20,30]){
  const span:Span[]=[["open",400],["closed",270],["open",270],["closed",270],["open",1300]];
  const dbl=replay(mode,fps,span);
  assert.deepEqual(names(dbl),["activate"],mode+" @"+fps);
  assert.ok(dbl[0].time-release<=650,"Second release must not wait full single window: "+JSON.stringify({mode,fps,lag:dbl[0].time-release}));
  const solo=replay(mode,fps,[["open",400],["closed",270],["open",1400]]);
  assert.deepEqual(names(solo),["next"]);
  const triple=replay(mode,fps,[...span.slice(0,-1),["open",270],["closed",270],["open",1200]]);
  assert.deepEqual(names(triple),["cancel"]);
  const gone=replay(mode,fps,[...span.slice(0,-1),["open",240],["lost",220],["open",1300]]);
  assert.deepEqual(names(gone),[]);
  const jump=replay(mode,fps,[["open",420],["closed",30],["open",1300]]);
  assert.deepEqual(names(jump),[]);
  samples.push(mode+" "+fps+"Hz single "+Math.round(solo[0].time-670)+"ms, double "+Math.round(dbl[0].time-release)+"ms");
}
for (const mode of ["pinch","palm"] as const) {
  // Vary camera orientation, start phase and dropped/late cadence around nominal 11 Hz.
  for (const aspect of [.75, 1.33, 16/9]) for (const phase of [0, 35, 63]){
    const options={aspect,phase,jitter:20};
    const open:Span=["open",320], closed:Span=["closed",320], settle:Span=["open",1400];
    assert.deepEqual(names(replay(mode,11,[open,closed,open,closed,settle],options)),["activate"]);
    assert.deepEqual(names(replay(mode,11,[open,closed,open,closed,open,closed,settle],options)),["cancel"]);
  }
}
const fresh=new SqueezeSeries();
for(let t=0;t<1000;t+=50)fresh.update(t<300||t>=600?"open":"closed",t);
assert.equal(fresh.pending,1);
for(let i=0;i<50;i++)assert.equal(fresh.update("open",950),null,"repeated stale input must not advance");
assert.equal(fresh.update("open",1300),null,"gap must cancel without waiting for watchdog");
assert.equal(fresh.pending,0);

console.log(samples.join("\n"));
