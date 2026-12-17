import assert from "node:assert/strict";
import {DWELL, DwellClock, PointerFilter} from "../src/lib/dwell.ts";

for(const fps of [8,10,15,20,30]) {
  const dt=1000/fps, adapt=new PointerFilter(), trail:number[]=[], baseline:number[]=[];
  let old=400;
  for(let i=0;i<fps*5;i++) {
    const x=400+(i%2 ? 6 : -6)+1.6*Math.sin(i*1.13), t=i*dt;
    trail.push(adapt.update({x,y:300},t).x);
    for(let raf=0;raf<Math.round(dt/(1000/60));raf++) old+=(x-old)*.3;
    baseline.push(old);
  }
  const rms=(a:number[])=>Math.sqrt(a.slice(fps).reduce((sum,v)=>sum+(v-400)**2,0)/(a.length-fps));
  const result=rms(trail), before=rms(baseline);
  assert.ok(result<before*.85,JSON.stringify({fps,before,result}));
  const t=fps*5*dt;
  const step=adapt.update({x:600,y:300},t);
  assert.ok(step.x>=570,JSON.stringify({fps,step}));
  console.log("dwell",fps+"Hz","jitter RMS",before.toFixed(2)+"px → "+result.toFixed(2)+"px","step travelled",Math.round((step.x-400)/2)+"%");
}
const c=new DwellClock<string>(); let t=0;
const drive=(kind:"away"|"down"|"up",n:number, hand=0,target:string|null="seed")=>{
  const events:string[]=[];
  for(let i=0;i<n;i++){
    const s=c.update({kind,t:t+=50,hand,target});
    if(s.fired)events.push(s.fired);
  }
  return events;
};
drive("down",9);assert.equal(c.armed,true);
drive("up",30);
const frozenAt=t;
for(let i=0;i<70;i++)assert.equal(c.update({kind:"up",t:frozenAt,hand:0,target:"seed"}).fired,null);
assert.equal(c.update({kind:"up",t:(t+=DWELL.gap+40),hand:0,target:"seed"}).fired,null);
assert.equal(c.armed,false);
drive("up",40); assert.equal(c.armed,false);
drive("down",9); drive("up",28);assert.deepEqual(drive("up",36,1),[]);
drive("away",10);assert.equal(c.armed,false);
drive("down",9);drive("up",27);assert.deepEqual(drive("up",4,0,"market"),[]);
assert.deepEqual(drive("up",34,0,"market"),["market"]);
assert.deepEqual(drive("up",50,0,"seed"),[]);
drive("down",9);assert.deepEqual(drive("up",37),["seed"]);
console.log("fresh-only, loss, hand switch, new target and one activation until rearmed");
