"""Replays a blank 640x480 canvas on a virtual 30 Hz timeline, without a camera."""
from playwright.sync_api import sync_playwright
from pathlib import Path

JS = """
async () => {
  const {FilesetResolver, PoseLandmarker, HandLandmarker} = await import('/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks('/wasm');
  const c=document.createElement('canvas'); c.width=640; c.height=480;
  const ctx=c.getContext('2d');
  const rows=[];
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
  for (const [Task,name] of [[PoseLandmarker,'pose_landmarker_lite'],[HandLandmarker,'hand_landmarker']]) {
    const options=name.startsWith("pose") ? {numPoses:1} : {numHands:1, minHandDetectionConfidence:.65,minHandPresenceConfidence:.65,minTrackingConfidence:.6};
    const lm=await Task.createFromOptions(files,{...options,baseOptions:{modelAssetPath:'/'+name+'.task',delegate:'GPU'},runningMode:'VIDEO'});
    for (const adaptive of (name.startsWith('pose') ? [false,true] : [true])) {
      for(let i=0;i<5;i++){await frame(); lm.detectForVideo(c,performance.now());}
      let t=await frame(), t0=t, last=-1, next=0, avg=0, detected=0;
      const times=[];
      while(t-t0<4000) {
        const n=Math.floor((t-t0)*.03);
        if (n!==last && t>=next){
          ctx.fillStyle=n%2 ? '#416b57':'#426b57'; ctx.fillRect(0,0,640,480);
          const start=performance.now();
          const result=lm.detectForVideo(c,t);
          const cost=performance.now()-start;
          if(result.landmarks.length)detected++;
          times.push(cost);
          avg=avg ? avg*.8+cost*.2 : cost;
          if(adaptive)next=t+Math.max(name.startsWith('pose')?50:65,Math.min(230,avg*2.4));
          last=n;
        }
        t=await frame();
      }
      times.sort((a,b)=>a-b);
      const q=p=>+times[Math.ceil(times.length*p)-1]?.toFixed(2);
      rows.push({name,adaptive,seconds:+((t-t0)/1000).toFixed(2),processed:times.length,unusedSlots:120-times.length,hz:+(times.length*1000/(t-t0)).toFixed(2),p50:q(.5),p95:q(.95),detected});
    }
    lm.close();
  }
  return rows;
}
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",headless=True,args=["--disable-background-networking"])
    page=browser.new_page()
    files={p.name:p for p in Path("public/mediapipe").glob("**/*") if p.is_file()}
    files["vision_bundle.mjs"]=Path("node_modules/@mediapipe/tasks-vision/vision_bundle.mjs")
    def serve(route):
        url=route.request.url
        key=url.split("/")[-1]
        if not url.startswith("http://127.0.0.1:3178/"):
            route.abort()
        elif not key:
            route.fulfill(content_type="text/html",body="<title>Local benchmark</title>")
        elif key in files:
            mime={".mjs":"text/javascript",".js":"text/javascript",".wasm":"application/wasm"}
            route.fulfill(path=str(files[key]),content_type=mime.get(files[key].suffix,"application/octet-stream"))
        else:
            route.fulfill(status=404)
    page.route("**/*",serve)
    page.goto("http://127.0.0.1:3178/")
    print("Chrome",browser.version)
    print(page.evaluate(JS))
    browser.close()
