"""Synthetic pose through the ordinary camera workflow. No webcam, outside requests or patient data."""
import json
import os
import re
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("BLOOM_URL", "http://127.0.0.1:3184/bloom").rstrip("/")
origin = urlsplit(BASE)
assert origin.scheme == "http" and origin.hostname in ("localhost", "127.0.0.1")
poses = json.loads(subprocess.check_output(
    ["node", "--no-warnings", "--input-type=module", "-e", """
      import {syntheticPose} from './src/services/movementAnalyzer.ts';
      console.log(JSON.stringify(Object.fromEntries(
        ['handToMouth','abduction'].map(move => [move,
          [0, 0.75, 0.8].map(amount => syntheticPose(move, 'left', amount))])
      )));
    """], encoding="utf-8"
))
# Serve a fake pose provider in this isolated context only. If the export no longer contains
# this initialization shape, fail loudly rather than silently exercising the real camera.
PROVIDER = re.compile(r'\b([\w$]+)\?\?=([\w$]+)\("GPU"\)\.catch\(\(\)=>\2\("CPU"\)\)')
HARNESS = """
window.__bloomFixture = {
  poses: __POSES__, move: "handToMouth", sample: 0, initialized: 0, streams: 0,
  detector() { this.initialized++; return Promise.resolve({detectForVideo: () =>
    ({landmarks: [this.poses[this.move][this.sample]]})}); }
};
Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
  value: async ({video, audio}) => {
    if (!video || audio) throw Error("Unexpected media request");
    window.__bloomFixture.streams++;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext("2d");
    let count = 0;
    const frame = () => { ctx.fillStyle = ++count % 2 ? "#abc" : "#cba"; ctx.fillRect(0, 0, 320, 320); };
    frame();
    const stream = canvas.captureStream(30);
    const interval = setInterval(frame, 30);
    for (const track of stream.getTracks()) {
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(interval); stop(); };
    }
    return stream;
  }
});
""".replace("__POSES__", json.dumps(poses))
JOURNAL = "() => JSON.parse(localStorage.getItem('bloom.garden.v1') || '{}').journal?.entries || []"


def check(page):
    blocked, replaced = [], []

    def local_only(route):
        url = urlsplit(route.request.url)
        if (url.scheme, url.netloc) != (origin.scheme, origin.netloc):
            blocked.append(url.hostname)
            route.abort()
        elif "/_next/static/chunks/" in url.path and url.path.endswith(".js"):
            response = route.fetch()
            body = response.text()
            if "pose_landmarker_lite.task" not in body:
                route.fulfill(response=response)
                return
            body, n = PROVIDER.subn(r'\1??=window.__bloomFixture.detector()', body)
            assert n == 1, "Synthetic pose provider was not installed exactly once"
            replaced.append(url.path)
            route.fulfill(response=response, body=body)
        else:
            route.continue_()

    def sample(value, move=None):
        page.evaluate("""([sample, move]) => {
          if (move) __bloomFixture.move = move;
          __bloomFixture.sample = sample;
        }""", [value, move])

    def calibrate(move, automatic=False):
        sample(0, move)
        start = page.get_by_role("button", name="Измерить покой")
        if automatic:
            expect(page.get_by_text("Замер покоя через 5 с")).to_be_visible()
            expect(page.get_by_role("heading", name="Рука в покое")).to_be_visible(timeout=8000)
            expect(start).to_have_count(0)
        else:
            start.click()
        expect(page.get_by_role("heading", name="Комфортный предел")).to_be_visible(timeout=10000)
        expect(page.get_by_role("button", name="Измерить движение")).to_have_count(0)
        page.wait_for_timeout(1800)
        expect(page.get_by_role("progressbar", name="Подтверждение положения")).to_have_attribute("aria-valuenow", "0")
        sample(2)
        page.get_by_text("Положение записано.", exact=False).wait_for()
        sample(0)
        expect(page.get_by_text("Начало через 5 с", exact=False)).to_be_visible()
        expect(page.get_by_role("button", name="Пауза", exact=True)).to_be_visible(timeout=8500)
        page.wait_for_timeout(500)

    def rep(number, last=False):
        sample(1)
        if last:
            expect(page.get_by_role("dialog", name="Готово:", exact=False)).to_be_visible(timeout=6500)
        else:
            expect(page.get_by_role("progressbar", name="Сделано движений")).to_have_attribute("aria-valuenow", str(number), timeout=6500)
        sample(0)
        if not last:
            page.wait_for_timeout(550)

    def enter():
        page.goto(BASE + "/session/")
        page.get_by_role("button", name="Включить камеру", exact=True).click()
        page.get_by_role("button", name="Левая рука", exact=True).click()
        page.get_by_role("button", name="Короткая разминка", exact=False).click()

    page.add_init_script(HARNESS)
    page.route("**/*", local_only)
    enter()
    assert "?test=1" not in page.url
    assert replaced and page.evaluate("__bloomFixture.streams === 1 && __bloomFixture.initialized === 1")
    calibrate("handToMouth")
    for n in range(1, 5):
        rep(n, last=n == 4)
    calibrate("abduction", automatic=True)
    rep(1)
    page.evaluate("""() => {
      window.__bloomTestHidden = true;
      Object.defineProperty(document, "hidden", {configurable: true, get: () => __bloomTestHidden});
      document.dispatchEvent(new Event("visibilitychange"));
    }""")
    resume = page.get_by_role("button", name="Продолжить", exact=True)
    expect(resume).to_be_visible()
    assert len(page.evaluate(JOURNAL)) == 1
    page.evaluate("""() => {
      window.__bloomTestHidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
    }""")
    resume.click()
    expect(page.get_by_role("progressbar", name="Сделано движений")).to_have_attribute("aria-valuenow", "1")
    page.get_by_role("button", name="Завершить занятие", exact=True).click()
    expect(page.get_by_role("heading", name="Следы в саду")).to_be_visible()
    page.reload()
    rows = page.evaluate(JOURNAL)
    assert [(e["action"], e["outcome"], e["arm"], e["reps"]) for e in rows] == [
        ("drink", "completed", "left", 4), ("water", "stopped", "left", 1)]
    assert all(e["source"] == "camera" and e["max"] >= e["targetHigh"] > e["rest"] for e in rows)

    # Closing/reloading an in-flight attempt currently leaves no row; do not imply zero effort.
    enter()
    calibrate("handToMouth")
    rep(1)
    page.reload()
    assert page.evaluate(JOURNAL) == rows
    assert not blocked, blocked
    print("Ordinary exercise path: completed and explicitly stopped attempts persist; reload leaves in-flight effort unrecorded")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    context = browser.new_context(viewport={"width": 1366, "height": 840}, service_workers="block")
    check(context.new_page())
    context.close()
    browser.close()
