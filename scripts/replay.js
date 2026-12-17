// Installed by Playwright in a fresh test context only. Use real models and UI.
window.results = [];
window.failures = [];
window.streams = [];
window.input = "blank";
window.engines = {};
window.NativeWorker = Worker;
window.Worker = class extends Worker {
  constructor(...args) {
    super(...args);
    this.addEventListener("message", ({data}) => {
      if (data.error) failures.push(data.error);
      if ("landmarks" in data)
        results.push({model: this.model, delegate: this.delegate, source: this.source, t: this.t, cost: performance.now() - this.t, points: data.landmarks});
    });
  }
  postMessage(data, ...args) {
    if (data.model) {
      this.model = data.model;
      this.delegate = data.options.baseOptions.delegate;
      engines[data.model] = data;
    }
    this.source = input;
    this.t = data.t;
    super.postMessage(data, ...args);
  }
};

const c = document.createElement("canvas");
c.width = 640;
c.height = 480;
const ctx = c.getContext("2d");
const frames = {};
async function loadVideo(name) {
  const video = document.createElement("video");
  video.muted = true;
  video.src = URL.createObjectURL(await (await fetch("/fixtures/" + name)).blob());
  await new Promise((res, rej) => { video.onloadeddata = res; video.onerror = rej; });
  return video;
}
async function seek(video, seconds) {
  await new Promise((res, rej) => {
    video.onseeked = res;
    video.onerror = rej;
    video.currentTime = seconds;
  });
}
window.loadVideo = loadVideo;
window.seek = seek;
window.prepare = async () => {
  const img = new Image();
  img.src = "/fixtures/hands.jpg";
  await img.decode();
  frames.open = [img, 0, 0, 360, 382, 185, 100, 268, 284];
  frames.two = [img, 0, 65, 640, 340];
  const gestures = new Image();
  gestures.src = "/fixtures/gestures.png";
  await gestures.decode();
  frames.palm = [gestures,825,494,300,300,160,75,320,320];
  frames.pinch = [gestures,185,494,300,300,200,75,320,320];
  const hand = await loadVideo("asl_hand.25fps.mp4");
  await seek(hand, .08);
  frames.closed = [await createImageBitmap(hand), 0, 220, 620, 600, 69, 0, 502, 486];
  const body = await loadVideo("pose_1.mp4");
  for (const [key,t] of [["rest",.72], ["lift",.99], ["up",1.20]]) {
    await seek(body,t);
    frames[key] = [await createImageBitmap(body), 110, 130, 360, 270, 0, 0, 640, 480];
  }
};
function paint() {
  ctx.fillStyle = "#34473a";
  ctx.fillRect(0,0,640,480);
  if (frames[input]) ctx.drawImage(...frames[input]);
}
window.show = name => { window.input = name; paint(); };
navigator.mediaDevices.getUserMedia = async () => {
  paint();
  const stream = c.captureStream(30);
  streams.push(stream);
  const timer = setInterval(() => stream.active ? paint() : clearInterval(timer), 33);
  return stream;
};
