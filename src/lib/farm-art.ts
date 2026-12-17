import meshes from "./farm-models.json";
import type { FarmCropId } from "@/services/farm";

type Context = CanvasRenderingContext2D;
type Part = [string, string, number, number, number, number, number, number];
const {petals, ...blocks} = meshes;
const models = blocks as Record<keyof typeof blocks, Part[]>;
const {sin, cos, PI} = Math;
const shade = new Map<string, string>();
function tint(color: string, light: number) {
  const key = color + light;
  if (!shade.has(key)) {
    const rgb = [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * light)));
    shade.set(key, "rgb(" + rgb.join(",") + ")");
  }
  return shade.get(key)!;
}

// The luminous disk rotates in its own plane. Split it at the horizon so
// far particles disappear behind the body and near particles cross its face.
const plasma = models.orbit.filter(p => p[0] === "ring");
const core = models.orbit.filter(p => p[0] === "core");
const roots = models.orbit.filter(p => p[0] !== "ring" && p[0] !== "core");

function singularity(ctx: Context, time: number, stage: number) {
  const opacity = ctx.globalAlpha;
  const large = stage === 2;
  const scale = large ? 1 : .52;
  ctx.save();
  ctx.translate(.35*sin(time), (large ? -15.9 : -11.5) + .65*sin(time*1.45));
  ctx.rotate(-.23 + .045*cos(time*.7));
  ctx.scale(scale,scale);
  const tilt = .118 + .026*sin(time*1.12);
  const arc = (r:number, y:number, start:number, end:number, color:string, width:number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(0,0,r,y,0,start,end);
    ctx.stroke();
  };
  function disk(near: boolean) {
    const a = near ? 0 : PI;
    ctx.save();
    ctx.shadowColor = "#ff5b21";
    ctx.shadowBlur = 12;
    arc(11,11*tilt,a,a+PI,"#ff6225ac",1.8);
    ctx.shadowBlur = 0;
    for (let j=0;j<12;j++) {
      const r = 7.7+j*.55;
      arc(r,r*tilt,a,a+PI,j%3===0?"#ffac4a":"#ff5a13",.23);
    }
    for (const [,color,x,,z] of plasma) {
      const r = Math.hypot(x,z), angle = time*24/r;
      const u = cos(angle)*x - sin(angle)*z, v = sin(angle)*x + cos(angle)*z;
      if ((v>=0) !== near) continue;
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity*(.74 + .25*sin(time*3 + x*21+z));
      ctx.fillRect(u-.34,v*tilt-.21,.72,.46);
    }
    ctx.globalAlpha = opacity;
    arc(9.64,9.64*tilt,a,a+PI,"#fffddc",.44);
    arc(12.1,12.1*tilt,a,a+PI,"#ffe289",.23);
    ctx.restore();
  }
  if (large) {
    // Two pieces of an antique armillary arm wrap the outer silhouette.
    ctx.save();
    ctx.rotate(-.51);
    arc(14.0,7.8,Math.PI*.86,Math.PI*1.73,"#ae84cd",.24);
    arc(14.0,7.8,Math.PI*1.88,Math.PI*2.48,"#ffd28c",.32);
    for(let i=0;i<3;i++){
      const a=time*.37+i*2.094, x=14*cos(a), y=7.8*sin(a), r=i===0?.92:.55;
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
      ctx.fillStyle=i===0?"#ffeeac":"#ceb6ff";ctx.fillRect(-r,-r,2*r,2*r);
      ctx.fillStyle="#68467a";ctx.fillRect(0,0,r,r);ctx.restore();
    }
    ctx.restore();
    for (let i=0;i<45;i++) {
      const f = (i*.617+time*.23)%1, r = 15-6*f, a = time*.86+i*2.12+f*1.7;
      ctx.globalAlpha = opacity*sin(f*PI);
      ctx.fillStyle = i%3 ? "#ffcf74":"#e7dbff";
      const x = r*cos(a), y = r*sin(a)*.72;
      ctx.fillRect(x,y,.38,.38);
      if (i%6===0) { ctx.fillRect(x-.45,y,1.2,.13); ctx.fillRect(x,y-.45,.13,1.2); }
    }
    ctx.globalAlpha = opacity;
  }
  disk(false);
  ctx.shadowColor = "#ff7326";
  ctx.shadowBlur = 14;
  arc(6.85,6.85,0,PI*2,"#ff8d30",1.8);
  ctx.shadowBlur = 0;
  for (const [,color,x,y,,w,h] of core) {
    ctx.fillStyle = color;
    ctx.fillRect(x-w/2,16-y-h/2,w,h);
  }
  arc(6.42,6.42,0,PI*2,"#fffbd3",.38);
  for (let i=0;i<15;i++) {
    const radius = 7+i*.36;
    ctx.globalAlpha = opacity*(1-i/16);
    const wobble = sin(time*2+i*1.34)*.26;
    arc(radius,6.8+i*.21+wobble,PI,2*PI,i%3 ? "#ff8f2b" : "#ffe7a3",.29);
    arc(radius,6.6+i*.09+wobble*.4,0,PI,i%3 ? "#f86822" : "#ffc964",.19);
  }
  ctx.globalAlpha = opacity;
  for (let i=0;i<8;i++) {
    const a = time*.95+i*2.4, r = 6.7+(i%4)*.55;
    arc(r,r,a,a+.42,"#fff4be",.16);
  }
  disk(true);
  ctx.restore();
}

// The rose is a set of open, folded surfaces. Shade the inside of each
// cup darker and catch light only along the rolled top edge.
function drawRose(ctx: Context, time: number, stage: number, yaw: number) {
  const mature = stage === 2;
  const stretch = mature ? 1+.032*sin(time*1.4) : .42;
  const faces = [];
  for (const [index,{vertices,color}] of petals.entries()) {
    const points = vertices.map(([x,y,z]) => {
      const v = (y-11.2)*(mature ? 1 : .73);
      const dx = x*stretch-.09*v*sin(time*1.7);
      const dz = z*stretch;
      const depth = dz*cos(yaw)-dx*sin(yaw);
      return {x:dx*cos(yaw)+dz*sin(yaw), y:depth*.32-(11.2+v)*.947, z:depth*.947+v*.32};
    });
    for (let j=0;j<4;j++) for (let k=0;k<8;k++) {
      const i = j*9+k, a=points[i], b=points[i+1], c=points[i+10], d=points[i+9];
      const light = [0.51,.74,.96,1.18][j] + (k < 4 ? .08 : -.04);
      faces.push({a,b,c,d,depth:(a.z+b.z+c.z+d.z)/4, color:tint(color,light), rim:j===3, vein:k===4 && j>0 && index%2===0, frostTip:k===3 && j===3});
    }
  }
  faces.sort((a,b)=>a.depth-b.depth);
  for(const {a,b,c,d,color,rim,vein,frostTip} of faces) {
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = .055;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.lineTo(c.x,c.y); ctx.lineTo(d.x,d.y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Fine engraved seams in the ice; only a few panels reflect at once.
    if (vein) {
      ctx.strokeStyle="#c9f3ff";ctx.lineWidth=.095;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(d.x,d.y);ctx.stroke();
    }
    if (frostTip) {
      ctx.fillStyle="#e7ffff";ctx.beginPath();ctx.moveTo(c.x,c.y);
      ctx.lineTo((a.x+c.x)*.5,(a.y+c.y)*.5);ctx.lineTo(d.x,d.y);ctx.fill();
    }
    if (rim) {
      ctx.beginPath(); ctx.moveTo(c.x,c.y); ctx.lineTo(d.x,d.y);
      ctx.lineWidth = .26; ctx.strokeStyle = "#dbffff"; ctx.stroke();
    }
  }
}

type Model = FarmCropId | "boost" | "packet";

export function drawPlant(ctx: Context, kind: Model, stage: number, time: number, preview = false, opening = 0) {
  const model = stage === 0 ? "sprout" : kind;
  const frost = model === "frost";
  const yaw = model === "starfruit" ? .14 + sin(time)*.12 :
    (frost ? .17 : .32) + sin(time * .91) * (preview ? .35 : .13);
  const c = cos(yaw), s = sin(yaw), pitch = .32, up = Math.sqrt(1 - pitch*pitch);
  const scale = stage === 1 ? .8 : 1;
  ctx.save();
  ctx.scale(scale, scale);
  if (stage === 2 && (frost || kind === "lantern")) {
    for (let i=0; i<26; i++) {
      const a = i*2.4+time*.32, f = (i*.618+time*(frost ? .13 : .22))%1;
      const x = cos(a)*(8+i%7), y = -2-23*(frost ? 1-f : f)+1.3*sin(a);
      ctx.globalAlpha = sin(f*PI);
      ctx.fillStyle = frost ? i%2 ? "#89fbff" : "#ffffff" : i%2 ? "#ffe780" : "#fff5b6";
      ctx.fillRect(x-.25,y-.25,.5,.5);
      if (i%3 === 0) {
        ctx.shadowBlur = 9;
        ctx.shadowColor = frost ? "#28dfff" : "#ffaa30";
        ctx.fillRect(x-1,y-.13,2,.26);
        ctx.fillRect(x-.13,y-1,.26,2);
        ctx.shadowBlur = 0;
      }
    }
    ctx.globalAlpha = 1;
  }
  const boxes = [];
  for (const [group,color,bx,by,bz,w,h,d] of model === "orbit" ? roots : models[model]) {
    let x = bx, y = by, z = bz, growth = 1;
    if (stage===1 && (group==="spire" || group==="shoot")) {
      x*=.7;z*=.7;y*=.67;growth=.65;
    }
    if (group === "lid") { x += opening*6; y += opening*13; }
    if (model === "packet" && group !== "lid") y -= opening*22;
    if (stage === 1 && group === "head") {
      growth = .6;
      x *= growth; z *= growth; y = 10 + (y - 10) * growth;
    }
    if (group === "leaf") y += sin(time*2.1 + Math.sign(x)) * Math.abs(x) * .06;
    x += .0016*y*y*sin(time*1.7);
    const depth = z*c - x*s;
    boxes.push({color,x:x*c+z*s,y:depth*pitch-y*up,depth:depth*up+y*pitch,
      w:w*growth/2,h:h*growth/2,d:d*growth/2});
  }
  boxes.sort((a,b) => a.depth - b.depth);
  function face(color: string, x: number, y: number, dx: number, dy: number, ex: number, ey: number) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x,y); ctx.lineTo(x+dx,y+dy); ctx.lineTo(x+dx+ex,y+dy+ey); ctx.lineTo(x+ex,y+ey);
    ctx.closePath(); ctx.fill();
    if (!frost) {
      ctx.lineWidth = .07;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  for (const {color,x,y,w,h,d} of boxes) {
    const fx = w*c, fy = -w*s*pitch, rx = d*s, ry = d*c*pitch;
    const cornerX = x + rx - Math.sign(s)*fx, cornerY = y + ry - Math.sign(s)*fy - h*up;
    face(tint(color,.74),cornerX,cornerY,-2*rx,-2*ry,0,2*h*up);
    face(color,x+rx-fx,y+ry-fy-h*up,2*fx,2*fy,0,2*h*up);
    face(tint(color,1.16),x+rx-fx,y+ry-fy-h*up,2*fx,2*fy,-2*rx,-2*ry);
  }
  if (frost) drawRose(ctx,time,stage,yaw);
  if (model === "orbit") singularity(ctx,time,stage);
  ctx.restore();
}

// Static terrain uses a depth buffer. A thin fence rail must pass in front of the
// grass, but behind the pickets, independent of object order in Sculta's OBJ.
export function landscape(ctx: Context, cols: number, unlocked: number, ice: string, wells: string) {
  const {width,height} = ctx.canvas, unit = width/(cols*80+20);
  const pixels = ctx.createImageData(width,height);
  const rgba = new Uint32Array(pixels.data.buffer);
  const depth = new Float32Array(rgba.length).fill(-Infinity);
  const sky = Math.round(42*unit);
  rgba.fill(0xffeedda6,0,width*sky);
  rgba.fill(0xff5cbf98,width*sky);
  const paint = (name:"vista"|"bed"|"iceBed"|"rift"|"closed"|"grass", cx:number, cy:number, layer:number, mirror=1, spread=1) => {
    const up = Math.sqrt(.75);
    for (const [group,color,x,y,z,w,h,d] of models[name]) {
      const isTree = group === "trees" && cols === 2;
      const ox = (cx + mirror*(isTree ? x - Math.sign(x)*77 : x))*unit;
      const front = z+d/2, top = y+h/2;
      const start = Math.round((cy-top*up+(z-d/2)*.5)*unit);
      const edge = cy-top*up+front*.5;
      const end = Math.min(height,Math.round((edge+h*up)*unit));
      const left = Math.max(0,Math.round(ox-w*unit/2)), right = Math.min(width,Math.round(ox+w*unit/2));
      const rgb = parseInt(color.slice(1),16);
      const pack = (v:number) => {
        const ch = (shift:number) => Math.min(255, Math.round(((rgb>>shift)&255)*v));
        return (0xff000000 | ch(16) | (ch(8)<<8) | (ch(0)<<16))>>>0;
      };
      const sun = pack(name === "grass" ? 1 : 1.1), shade = pack(.92);
      for (let j=Math.max(0,start);j<end;j++) {
        const v = (j+.5)/unit;
        const zView = layer + (v < edge ? (v-cy)*up*2 + top*2 : (front-(v-cy)*.5)/up);
        for (let i=left;i<right;i++) {
          const index = j*width+i;
          if (depth[index] > zView || (name === "grass" && group === "base" && v>=edge)) continue;
          if (spread < 1 && (Math.abs(i/unit-cx)/33 + Math.abs(v-cy)/18*.32 > spread)) continue;
          depth[index] = zView;
          rgba[index] = v<edge ? sun : shade;
        }
      }
    }
  };
  for (let i=0;i<8;i++) {
    const x = 50+i%cols*80, y = 72+Math.floor(i/cols)*68;
    paint("grass",x,y,0,i%2 ? -1 : 1);
    paint(i>=unlocked ? "closed":"bed",x,y,150);
    if (ice[i] !== "-") paint("iceBed",x,y,200,1,[.25,.61,1][Number(ice[i])]);
    if (wells[i] !== "-") paint("rift",x,y,200,1,[.22,.63,1][Number(wells[i])]);
  }
  paint("vista",cols*40+10,42,300);
  ctx.putImageData(pixels,0,0);
  return pixels;
}
