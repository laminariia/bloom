// node scripts/farm-models.mjs [directory-for-glb]  (Sculta 0.4.7)
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { makeLandscape } from "./farm-land.mjs";
import assert from "node:assert/strict";

const work = mkdtempSync(join(tmpdir(), "bloom-"));
const output = process.argv[2];
if (output) mkdirSync(output, { recursive: true });
const models = {};
const petals = [];
let lines = [];
// Local coordinates are right, up, towards viewer. Sculta uses Z up.
function block(color, x, y, z, w, h, d, group = "root") {
  assert(/^[0-9a-f]{6}$/i.test(color) && Math.min(w,h,d)>0 && !group.includes("_"));
  const rgb = color.match(/../g).map(v => (parseInt(v, 16) / 255).toFixed(4));
  lines.push(`${group}_${color}_${lines.length} = box(${w},${d},${h}) | move(${x},${-z},${y}) | color(${rgb}) | group("${group}")`);
}
function exportModel(id) {
  const obj = join(work, id + ".obj");
  function build(path) {
    execFileSync("sculta", ["eval", "--scene", "-o", path, "-"], { input: lines.join("\n") + "\n", stdio: ["pipe", "ignore", "pipe"] });
  }
  build(obj);
  if (output) build(join(output, id + ".glb"));
  // Half-extents and centres suffice for axis-aligned Sculta meshes.
  const parts = readFileSync(obj, "utf8").split(/^o /m).slice(1).map(part => {
    const [group, color] = part.split("_");
    const vertices = [...part.matchAll(/^v (.+)$/gm)].map(m => m[1].split(" ").map(Number));
    if (group === "petal") {
      // Sculta alternates the two sides of each sheet. The browser only
      // needs the outer surface because it draws both sides of each face.
      assert.equal(vertices.length, 5*9*2);
      const outer = vertices.filter((_,i) => i%2 === 0).map(([x,z,y]) => [x,y,-z]);
      petals.push({ color: "#" + color, vertices: outer });
      return null;
    }
    assert.equal(vertices.length, 8);
    const axes = [0, 2, 1].map(i => [...new Set(vertices.map(v => i === 1 ? -v[i] : v[i]))].sort((a,b) => a-b));
    assert(axes.every(a => a.length === 2));
    return [group, "#" + color, ...axes.map(([a,b]) => (a+b)/2), ...axes.map(([a,b]) => b-a)];
  });
  assert.equal(parts.length, lines.length);
  assert(!models[id]);
  models[id] = parts.filter(Boolean);
  console.log(id, parts.length, "meshes");
  lines = [];
}

function leaves(y, side, scale = 1, hue = ["19754b", "35aa57", "9ad941"]) {
  const leaf = (i,x,v,z,w,h,d) => block(hue[i], side*x*scale, y+v*scale, z*scale, w*scale,h*scale,d*scale, "leaf");
  leaf(0, 2, 0, 0, 4, 1.5, 2);
  leaf(0, 4, 1, 0, 4, 2, 4);
  leaf(1, 5, 2.3, 0, 5, 1.5, 4);
  leaf(1, 7, 3, 0, 3, 2, 2.6);
  leaf(2, 6, 3.3, 1.1, 4, .6, 1);
  leaf(2, 8.5, 4, 0, 2, 1, 2);
}
function stalk(height, size = 1) {
  block("277447", 0, height/2, 0, 1.7, height, 1.7);
  block("77bd3e", -.45, height/2, .87, .8, height, .22);
  leaves(2, -1, size);
  leaves(4, 1, size * .84);
}
function disk(color, y, z, r, depth, group = "head") {
  block(color, 0, y, z, r*2, r*1.2, depth, group);
  for (const side of [-1,1]) block(color, 0, y + side*r*.8, z, r*1.2, r*.4, depth, group);
}
stalk(3,.55);
exportModel("sprout");

stalk(14,1);
function berry(x,y,z,k) {
  const cube = (c,u,v,t,w,h,d) => block(c,x+u*k,y+v*k,z+t*k,w*k,h*k,d*k,"head");
  for (let i=0;i<5;i++) {
    const w = [3.5,6.3,9,10,8][i], front = w*.39;
    cube(["af1932","d21d34","ed2734","fa3b38","ff5445"][i],0,i*2,0,w,2,front*2);
    for(let j=-i%2; j<=1; j++) {
      const u = j*3-(i%2 ? 0 : 1.5);
      if (Math.abs(u) < w*.46) cube("ffda78",u,i*2,front,.72,1,.55);
    }
  }
  for (const side of [-1,1]) {
    cube("26843e",side*2,9,.5,5,1.3,5);
    cube("65bf37",side*2.6,8.75,2.7,2.3,1.2,3.1);
  }
  cube("a8d344",-.7,10,0,2.2,2,2);
  cube("ffb4a4",-2.6,6.5,3.95,1.6,1.2,.5);
}
berry(-4,4,1,1.1);
berry(4,3,2,.73);
leaves(11,1,.83);
exportModel("strawberry");
// Amber star fruit carried by two branches of a jade-leaved shrub.
block("715331",0,6,0,2,12,2);
for (const side of [-1,1]) {
  const foliage = ["186146","269461","8fcd47"];
  leaves(side===1 ? 2 : 4,side,1.1,foliage);
  block("498043",side*2,10,0,5,1.6,1.6);
  block("327b41",side*4,12,0,1.5,5,1.5);
  leaves(15,side,1,foliage);
}
block("53963e",0,17,-1,2,11,2);
leaves(19,-1,.81);
leaves(20,1,.64);
function star(x,y,z,k) {
  const rows = [
    "......#......",
    "......#......",
    ".....###.....",
    ".....###.....",
    "....#####....",
    "#############",
    ".###########.",
    "..#########..",
    "...#######...",
    "...#######...",
    "..###...###..",
    "..##.....##..",
    ".#.........#.",
  ];
  for (const [i,row] of rows.entries()) {
    for (const match of row.matchAll(/#+/g)) {
      const w = match[0].length;
      const px = x + (match.index+w/2-6.5)*k;
      const depth = 2 + Math.max(0,4-Math.abs(6-i))*.47;
      block(i<4?"ffdb42":i<8?"ffab17":"f28319",px,y+(5.5-i)*k,z,w*k,k,depth*k,"head");
      if (w>2) block(i<6?"fff293":"ffdc34",px,y+(5.5-i)*k,z+depth*k/2,(w-2)*k,k,k*.75,"head");
    }
  }
  block("fffbd2",x-k,y+k,z+2.55*k,2*k,k,k*.45,"head");
}
star(-5.2,13.5,3,1.14);
star(6.5,10.2,3,.74);
exportModel("starfruit");

// A high, cupped rose with a furled centre. Each petal is one curved
// Sculta sheet, tilted towards the viewer together with the calyx.
block("136680",0,6,0,1.35,12,1.6);
block("50ccca",-.36,6,.81,.48,12,.21);
leaves(2,-1,.91,["10586d","149eaa","6ce9e4"]);
leaves(5,1,.79,["10586d","149eaa","6ce9e4"]);
for(const side of [-1,1]) {
  block("16687a",1.25*side,11.6,0,3,2.2,3);
  block("39bab5",2.75*side,12.8,0,2.1,1.5,2.3);
}
// A second, offset shoot and two hanging faceted dew buds make the silhouette
// read as a rose even when the bloom is not directly facing the camera.
for(const [side,length] of [[-1,7],[1,5]]){
  for(let j=0;j<length;j++){
    const x=side*(1+j*.98), y=6+j*.86;
    block("126d8a",x,y,.6,1.55,1.27,1.45,"shoot");
    if(j%2===0)block("b9f6ff",x-side*.18,y+.53,.72,.92,.45,.87,"shoot");
  }
  const x=side*(1+(length-1)*.98), y=6+(length-1)*.86;
  block("38adb8",x,y+1.3,.6,2,2.5,2.2,"shoot");
  block("6b7be1",x,y+2.8,.6,3,2,2.7,"shoot");
  block("a5c5ff",x,y+4.1,.6,2.2,1.55,1.9,"shoot");
  block("ddfaff",x-.45,y+4.9,1,.95,1.4,.8,"shoot");
}
for (const [layer,count] of [6,5,4,2].entries()) {
  for(let j=0;j<count;j++) {
    const phase = 2*Math.PI*j/count + layer*.91 + .32;
    const rows = [];
    for(let row=0;row<5;row++) {
      const points = [];
      for(let col=0;col<9;col++) {
        const t = row/4, u = col/4-1, peak = 1-u*u;
        const angle = phase + u*[.9,1.12,1.39,1.98][layer]*(.72+.28*t) + t*.48;
        const flare = [9.0,6.5,4.1,1.83][layer];
        const radius = .75 + (flare-.75)*[0,.49,.74,.79,1][row]
          * (1 + .17*u + .09*peak) - layer*.24*t*t;
        const v = t*([8.5,10.0,11.8,12.5][layer]-2.8*Math.abs(u)+.62*u)
          + (row===4 ? -.55*peak : 0);
        const x = Math.cos(angle)*radius-.09*v;
        const z = Math.sin(angle)*radius;
        const point = [x,-(.34*v+.94*z),11.2+.94*v-.34*z];
        points.push("(" + point.map(n=>n.toFixed(4)).join(",") + ")");
      }
      rows.push("[" + points.join(",") + "]");
    }
    const color = [["827edb","699de5"],["26b2ce","65d6e9"],["66bfe8","6fa6ee"],["9f9bfa","9ee8f5"]][layer][j%2];
    const rgb = color.match(/../g).map(v=>(parseInt(v,16)/255).toFixed(4));
    lines.push(`petal_${color}_${lines.length} = sheet([${rows}],t=0.10) | color(${rgb}) | group("petals")`);
  }
}
exportModel("frost");
assert.equal(petals.length,17);

stalk(17);
for (let i=0;i<16;i++) {
  const a = Math.PI*i/8, x = Math.sin(a), y = Math.cos(a);
  block("ec7915",x*6,17+y*6,0,3,3,2.4,"head");
  block(i%2 ? "ffb619":"ffe442",x*7,17+y*7,.85,2.6+Math.abs(x),2.6+Math.abs(y),1.8,"head");
}
disk("873618",17,1.95,4.8,2);
disk("562b27",17.2,3.3,3.65,1);
for (let j=-1;j<=1;j++) for (let i=-1;i<=1;i++)
  block((j+i)%2 ? "cb7633":"995023",i*2.2,17+j*2.1,3.94,1,1,.4,"head");
exportModel("sunflower");
function mushroom(x, z, k) {
  const cap = (c,y,w,h) => {
    block(c,x,y*k,z,w*k,h*k,w*k*.63,"head");
    for (const side of [-1,1]) block(c,x,y*k,z+side*w*k*.39,w*k*.62,h*k,w*k*.15,"head");
  };
  block("975087",x,5*k,z,5*k,10*k,5*k);
  block("ffe5a1",x,6*k,z+2.6*k,2*k,5*k,.4*k);
  block("fffbc0",x,6*k,z+2.82*k,.8*k,4*k,.2*k);
  cap("ffac3e",10,15,2);
  cap("fff8a4",11,17,1.1);
  cap("5936a5",12.5,18,2);
  cap("8845cf",14.5,15,2);
  cap("bd69e4",16.5,11,2);
  cap("f69afb",18,6,1.4);
  for (const a of [-1,0,1]) {
    block("fffba2",x+a*4*k,(14.5+a)*k,z+5.7*k,1.8*k,1.6*k,2.6*k,"head");
  }
}
mushroom(0,-1,1);
mushroom(-6,3,.47);
mushroom(5,4,.34);
exportModel("lantern");
// The event horizon floats above two twisted, luminous mineral roots.
for (const side of [-1,1]) {
  leaves(1.7,side,.86,["261458","6034b8","bc87ff"]);
  for (let j=0;j<8;j++) {
    const x = side*(1.35+1.7*Math.sin(j*.55)), z = side*Math.cos(j*.55)*1.4;
    block("281547",x,j+1,z,2,2,1.8);
    block(j%2?"a05bea":"7430da",x-side*.6,j+1,z+1,.9,1.25,.6);
  }
}
// Slender crescent stems form a broken geode beneath the event horizon.
// Stepped stone, ore veins and star-gold caps survive at HUD icon scale.
for(const [side,lift] of [[-1,1],[1,0]]) {
  for(let j=0;j<11;j++){
    const u=j/10,x=side*(3.6+6.2*Math.sin(u*Math.PI*.62)),y=2.1+u*(12.2+lift*3),z=.7+side*.65-u*1.2;
    const w=2.9-1.48*u;
    block(j%3===0?"523981":"30234f",x,y,z,w,1.9,2.1,"spire");
    block(j%3===0?"a98bde":"7e5cc0",x-side*w*.22,y+.61,z+.74,w*.65,.69,.84,"spire");
    if(j===10)block("ffcd77",x,y+1.35,z,1.16,1.15,1.1,"spire");
  }
  for(let i=0;i<3;i++){
    const x=side*(2+i*1.55),y=2+(2-i)*.61,z=3.15-i*.32;
    block("7652bd",x,y,z,1.5,1.9,1.8,"spire");
    block("b683e9",x,y+1.0,z,.92,.93,1.05,"spire");
  }
}
for (let j=-9;j<=9;j++) {
  const r = Math.sqrt(9.6**2-j*j)*.68;
  for (let k=-4;k<=4;k++) {
    const dx = Math.sqrt(1-(k/4.5)**2)*r;
    block("04020e",0,16+j*.68,k*r/4,2*dx,.7,r/4+.02,"core");
  }
}
for (let j=0;j<112;j++) {
  const a = j*Math.PI/56;
  for (const r of [8.8,11.2,13.2]) {
    const x = r*Math.cos(a), z = r*Math.sin(a);
    block(r<9?"fff3a6":r<12?"ffa03c":"e85527",x,16+x*.22,z,.81,.23,.81,"ring");
  }
}
exportModel("orbit");

block("c7863a",0,11,0,15,19,3);
block("ffce72",0,11,1.55,14.8,18.5,.5);
block("fff0bf",0,10,2,12,12,1);
block("38864c",0,20,0,16,3,4,"lid");
block("90cb55",0,21,2,15,1,1,"lid");
block("387c3c",0,9,3,1.2,6,1);
for (const side of [-1,1]) {
  block("69b541",side*2,11+side,3,3.4,2.5,1.2);
  block("418939",side*3.4,12+side,3,1.5,2,1);
}
exportModel("packet");
block("4372b5",0,8,0,11,11,9);
block("62f4ea",0,9,0,10,10,10);
block("1cb5bc",0,6,0,10.2,5,10.2);
block("dafffc",0,14,0,6,4,5);
block("8f5632",0,17,0,5,3,4);
block("ffd268",0,15,0,7,1.5,6);
block("fffbc8",-3,10,5.2,1.5,4,1);
exportModel("boost");
makeLandscape(block, exportModel);
writeFileSync(new URL("../src/lib/farm-models.json", import.meta.url),
  JSON.stringify({ ...models, petals }, (_,v) => typeof v === "number" ? +v.toFixed(4) : v) + "\n");
rmSync(work, {recursive:true});
