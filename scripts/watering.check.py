"""Play the watering exercise with synthetic landmarks, inspecting actual Canvas draw calls."""
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("BLOOM_URL", "http://127.0.0.1:3183/bloom").rstrip("/")
origin = urlsplit(BASE)
assert origin.scheme == "http" and origin.hostname in ("127.0.0.1", "localhost")
PROBE = """
window.waterFrames = [];
let soil = [], water = [];
const proto = CanvasRenderingContext2D.prototype;
const clear = proto.clearRect, move = proto.moveTo, arc = proto.arc;
proto.clearRect = function(...args) {
  if (water.length && soil.length) waterFrames.push({water, soil});
  soil = []; water = [];
  return clear.apply(this, args);
};
proto.moveTo = function(x,y) {
  if (['#6b4a35','#8e6a4e'].includes(this.strokeStyle)) {
    const p = this.getTransform().transformPoint(new DOMPoint(x,y));
    soil.push([p.x / devicePixelRatio, p.y / devicePixelRatio]);
  }
  return move.call(this,x,y);
};
proto.arc = function(x,y,...args) {
  if (this.fillStyle === '#3d7fc4') water.push([x,y]);
  return arc.call(this,x,y,...args);
};
navigator.mediaDevices.getUserMedia = async () => { throw Error('No camera in overlay test'); };
"""
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for w, arm in [(1366, "Левая"), (375, "Правая")]:
        page = browser.new_page(viewport={"width":w, "height":840}, service_workers="block")
        page.route("**/*", lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin.netloc else route.abort())
        page.add_init_script(PROBE)
        page.goto(BASE + "/session/?test=1")
        page.get_by_role("button", name=f"{arm} рука").click()
        page.get_by_role("button", name="Короткая разминка").click()
        page.get_by_role("button", name="Пропустить", exact=True).click()
        page.get_by_role("button", name="Измерить покой").click()
        page.get_by_role("heading", name="Комфортный предел").wait_for()
        slider = page.locator("#test-amount")
        slider.fill("80")
        page.get_by_role("button", name="Остановить отсчёт").click()
        page.wait_for_timeout(5200)
        page.get_by_role("button", name="Начать упражнение").click()
        expect(page.get_by_role("heading", name="Полейте грядку")).to_be_visible()
        slider.fill("64")
        page.wait_for_function("waterFrames.length >= 20")
        stats = page.evaluate("""() => {
            const frames = waterFrames;
            let landings = 0, outside = 0;
            for (const {soil, water} of frames) {
              const lo = Math.min(...soil.map(([x])=>x)), hi = Math.max(...soil.map(([x])=>x));
              const top = Math.min(...soil.map(([,y])=>y)), bottom = Math.max(...soil.map(([,y])=>y));
              for (const [x,y] of water) if (y >= top - 1 && y <= bottom + 4) {
                ++landings;
                if (x < lo || x > hi) ++outside;
              }
            }
            return {landings, outside};
        }""")
        assert stats["landings"] >= 5 and stats["outside"] == 0, stats
        print(f"Watering: {w}px, {arm}, {stats}")
        page.close()
    browser.close()
