import type { FarmCropId } from "@/services/farm";

/** The scenery is painted once per open cinematic/size. All art is drawn locally. */
type G = CanvasRenderingContext2D;
type Point = [number, number];
const TAU=Math.PI*2;
export const theatres: Record<FarmCropId,[string,string,string,string]> = {
  strawberry:["Ягодная поляна","#123f3c","#419979","#e5de98"],
  starfruit:["Звёздная роща","#133c51","#4d8a72","#ffe093"],
  sunflower:["Солнечная мельница","#542842","#bc6749","#ffcc64"],
  lantern:["Лес фонарей","#19142f","#493164","#ffc985"],
  frost:["Хрустальная оранжерея","#12274d","#366989","#8eecea"],
  orbit:["Обсерватория затмения","#17132b","#38304c","#e6b478"],
};
function poly(g:G,pts:Point[],fill:string) {
  g.fillStyle=fill;g.beginPath();
  pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();
}
function path(g:G,pts:Point[],ink:string,weight=1) {
  g.strokeStyle=ink;g.lineWidth=weight;g.beginPath();
  pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
}
function oval(g:G,x:number,y:number,a:number,b:number,ink:string,weight=1,tilt=0) {
  g.strokeStyle=ink;g.lineWidth=weight;g.beginPath();
  g.ellipse(x,y,a,b,tilt,0,TAU);g.stroke();
}
function star(g:G,x:number,y:number,r:number,ink:string) {
  poly(g,Array.from({length:8},(_,i)=>[x+Math.cos(i*TAU/8)*(i%2?.22:1)*r,y+Math.sin(i*TAU/8)*(i%2?.22:1)*r] as Point),ink);
}
const noise=(i:number)=>{const v=Math.sin(i*31.117+2.9)*61981.13;return v-Math.floor(v);};
function pines(g:G,cols:number,base:number,span:number,color:string) {
  for(let i=0;i<cols;i++){const x=(i+.12*noise(i+5))*1000/(cols-1),h=span*(.36+.64*noise(i));
    poly(g,[[x-h*.28,base],[x-h*.08,base-h*.37],[x-h*.21,base-h*.37],[x,base-h],[x+h*.21,base-h*.37],[x+h*.08,base-h*.37],[x+h*.3,base]],color);
  }
}
function glasshouse(g:G,accent:string) {
  // The ribs and the diamond panes sweep in from both sides without crossing the flower.
  for(const side of [false,true]) {
    g.save();if(side){g.translate(1000,0);g.scale(-1,1);}
    poly(g,[[0,112],[159,16],[214,63],[111,153],[59,302],[25,366],[0,360]],"#538ca51f");
    for(let j=0;j<4;j++){
      const dx=j*53;
      const pts:Point[]=[[dx-91,496],[dx-88,264],[dx-49,139],[42+dx,60],[144+dx,0]];
      path(g,pts,j%2?"#9fe8ef67":"#719ebb58",j%2?2:5);
      path(g,pts.map(([x,y])=>[x+7,y] as Point),"#c7fdff25",1);
    }
    for(let j=0;j<5;j++){
      const x=16+34*j,y=453+noise(j)*33,h=(41+noise(j+8)*78)*(1-j*.095);
      poly(g,[[x-16,y],[x-11,y-h*.55],[x+5,y-h],[x+12,y-h*.38],[x+8,y]],"#4685a0");
      poly(g,[[x-16,y],[x+5,y-h],[x+1,y]],"#91e5ea");
      path(g,[[x+5,y-h],[x+12,y-h*.38],[x+8,y]],accent,2);
    }g.restore();
  }
}
function orrery(g:G,accent:string){
  // Slender brass meridian wheels, constellation plates, hanging plumb lines.
  for(const side of [false,true]) {
    g.save();if(side){g.translate(1000,0);g.scale(-1,1);}
    const x=1,y=346,r=165;
    for(const k of [1,.96,.86,.45])oval(g,x,y,r*k,r*k,accent+"59",k===1?3:1);
    oval(g,x,y,r*.86,r*.24,accent+"70",2,-.51);
    oval(g,x,y,r*.36,r*.94,"#b099d680",1.5,.37);
    for(let j=0;j<64;j++){
      const a=j*TAU/64,k=j%4==0?.91:.956;
      path(g,[[x+r*Math.cos(a),y+r*Math.sin(a)],[x+r*k*Math.cos(a),y+r*k*Math.sin(a)]],accent+"90",j%4==0?2:1);
    }
    g.fillStyle="#33283d";g.fillRect(0,492,60,14);g.fillRect(0,504,92,8);
    path(g,[[86,0],[86,98],[116,122],[128,116],[112,101]],accent+"8c",1);
    path(g,[[30,95],[88,67],[159,77],[189,54],[226,61]],"#b79aca64",1);
    for(const [px,py] of [[30,95],[88,67],[159,77],[189,54],[226,61]])star(g,px,py,4,accent);
    g.restore();
  }
}
function orchard(g:G,kind:FarmCropId,accent:string){
  // Side silhouettes leave the parcel and the plant unobstructed in the centre.
  for(const side of [false,true]){
    g.save();if(side){g.translate(1000,0);g.scale(-1,1);}
    const stalk=kind==="sunflower"?"#703b35":"#18504a";
    for(let i=0;i<3;i++){
      const x=12+i*49,y=478,h=111+noise(i)*113;
      path(g,[[x,y],[x-7,y-h*.52],[x+8,y-h]],stalk,5-i);
      for(let j=0;j<5;j++){
        const px=x+(j%2?1:-1)*(17+noise(i+j)*23),py=y-h+j*17;
        poly(g,[[x,py+13],[px-7,py],[px,py-7],[px+9,py],[x,py+16]],stalk);
      }
      if(kind==="starfruit")star(g,x+8,y-h,8,accent+"cc");
      if(kind==="strawberry")for(let j=0;j<3;j++){g.fillStyle=j%2?"#dc7b64":"#be6660";g.fillRect(x+j*5,y-h+j*9,6,7);}
      if(kind==="sunflower")for(let j=0;j<10;j++){
        const a=j*TAU/10;poly(g,[[x+8+9*Math.cos(a),y-h+9*Math.sin(a)],[x+8+22*Math.cos(a+.16),y-h+22*Math.sin(a+.16)],[x+8+12*Math.cos(a+.5),y-h+12*Math.sin(a+.5)]],accent+"99");
      }
      if(kind==="lantern"){
        const px=x+8,py=y-h;g.fillStyle="#f0b35a";g.fillRect(px-12,py+2,24,3);
        poly(g,[[px-18,py+2],[px-9,py-11],[px+5,py-15],[px+17,py+2]],"#986bba");
      }
    }g.restore();
  }
}
function paint(g:G,kind:FarmCropId){
  const [,sky,horizon,accent]=theatres[kind];
  const bg=g.createLinearGradient(0,0,0,600);
  bg.addColorStop(0,sky);bg.addColorStop(.54,horizon);bg.addColorStop(1,sky);
  g.fillStyle=bg;g.fillRect(0,0,1000,600);
  for(let k=0;k<2;k++) {
    const ridge:Point[]=[[0,600]];
    for(let j=0;j<=27;j++)ridge.push([j*1000/27,392+k*37+23*Math.sin(j*.71+k)+24*noise(j+10*k)]);
    ridge.push([1000,600]);poly(g,ridge,k===0?sky+"70":sky+"b0");
  }
  if(kind==="frost"||kind==="lantern")pines(g,51,488,65,sky+"a8");
  if(kind==="frost")glasshouse(g,accent);
  else if(kind==="orbit")orrery(g,accent);
  else orchard(g,kind,accent);
  for(let j=0;j<110;j++){
    const x=noise(j+.11)*1000,y=noise(j+.41)*330;
    if(j%17===0)star(g,x,y,3+noise(j)*3,accent+"b5");
    else {g.fillStyle=accent+"65";g.fillRect(x,y,1.2,1.3);}
  }
}
// Local lifetime: React releases the canvas on dialog close; do not retain six full-screen surfaces.
export function makeTheatre(kind:FarmCropId){
  const plate=document.createElement("canvas");plate.width=1200;plate.height=720;
  const g=plate.getContext("2d");if(g){g.scale(1.2,1.2);paint(g,kind);}
  return plate;
}
export function showTheatre(ctx:G,plate:HTMLCanvasElement,t:number,appear:number) {
  const {width:w,height:h}=ctx.canvas;
  const approach=Math.max(0,1-Math.min(1,t/appear));
  const zoom=1+approach*.034; // a single slow camera move; zero motion past the title
  ctx.drawImage(plate,(1-zoom)*w/2,(1-zoom)*h/2,w*zoom,h*zoom);
}
