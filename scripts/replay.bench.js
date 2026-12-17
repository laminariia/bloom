// Benchmark the exact worker and options from the app. Reference points are
// model outputs, not human labels. Never attach the test hook to a real camera.
window.benchmark = async () => {
  const stats = [];
  const quant = (a, p) => a.length ? +a.sort((x, y) => x - y)[Math.ceil(p*a.length)-1].toFixed(2) : null;
  for (const [model, clip, json, step] of [
    ["hand", "asl_hand.25fps.mp4", "asl_hand.full.json", 5],
    ["pose", "pose_squats.mp4", "pose_squats.full.json", 1],
  ]) {
    const v = await loadVideo(clip);
    const ref = await (await fetch("/fixtures/" + json)).json();
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d");
    const config = engines[model];
    for (const mode of window.compare ? ["CPU", "GPU"] : ["normal", "dim", "small", "covered"]) {
      if (window.compare) config.options.baseOptions.delegate = mode;
      const worker = new NativeWorker("./vision.worker.js");
      const send = (data, transfer = []) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("worker timeout")), 45000);
        worker.onerror = reject;
        worker.onmessage = ({data}) => {
          clearTimeout(timer);
          if (data.error) reject(Error(data.error));
          else resolve(data.landmarks);
        };
        worker.postMessage(data, transfer);
      });
      const costs = [], errors = [];
      let found = 0;
      try {
        await send(config);
        const factor = (mode === "small" ? 288 : 480) / v.videoHeight;
        const w = v.videoWidth * factor, h = v.videoHeight * factor;
        const x = (640-w)/2, y = (480-h)/2;
        for (let i = 0; i < ref.length; i += step) {
          await seek(v, (i+.1)*v.duration/ref.length);
          context.fillStyle = "#333";
          context.fillRect(0,0,640,480);
          context.filter = mode === "dim" ? "brightness(35%)" : "none";
          context.drawImage(v,x,y,w,h);
          context.filter = "none";
          if (mode === "covered") context.fillRect(x,y+h*.18,w,h*.54);
          const t = performance.now();
          const bitmap = await createImageBitmap(canvas);
          const points = await send({bitmap,t: 200+i/step*200}, [bitmap]);
          costs.push(performance.now()-t);
          if (!points) continue;
          found++;
          for (const [k, point] of points.entries()) {
            if (model === "pose" && (k<11 || k>16)) continue;
            const [rx,ry] = ref[i][k];
            errors.push(Math.hypot(point.x*640-(x+rx*factor), point.y*480-(y+ry*factor)));
          }
        }
      } finally {
        worker.terminate();
      }
      const row = {model, mode, found, total:costs.length,
        ms50:quant(costs,.5), ms95:quant(costs,.95), px50:quant(errors,.5), px95:quant(errors,.95)};
      if ((mode === "normal" || window.compare) && (found < costs.length*.85 || row.px50 > 20)) throw Error(JSON.stringify(row));
      stats.push(row);
    }
  }
  return stats;
};
window.benchmark();
