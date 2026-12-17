"""Paired stress test of Bloom's real CPU worker. No camera, user images or app writes.
Run from repository root: python scripts/vision-contrast.check.py [--full]
The optional 9.4 MB Pose Full and public TFJS fixtures live only in .bloom-cache.
"""
import argparse
from functools import partial
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from urllib.request import urlopen

from playwright.sync_api import sync_playwright
from fixtures import FILES, ROOT, REV

def checked(path, digest, urls):
    if path.is_file() and sha256(path.read_bytes()).hexdigest() == digest:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    for url in urls:
        try:
            with urlopen(url, timeout=40) as r:
                data = r.read()
            if sha256(data).hexdigest() != digest:
                raise ValueError(f"SHA-256 mismatch: {path.name}")
            path.write_bytes(data)
            return path
        except Exception:
            if url == urls[-1]:
                raise

class Handler(BaseHTTPRequestHandler):
    def __init__(self, *args, assets, **kwargs):
        self.assets = assets
        super().__init__(*args, **kwargs)

    def do_GET(self):
        key = urlsplit(self.path).path
        if key == "/":
            buf, kind = b'<!doctype html><meta charset=utf-8><title>Bloom QA</title>', "text/html"
        elif key in self.assets:
            path = self.assets[key]
            buf = path.read_bytes()
            kind = mimetypes.guess_type(str(path))[0] or "application/octet-stream"
            if key.endswith(".js"):
                kind = "text/javascript"
            if key.endswith(".wasm"):
                kind = "application/wasm"
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(buf)))
        self.end_headers()
        self.wfile.write(buf)

    def log_message(self, *args):
        pass

RUN = """async ([modelName, mode]) => {
  const hand = modelName === 'hand';
  const clip = hand ? 'asl_hand.25fps.mp4' : 'pose_squats.mp4';
  const refFile = hand ? 'asl_hand.full.json' : 'pose_squats.full.json';
  const v = document.createElement('video');
  const url = URL.createObjectURL(await (await fetch('/fixture/'+clip)).blob());
  v.muted = true; const loaded = new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=rej}); v.src=url; await loaded;
  const ref = await (await fetch('/fixture/'+refFile)).json();
  const M = hand ? 'hand_landmarker' : 'pose_landmarker_'+modelName;
  const bytes = new Uint8Array(await (await fetch('/models/'+M+'.task')).arrayBuffer());
  const c = document.createElement('canvas'); c.width=640;c.height=480;
  const ctx=c.getContext('2d');
  const factor=480/v.videoHeight,w=v.videoWidth*factor,x=(640-w)/2;
  const worker=new Worker('/vision.worker.js');
  const send=(data, transfer=[])=>new Promise((res,rej)=>{
    const timer=setTimeout(()=>rej(Error('Worker timeout')),45000);
    worker.onerror=e=>{clearTimeout(timer);rej(Error(e.message))};
    worker.onmessage=({data:r})=>{clearTimeout(timer); if(r.error)rej(Error(r.error));else res(r.landmarks)};
    worker.postMessage(data,transfer);
  });
  const model=hand?'hand':'pose';
  let found=0, costs=[],errors=[];
  try{
    await send({model,options:{baseOptions:{modelAssetBuffer:bytes,delegate:'CPU'},runningMode:'VIDEO',
      ...(hand?{numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55}:{numPoses:1,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5}),minTrackingConfidence:.5}});
    for(let n=0;n<24;n++){
      const idx=Math.floor(n*(ref.length-1)/23);
      const seek=new Promise((res,rej)=>{v.onseeked=res;v.onerror=rej});v.currentTime=(idx+.1)*v.duration/ref.length;await seek;
      ctx.fillStyle='#333';ctx.fillRect(0,0,640,480);ctx.drawImage(v,x,0,w,480);
      if(mode==='wash90'){ctx.fillStyle='rgba(255,255,255,.90)';ctx.fillRect(0,0,640,480)}
      if(mode==='cover'){ctx.fillStyle='#eee';ctx.fillRect(x,480*.18,w,480*.54)}
      const t=performance.now(),bitmap=await createImageBitmap(c);
      const pts=await send({bitmap,t:100+v.currentTime*1000},[bitmap]); costs.push(performance.now()-t);
      if(!pts)continue;
      found++;
      for(let k=hand?0:11;k<=(hand?20:16);k++){
        const [rx,ry]=ref[idx][k];
        errors.push(Math.hypot(pts[k].x*640-(x+rx*factor),pts[k].y*480-ry*factor));
      }
    }
    function percentile(a,q){if(!a.length)return null;return +a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*q)-1].toFixed(1)}
    return {model:modelName,mode,found,total:costs.length,ms95:percentile(costs,.95),pseudoPx95:percentile(errors,.95)};
  }finally{worker.terminate();v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--full", action="store_true")
    opts = ap.parse_args()
    pub = Path("public")
    base = pub / "mediapipe"
    assets = {"/vision.worker.js": pub / "vision.worker.js"}
    for path in [base / "vision_bundle.js", *sorted((base / "wasm").glob("vision_*"))]:
        assets["/" + path.relative_to(pub).as_posix()] = path
    for name in ["hand_landmarker.task", "pose_landmarker_lite.task"]:
        assets["/models/" + name] = base / name
    models = ["lite", "hand"]
    if opts.full:
        name = "pose_landmarker_full.task"
        assets["/models/" + name] = checked(Path(".bloom-cache/models") / name,
            "4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad", [
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/" + name,
            "https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/" + name])
        models.append("full")
    for folder, names in [("hand-pose-detection", ["asl_hand.25fps.mp4", "asl_hand.full.json"]),
                          ("pose-detection", ["pose_squats.mp4", "pose_squats.full.json"])]:
        for name in names:
            assets["/fixture/" + name] = checked(ROOT / name, FILES[name],
              [f"https://raw.githubusercontent.com/tensorflow/tfjs-models/{REV}/{folder}/test_data/{name}"])
    assert all(p.is_file() for p in assets.values()), "Prepare npm models and WASM first"
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, assets=assets)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        try:
            with sync_playwright() as pw:
                b = pw.chromium.launch(channel="chrome", args=["--disable-background-networking"])
                page = b.new_page()
                page.context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
                page.goto(origin)
                print("Chrome", b.version, flush=True)
                rows=[]
                for mode in ["normal", "wash90", "cover"]:
                    for model in models:
                        row = page.evaluate(RUN, [model, mode])
                        rows.append(row)
                        print(json.dumps(row), flush=True)
                assert all(r["found"] > 0 for r in rows if r["mode"] == "normal"), "invalid baseline"
                b.close()
        finally:
            server.shutdown()

if __name__ == "__main__":
    main()
