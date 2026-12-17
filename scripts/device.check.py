"""Opt in to one short local webcam check. No screenshots, trace, recording or raw landmarks."""
import os
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

url = os.getenv("BLOOM_URL", "http://127.0.0.1:3178/bloom").rstrip("/")
parts = urlsplit(url)
if sys.argv[1:] != ["--camera"] or parts.hostname != "127.0.0.1" or parts.scheme != "http":
    sys.exit("Explicit --camera and a local 127.0.0.1 Bloom preview required.")
origin = "http://" + parts.netloc

PROBE = """
window.counts = {frames:0, ready:0, hand:0, pose:0, handVisible:0, poseVisible:0, error:null};
window.Worker = class extends Worker {
  constructor(...args) {
    super(...args);
    this.addEventListener("message", ({data}) => {
      if (data.ready) counts.ready++;
      if (!("landmarks" in data)) return;
      counts[this.model]++;
      if (data.landmarks) counts[this.model+'Visible']++;
    });
  }
  postMessage(data, ...args) {
    if (data.model) this.model = data.model;
    super.postMessage(data,...args);
  }
};
const media = navigator.mediaDevices;
const start = media.getUserMedia.bind(media);
window.stopProbe = () => window.probe?.getTracks().forEach(track=>track.stop());
media.getUserMedia = async constraints => {
  try {
    if (window.probe || constraints.audio) throw Error();
    window.probe = await start(constraints);
    setTimeout(stopProbe, 7000);
    const timer = setInterval(() => {
      if (!window.probe.active) return clearInterval(timer);
      for (const video of document.querySelectorAll("video")) {
        counts.frames = Math.max(counts.frames, video.getVideoPlaybackQuality().totalVideoFrames);
      }
    },100);
    return window.probe;
  } catch (error) {
    counts.error = error.name;
    throw error;
  }
};
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True, args=["--disable-background-networking"])
    ctx = browser.new_context(service_workers="block")
    ctx.grant_permissions(["camera"], origin=origin)
    ctx.route("**/*", lambda r: r.continue_() if r.request.method == "GET" and r.request.url.startswith(url+"/") else r.abort())
    ctx.add_init_script(PROBE)
    page = ctx.new_page()
    try:
        page.goto(url+"/",timeout=25000)
        def press(label):
            page.get_by_role("button",name=label,exact=True).first.click(timeout=3000)
        press("Жесты")
        press("Включить и попробовать")
        page.wait_for_function("counts.error || window.probe",timeout=6500)
        if not page.evaluate("counts.error"):
            page.evaluate("""async () => {
              const began = performance.now();
              while (counts.hand < 6 && performance.now()-began < 3000)
                await new Promise(resolve=>setTimeout(resolve,60));
            }""")
            if page.evaluate("counts.hand > 0"):
                press("Курсор")
            page.wait_for_timeout(2750)
            press("Назад без камеры")
            page.wait_for_timeout(200)
        print(page.evaluate("({...counts,stopped:window.probe?.getTracks().every(t=>t.readyState==='ended')})"))
    finally:
        try:
            page.evaluate("window.stopProbe?.()")
        finally:
            ctx.close()
            browser.close()
