/* Exercise the actual drawing path with synthetic 2D landmarks. No webcam or clinical scoring.
   Optional --ref=02ea7ca reads an older render function for regression reproduction. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import cp from "node:child_process";
import ts from "typescript";
const ref=process.argv.find(v=>v.startsWith("--ref="))?.slice(6);
const read=file=>ref ? cp.execFileSync("git",["show",ref+":"+file],{encoding:"utf8"}) : fs.readFileSync(file,"utf8");
const LM={leftShoulder:11,rightShoulder:12,leftWrist:15,rightWrist:16};
let target;
function load(name){
  const src=read("src/lib/"+name+".ts");
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const e={};
  new Function("exports","require",js)(e,id=>{
    if(id.includes("movementAnalyzer"))return {LM,targetPoint:()=>target};
    if(id==="./patterns")return {CAN:["D"],FLOSS:{D:"#000",w:"#19e"}};
    if (id.startsWith("./")) return load(path.basename(id));
    throw Error("Unexpected import: "+id);
  });
  return e;
}
const {drawOverlay}=load("arOverlay");
let checked=0,miss=0;
for(const [w,h] of [[1366,840],[375,812]])for(const arm of ["left","right"])for(const tx of [.015,.985]){
  const span=Math.min(w,h)*.29,cell=span*.075;
  const lms=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));
  lms[11].x=.5+.5*span/w;lms[12].x=.5-.5*span/w;
  target={x:tx,y:.53};
  // The hand need not coincide with the target: registration must still point to visible soil.
  lms[arm==="left"?15:16]={x:tx<.5?.28:.72,y:.45,visibility:1};
  const points=[],origins=[];
  const noop=()=>{};
  const ctx={save:noop,restore:noop,setLineDash:noop,beginPath:noop,stroke:noop,fill:noop,rotate:noop,scale:noop,
    moveTo:noop,lineTo:noop,arc:(x,y,r)=>points.push({x,y,r}),translate:(x,y)=>origins.push({x,y})};
  const ov={action:"water",kind:"zone",arm,cal:{rest:0,max:1},rule:{lo:.6,hi:.9,reps:2},frame:{reps:0,phase:"holding",hold:.5,progress:.8}};
  drawOverlay(ctx,lms,p=>({x:p.x*w,y:p.y*h}),w/h,{w,h},ov,{reps:0,at:0},649.999);
  const soil=origins[0],water=points.filter(p=>Math.abs(p.r-cell*.45)<1e-4);
  assert.ok(soil&&water.length===7);
  // At this clock the first of the seven droplets is just at the end of its flight.
  const p=water[0],left=Math.max(0,soil.x-6*cell),right=Math.min(w,soil.x+6*cell);
  checked++;if(p.x<left||p.x>right||p.y<soil.y-cell||p.y>soil.y+cell)miss++;
}
console.log("water landing outside visible soil: "+miss+"/"+checked);
assert.equal(miss,0,"water must land on the soil at either edge for either arm");