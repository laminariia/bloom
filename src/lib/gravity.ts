// Lens only the terrain. Buttons, text and the other plants remain stationary.
export function gravity(ctx: CanvasRenderingContext2D, source: ImageData, cols: number, stages: string) {
  const unit = source.width/(cols*80+20);
  const background = new Uint32Array(source.data.buffer);
  const wells: {
    x:number; y:number; soil:number; left:number; top:number; scale:number;
    patch:ImageData; output:Uint32Array; map:Float32Array;
  }[] = [];
  for (const [index,stage] of [...stages].entries()) {
    if (stage !== "1" && stage !== "2") continue;
    const mature = stage === "2";
    const scale = mature ? 1 : .63;
    const x = (50+index%cols*80)*unit;
    const soil = (72+Math.floor(index/cols)*68)*unit;
    const y = soil-(mature ? index<cols ? 30 : 25 : 17)*unit;
    const radius = Math.round(39*unit*scale);
    const left = x-radius, top = Math.max(index<cols ? 0 : soil-50*unit,y-radius);
    const patch = ctx.createImageData(radius*2,Math.min(soil+18*unit,source.height)-top);
    const output = new Uint32Array(patch.data.buffer);
    // Precompute the radial pull and twist once per change of growth stage.
    const map = new Float32Array(output.length*4);
    for (let n=0;n<output.length;n++) {
      const dx = n%patch.width-radius;
      const dy = Math.floor(n/patch.width)+top-y;
      const r = Math.hypot(dx,dy)/radius;
      const f = Math.max(0,1-r)*Math.min(1,(dy+y-top)/(12*unit));
      const bend = 1.15*f*f;
      const zoom = 1 + 1.55*f*f;
      const u = dx*Math.cos(bend)-dy*Math.sin(bend);
      const v = dy*Math.cos(bend)+dx*Math.sin(bend);
      const i = n*4;
      map[i] = x+u*zoom;
      map[i+1] = y+v*zoom;
      map[i+2] = -v*f*f*.36;
      map[i+3] = u*f*f*.36;
    }
    wells.push({x,y,soil,left,top,patch,output,map,scale});
  }
  if (!wells.length) return;

  function render(t:number) {
    for (const {x,y,soil,left,top,patch,output,map,scale} of wells) {
      const wave = Math.sin(t*1.45);
      for(let n=0;n<output.length;n++) {
        const i=n*4;
        const sx=Math.round(map[i]+map[i+2]*wave);
        const sy=Math.max(0,Math.round(map[i+1]+map[i+3]*wave));
        output[n]=background[sy*source.width+sx];
      }
      ctx.putImageData(patch,left,top);
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(unit*scale,unit*scale);
      const bottom=(soil-y)/(unit*scale);
      // Two streams trace the paths of material lifting off the soil.
      for (const side of [-1,1]) {
        const curl = 3*Math.sin(t*1.45+side);
        ctx.lineCap="round";
        for (let k=0;k<3;k++) {
          const u=side*(25-3*k);
          ctx.beginPath();
          ctx.moveTo(u,bottom+3-k*2);
          ctx.bezierCurveTo(u*1.2+curl,bottom-8,side*8+curl,19,side*14,8);
          ctx.quadraticCurveTo(side*20,1,side*12,-5);
          ctx.lineWidth=k===0 ? .52 : .28;
          ctx.strokeStyle=k===0 ? "#e4b3ffae" : "#c9a3ff80";
          ctx.stroke();
        }
      }
      // Fragments of the furrows spiral upwards, shrinking into the disk.
      for(let i=0;i<24;i++) {
        const f=(t*(.16+i%4*.017)+i*.618)%1;
        const a=i*2.39+f*(4.1+f*2.6);
        const r=31-17*f;
        const px=Math.cos(a)*r, py=bottom*(1-f)+Math.sin(a)*(7-f*3);
        const size=(2.35-1.5*f)*(i%3===0 ? 1.45 : .7);
        ctx.globalAlpha=Math.min(1,f*10,(1-f)*8);
        ctx.strokeStyle=i%2 ? "#dfbaff99":"#ffb468aa";
        ctx.lineWidth=.39;
        ctx.beginPath();
        ctx.moveTo(px,py);
        ctx.lineTo(Math.cos(a-.115)*r, py+1.8);
        ctx.stroke();
        ctx.fillStyle=i%3 === 0 ? "#412264" : "#ffc876";
        ctx.fillRect(px-size/2,py-size/2,size,size);
        ctx.fillStyle="#aa68ed";
        if (i%3===0) ctx.fillRect(px+size*.24,py-size/2,size*.3,size);
        ctx.fillStyle=i%3 === 0 ? "#dfbeff":"#fff3d7";
        ctx.fillRect(px-size/2,py-size/2,size,size*.32);
      }
      ctx.restore();
    }
  }
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame=0, last=-100, visible=true;
  function update(now:number) {
    if (now-last>=65) { render(now/1000); last=now; }
    if (visible && !motion.matches) frame=requestAnimationFrame(update);
  }
  const restart=()=>{
    cancelAnimationFrame(frame);
    if (motion.matches) render(0);
    else if (visible) { last=-100; update(performance.now()); }
  };
  const observer=new IntersectionObserver(([item])=>{ visible=item.isIntersecting; restart(); });
  observer.observe(ctx.canvas);
  motion.addEventListener("change",restart);
  restart();
  return ()=>{
    cancelAnimationFrame(frame);
    observer.disconnect();
    motion.removeEventListener("change",restart);
  };
}
