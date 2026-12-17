import { drawPlant } from "./farm-art";
import { showTheatre } from "./seed-theatres";
import type { FarmCropId } from "@/services/farm";

type Ctx = CanvasRenderingContext2D;
const { sin, cos, PI } = Math;
const circle = 2*PI;
const progress = (t:number, a:number, b:number) => Math.min(1, Math.max(0, (t-a)/(b-a)));
const ease = (n:number) => n*n*(3-2*n);
const out = (n:number) => 1-(1-n)**3;

// Packet opening, entrance of the model, name reveal, sky, horizon, light.
const meadow = [.5,.65,.95,"#123e35","#427953","#d9ffaf"] as const;
export const scenes = {
  strawberry: meadow, starfruit: meadow,
  sunflower: [.75,1.3,1.65,"#562852","#cd6729","#ffe08c"],
  frost: [.85,2.2,2.8,"#05122e","#155986","#99f6ff"],
  lantern: [.85,2.2,2.8,"#190e39","#5b257b","#ffd887"],
  orbit: [.95,2.9,5.1,"#040311","#211035","#ffbc6a"],
} as const;

function line(ctx:Ctx,x:number,y:number,u:number,v:number) {
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v); ctx.stroke();
}

function glint(ctx:Ctx,x:number,y:number,r:number) {
  ctx.beginPath();
  for (let i=0;i<8;i++) {
    const a=i*PI/4, d=r*(i%2 ? .21 : 1);
    ctx.lineTo(x+d*cos(a),y+d*sin(a)*1.3);
  }
  ctx.fill();
}

function ring(ctx:Ctx,r:number,aspect:number,width:number,color:string) {
  ctx.beginPath();
  ctx.ellipse(0,0,r,r*aspect,0,0,circle);
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.stroke();
}

// The vanishing point stays on the event horizon as the camera pulls back.
function eclipse(ctx:Ctx,t:number,extent:number) {
  const pull = ease(progress(t,.85,2.58));
  const release = out(progress(t,2.86,3.46));
  const retreat = ease(progress(t,4.05,5.22));
  const force = pull*(1-release);
  const size = 1.37 + .075*sin(t*2) - .64*retreat;
  ctx.save();
  ctx.rotate(-.16 + .12*sin(t*1.36));
  // The outer dust keeps its angular momentum while the inner stars fall in.
  ctx.save();
  ctx.scale(1,.48);
  ctx.globalCompositeOperation="lighter";
  const width = 1-.95*force+.32*sin(PI*release);
  for(let j=0;j<450;j++) {
    const f=(j*.61803399)%1;
    const r=(185+f*530)*width;
    const a=PI*f*1.25+PI*(j%2)+sin(j*17)*.095+sin(j*4.1)*.23+t*(.09+.12*(1-f));
    ctx.globalAlpha=(1-force)*(.12+.4*(1-f))*(.8+.2*sin(t*2+j));
    ctx.fillStyle=j%4===0 ? "#ffa555" : j%3===0 ? "#c18fff":"#8063cd";
    const p=r*cos(a), q=r*sin(a);
    if(j%67===0) glint(ctx,p,q,6);
    else ctx.fillRect(p,q,1+j%3,2+j%4);
  }
  ctx.restore();
  for (let j=0;j<164;j++) {
    const a=j*2.4 + force*(j%4)*.45;
    const r=(20+(j*137.23)%extent)*(1-.975*force);
    const trail=(1+force*force*118+sin(PI*release)*160)*(1-retreat*.9);
    ctx.strokeStyle=j%4 ? "#ffb76d":"#cab3ff";
    ctx.globalAlpha=(.16+j%7*.07)*(1-retreat*.65)*(1-ease(progress(t,2.4,2.58))+release);
    ctx.lineWidth=j%5 ? 1 : 2;
    line(ctx,r*cos(a),r*sin(a),(r+trail)*cos(a+.08*force),(r+trail)*sin(a+.08*force));
  }
  // The observatory's broken meridians converge on the vanishing point.
  ctx.save();
  ctx.rotate(-.39);
  const align=ease(progress(t,.45,2.54)), spread=out(progress(t,3.0,4.47));
  const orbit=252-202*align+165*spread;
  ctx.globalAlpha=(.72-.45*spread)*ease(progress(t,.12,.7));
  for(let i=0;i<3;i++){
    ctx.rotate(Math.PI/3);
    ctx.lineWidth=1.7;ctx.strokeStyle=i===1?"#c08cd6":"#edc77e";
    ctx.beginPath();ctx.ellipse(0,0,orbit,orbit*.49,0,.29,Math.PI-.25);ctx.stroke();
    ctx.beginPath();ctx.ellipse(0,0,orbit,orbit*.49,0,Math.PI+.29,2*Math.PI-.25);ctx.stroke();
    const a=.42+t*.52+i*.62;
    ctx.fillStyle=i===1?"#b9abff":"#fff0a4";
    ctx.save();ctx.translate(orbit*cos(a),orbit*.49*sin(a));ctx.rotate(Math.PI/4);ctx.fillRect(-3,-3,6,6);ctx.restore();
  }
  ctx.restore();
  if(t<2.9) {
    ctx.globalAlpha=pull;
    ctx.shadowColor="#ff7133"; ctx.shadowBlur=18;
    for(let j=0;j<5;j++) {
      const r=7+((j*.2+t*.92)%1)**2*410*(1-pull);
      ring(ctx,r,.52+pull*.48,1+j*.55,j%2 ? "#ffa652":"#ffedb8");
    }
    ctx.fillStyle="#fff2bc";
    glint(ctx,0,0,8+24*sin(pull*PI));
    ctx.restore();
    return;
  }
  if(t>=5.22) {ctx.restore(); return;}
  ctx.globalAlpha=1;
  const wave=out(progress(t,2.9,4.12));
  ctx.save();
  ctx.globalAlpha=(1-wave)*.87;
  ring(ctx,wave*extent,.75,4,"#ffcda1");
  ring(ctx,wave*extent*.82,.75,1.8,"#b980ff");
  ctx.restore();
  ctx.scale(size*release,size*release);
  ctx.globalAlpha=1-ease(progress(t,4.23,5.15));
  const opacity=ctx.globalAlpha;
  ctx.rotate(-.15);
  ctx.shadowColor="#ff6325"; ctx.shadowBlur=28;
  ring(ctx,115,1,22,"#ff691c");
  ctx.shadowBlur=0;
  // Strands of the far side appear above and below the shadow.
  for (let j=0;j<48;j++) {
    const k=j/48;
    ctx.globalAlpha=opacity*(1-k)**2;
    ring(ctx,113+k*185,.98-k*.53,j%4===0 ? 4:2,
      j%5===0 ? "#fff3c9" : j%3===0 ? "#ffcb67":"#ff681a");
  }
  ctx.globalAlpha=opacity;
  ctx.fillStyle="#05020d";
  ctx.beginPath(); ctx.arc(0,0,111,0,circle); ctx.fill();
  ring(ctx,110,1,3,"#ffeda8");
  const tilt=.12+.04*sin(2*t);
  for (let j=0;j<40;j++) {
    const r=124+j*5.5;
    ctx.globalAlpha=opacity*(1-j/43);
    ctx.strokeStyle=j%3===0 ? "#ffda91":"#f7551d";
    ctx.lineWidth=j%4 ? 1.6:3.2;
    ctx.beginPath();
    ctx.ellipse(0,0,r,r*tilt,0,0,PI);
    ctx.stroke();
    const a=(22*t/(1+j*.04)+j*7.7)%PI;
    ctx.strokeStyle="#fff6c7";
    ctx.beginPath(); ctx.ellipse(0,0,r,r*tilt,0,a,Math.min(PI,a+.24)); ctx.stroke();
  }
  ctx.globalAlpha=opacity;
  ctx.shadowColor="#ff9b32"; ctx.shadowBlur=18;
  line(ctx,-extent,0,extent,0);
  ctx.fillStyle="#fffad6";
  glint(ctx,-170,2,21+5*sin(t*4));
  ctx.restore();
}

function winter(ctx:Ctx,t:number) {
  const unfurl=out(progress(t,.72,2.17));
  const burst=ease(progress(t,2.05,2.94));
  ctx.save();
  // Six faceted petals form a closed crystal lantern, then separate around the flower.
  const lantern=ease(progress(t,.48,1.12)), blossom=ease(progress(t,1.18,2.46));
  ctx.save();
  for(let i=0;i<6;i++){
    const a=i*PI/3-PI/2+blossom*.24;
    const r=36+blossom*122;
    ctx.save();ctx.rotate(a);ctx.translate(r,0);ctx.rotate(-blossom*.19);
    ctx.globalAlpha=lantern*(.73-.41*blossom);
    const facet=(v:number[][],c:string)=>{ctx.fillStyle=c;ctx.beginPath();v.forEach(([x,y],k)=>k?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();};
    const length=58+25*blossom;
    facet([[-27,0],[13,-22],[length,0],[10,6]],"#a0f8fa");
    facet([[-27,0],[10,6],[length,0],[21,25]],"#4a86d0");
    facet([[13,-22],[length,0],[34,-3]],"#efffff");
    ctx.restore();
  }
  ctx.restore();
  ctx.rotate(.12*t);
  ctx.globalAlpha=unfurl*(1-.73*burst);
  ctx.strokeStyle="#bafaff";
  ctx.shadowColor="#54eaff"; ctx.shadowBlur=12;
  const reach=unfurl*187+burst*62;
  for(let i=0;i<6;i++) {
    ctx.rotate(PI/3);
    ctx.lineWidth=4;
    line(ctx,0,0,reach,0);
    for(let j=1;j<5;j++) {
      const x=reach*j/5, b=(5-j)*12*unfurl;
      ctx.lineWidth=2;
      line(ctx,x,0,x+b,b); line(ctx,x,0,x+b,-b);
    }
  }
  ctx.restore();
  ctx.save();
  for(let i=0;i<34;i++) {
    const a=i*2.4+t*.125, d=unfurl*(65+i%9*15)+burst*(140+i%4*50);
    ctx.save(); ctx.rotate(a); ctx.translate(d,0);
    ctx.rotate(.26*sin(i+t));
    ctx.globalAlpha=unfurl*(.28+i%5*.14);
    ctx.fillStyle="#8ceaff";
    ctx.beginPath(); ctx.moveTo(-18,0); ctx.lineTo(5,-5); ctx.lineTo(22,0); ctx.lineTo(5,5); ctx.fill();
    ctx.fillStyle="#e8ffff";
    ctx.beginPath(); ctx.moveTo(-18,0); ctx.lineTo(5,-5); ctx.lineTo(22,0); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function spores(ctx:Ctx,t:number) {
  const light=out(progress(t,.7,2.1)), open=out(progress(t,2.04,3.16));
  ctx.save();
  for(let i=0;i<64;i++) {
    const h=(i*.618+t*.19)%1;
    const angle=h*PI*3+i%2*PI+t;
    const radius=(1-light)*250+light*(24+h*85)+open*(110+i%6*37);
    const x=cos(angle)*radius, y=(.5-h)*420;
    ctx.globalAlpha=sin(PI*h)*light;
    ctx.fillStyle=i%3 ? "#ffdd75":"#ffaaff";
    ctx.shadowBlur=14; ctx.shadowColor=ctx.fillStyle;
    ctx.beginPath(); ctx.arc(x,y,2+i%5,0,circle); ctx.fill();
    if(i%4===0) glint(ctx,x,y,13);
  }
  ctx.restore();
}

export const revealSettleSeconds = 1.1;
export const seedIdlePeriod = 12;

export function drawSeedScene(ctx:Ctx,kind:FarmCropId,t:number,x:number,y:number,scale:number,plate:HTMLCanvasElement,drawMainPlant=true) {
  const [split,appear,title,sky,,light]=scenes[kind];
  const cosmic=kind==="orbit", sun=kind==="sunflower";
  const {width,height}=ctx.canvas;
  const extent=Math.hypot(width,height)/scale;
  const reveal=out(progress(t,appear,appear+.54));
  const settling=ease(progress(t,title-.6,title));
  const skyFade=cosmic ? 1-.55*progress(t,2,2.59)*(1-progress(t,2.86,3.64)) : 1;
  ctx.save();
  ctx.fillStyle=sky; ctx.fillRect(0,0,width,height);
  ctx.globalAlpha=skyFade;
  showTheatre(ctx,plate,t,appear);
  const lift = (cosmic ? 1-ease(progress(t,4,5.08)) : 1-ease(progress(t,split,appear+.34)));
  const focus = y+(height*.45-y)*lift;
  ctx.translate(x,focus); ctx.scale(scale,scale);
  const w=width/scale, h=height/scale;
  // Three layers of drifting pollen or stars, fixed between frames.
  for(let j=0;j<Math.min(650,w*h/2400);j++) {
    const u=((j*.618034+t*(j%3-1)*.004)%1+1)%1;
    const v=(j*.71211+t*(kind==="frost" ? .04 : cosmic ? .003 : -.021)+100)%1;
    ctx.globalAlpha=skyFade*(.42+.27*sin(j+t*1.8));
    ctx.fillStyle=j%3 ? light : "#ffffff";
    const px=(u-.5)*w, py=v*h-focus/scale;
    if(j%10===0) glint(ctx,px,py,2+j%6);
    else ctx.fillRect(px,py,1+j%3,1+j%3);
  }
  ctx.globalAlpha=1;
  if(cosmic) eclipse(ctx,t,extent*.62);
  else if(kind==="frost") winter(ctx,t);
  else if(kind==="lantern") spores(ctx,t);
  else {
    ctx.save();
    const opening=out(progress(t,split-.25,appear+.4));
    ctx.rotate(t*.13); ctx.globalAlpha=.16*opening;
    ctx.fillStyle=light;
    if(sun) for(let i=0;i<22;i++) {
      ctx.rotate(circle/22);
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(extent,0);
      ctx.lineTo(extent,extent*.11); ctx.fill();
    }
    for(let i=0;i<(sun ? 24 : 12);i++) {
      const a=i*2.4+t*.23, r=(sun ? 165 : 130)*opening+(i%6)*24*reveal;
      ctx.save(); ctx.rotate(a); ctx.translate(r,0); ctx.rotate(.4+t*.55);
      ctx.globalAlpha=opening*(.8-.34*settling);
      ctx.fillStyle=sun ? i%2 ? "#ffbb32":"#ffe991" : i%2 ? "#9ad871":"#d5f89e";
      ctx.beginPath(); ctx.ellipse(0,0,sun?24:14,sun?7:5,0,0,circle); ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }
  if(t<split+.32) {
    ctx.save();
    const open=progress(t,split-.22,split+.32);
    const zoom=(.58+.42*out(progress(t,0,.32)))*(1-open*.42);
    ctx.globalAlpha=1-open;
    ctx.rotate(.09*sin(t*13));
    ctx.scale(zoom*10,zoom*10);
    ctx.translate(0,11-.8*sin(t*5));
    drawPlant(ctx,"packet",2,t,true,open);
    ctx.restore();
  }
  if(drawMainPlant && t>=appear && (!cosmic || t>4.21)) {
    const show=cosmic ? ease(progress(t,4.21,5.12)) : reveal;
    const zoom=cosmic ? 1.94-.94*show : show*(1+.11*sin(PI*show));
    ctx.globalAlpha=show;
    ctx.translate(0,5*sin(t*1.6));
    ctx.scale(zoom*14,zoom*14); ctx.translate(0,cosmic?15.9:12.8);
    drawPlant(ctx,kind,2,t,true);
  }
  ctx.restore();
  // Keep all drifting particles behind the title and the controls.
  if(settling>0) {
    const shade=ctx.createLinearGradient(0,y+scale*172,0,height);
    shade.addColorStop(0,sky+"00"); shade.addColorStop(.38,sky+"ca"); shade.addColorStop(1,sky+"fa");
    ctx.save(); ctx.globalAlpha=settling; ctx.fillStyle=shade; ctx.fillRect(0,0,width,height); ctx.restore();
  }
}

// Cache the settled set (including its backlight and gradients) once per size.
// Only the plant and a handful of drifting lights are redrawn during idle.
export function makeSeedIdlePlate(ctx:Ctx,kind:FarmCropId,x:number,y:number,scale:number,theatre:HTMLCanvasElement) {
  const plate=document.createElement("canvas");
  plate.width=ctx.canvas.width;
  plate.height=ctx.canvas.height;
  const backdrop=plate.getContext("2d");
  if(backdrop) drawSeedScene(backdrop,kind,scenes[kind][2]+revealSettleSeconds,x,y,scale,theatre,false);
  return plate;
}

export function drawSeedIdle(ctx:Ctx,kind:FarmCropId,idle:number,x:number,y:number,scale:number,plate:HTMLCanvasElement) {
  const phase=(idle%seedIdlePeriod)*circle/seedIdlePeriod;
  const rest=scenes[kind][2]+revealSettleSeconds;
  const plantTime=rest+.68*sin(phase)+.17*sin(2*phase);
  const glow=sin(phase*.5)**2;
  const [, , , , , accent]=scenes[kind];
  ctx.drawImage(plate,0,0);
  ctx.save();
  ctx.translate(x,y); ctx.scale(scale,scale);
  // Every light follows a closed ellipse. Identical first/last positions and
  // opacity keep the loop seam invisible; no packet, burst or sound replay.
  if(glow>0) {
    for(let j=0;j<24;j++) {
      const a=j*2.399963+phase*(j%2===0?1:-1);
      const rx=119+j%8*23, ry=46+j%6*19;
      const u=rx*cos(a), v=ry*sin(a)-19;
      ctx.fillStyle=j%4?accent:"#ffffff";
      ctx.globalAlpha=glow*(.28+.19*sin(a*2))*(j%3===0?1:.68);
      if(j%5===0) glint(ctx,u,v,3+j%4);
      else ctx.fillRect(u-1,v-1,2+j%3,2+j%3);
    }
  }
  ctx.globalAlpha=1;
  ctx.translate(0,5*sin(plantTime*1.6));
  ctx.scale(14,14);
  ctx.translate(0,kind==="orbit"?15.9:12.8);
  drawPlant(ctx,kind,2,plantTime,true);
  ctx.restore();
}
