"""Exercise the deployed app in Chrome with a controlled, non-personal video source."""
from collections import Counter
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from fixtures import prepare, ROOT, FILES

BASE = os.getenv("BLOOM_URL", "http://127.0.0.1:3178/bloom").rstrip("/")
ORIGIN = "http://" + urlsplit(BASE).netloc
assert urlsplit(BASE).hostname in ("127.0.0.1", "localhost") and BASE.startswith(ORIGIN)
OUT = ROOT.parent
TIMEOUT = 25000

def run(browser, test):
    ctx = browser.new_context(viewport={"width": 1366, "height": 840})
    ctx.add_init_script(path="scripts/replay.js")
    errors = []
    def route(r):
        url = r.request.url
        name = url.split("/")[-1]
        if url == ORIGIN + "/fixtures/" + name and name in FILES:
            r.fulfill(path=str(ROOT/name))
        elif url.startswith(ORIGIN + "/"):
            r.continue_()
        else:
            if url.startswith("https://odml.pa.googleapis.com/v1/log"):
                print("Blocked MediaPipe telemetry")
            else:
                errors.append(url)
            r.abort()
    ctx.route("**/*", route)
    p = ctx.new_page()
    p.set_default_timeout(TIMEOUT)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda e: print(e.text[:220]) if e.text.startswith("Bloom") else None)
    def press(name):
        p.get_by_role("button",name=name,exact=True).first.click()
    def show(name, ms=0):
        p.evaluate("x => show(x)",name)
        if ms: p.wait_for_timeout(ms)
    try:
        p.goto(BASE + ("/session/" if test in ("pose","retry","fallback") else "/garden/"))
        p.evaluate("prepare()")
        if test in ("pose", "retry", "fallback"):
            if test == "retry":
                p.route("**/pose_landmarker_lite.task",lambda r:r.fulfill(status=404), times=1)
            if test == "fallback":
                p.evaluate("window.Worker = undefined")
            show("rest")
            press("Включить камеру")
            press("Правая рука")
            if test == "retry":
                p.get_by_role("alert").filter(has_text="модель").wait_for()
                press("Повторить распознавание")
            p.get_by_text("Рука видна",exact=True).wait_for()
            p.screenshot(path=OUT/"pose.png")
            show("blank",750)
            p.get_by_text("Руку не видно",exact=True).wait_for()
            show("rest")
            short = p.get_by_role("button",name="Короткая разминка",exact=False)
            short.wait_for()
            if test == "pose":
                short.click()
                press("Пропустить задание")
                p.get_by_text("Рука в сторону",exact=True).wait_for(timeout=30000)
                show("up")
                counter = p.get_by_role("progressbar", name="Сделано движений")
                counter.wait_for()
                show("rest",1200)
                show("up",800)
                show("blank",650)
                show("up",2100)
                expect(counter).to_have_attribute("aria-valuenow","0")
                show("rest",1200)
                show("lift",450)
                show("up",950)
                p.screenshot(path=OUT/"watering.png")
                expect(counter).to_have_attribute("aria-valuenow","1")
                press("Пауза")
                show("rest",800)
                show("up",2100)
                expect(counter).to_have_attribute("aria-valuenow","1")
                press("Продолжить")
                show("rest",1100)
                show("up",2500)
                expect(counter).to_have_attribute("aria-valuenow","2")
            press("Завершить занятие")
        else:
            press("Жесты")
            pinch = test == "pinch"
            opened, closed = ("palm","pinch") if pinch else ("open","closed")
            press("Щипок" if pinch else "Ладонь")
            press("Включить и попробовать")
            expect(p.get_by_role("button",name="Готово")).to_be_enabled(timeout=TIMEOUT)
            p.wait_for_function("results.length > 0")
            show(opened,1100)
            # Let the automatic accelerator warm up if the first frames are slow.
            if test in ("hand","pinch"):
                p.wait_for_function("""() => {
                  const last=results.slice(-8);
                  return last.length === 8 && last.every(r=>r.points) &&
                    last.reduce((sum,r)=>sum+r.cost,0)/last.length < 135;
                }""",timeout=42000)
            p.screenshot(path=OUT/(test+".png"))
            if test in ("bench", "compare"):
                p.evaluate("val => window.compare = val",test == "compare")
                press("Курсор")
                p.wait_for_function("!!engines.pose")
                press("Назад без камеры")
                stats = p.evaluate(Path("scripts/replay.bench.js").read_text(encoding="utf8"))
                print(json.dumps(stats,ensure_ascii=False,indent=2))
                (OUT/(test+".json")).write_text(json.dumps(stats,indent=2))
                return
            def squeeze(n):
                # Follow the feedback visible to a user. Fixed-rate and jitter
                # cases are tested independently by check:gestures.
                for i in range(n):
                    show(closed)
                    p.get_by_text("Разожмите пальцы",exact=True).last.wait_for(timeout=4000)
                    show(opened)
                    p.get_by_text(f"Сжатий: {i+1} · ждём",exact=True).last.wait_for(timeout=2200)
                p.wait_for_timeout(1400)
            show("two")
            p.wait_for_function("""() => results.length >= 3 &&
                results.slice(-3).every(r=>r.source==='two' && !r.points)""",timeout=4500)
            show(opened)
            p.wait_for_function("""() => {
              const last = results.slice(-30);
              return last.length === 30 && last.every(r=>r.points && r.delegate ===
                engines[r.model].options.baseOptions.delegate && r.cost < 220);
            }""",timeout=42000)
            squeeze(1)
            p.get_by_text("Одно сжатие · переход").wait_for(timeout=2500)
            squeeze(2)
            p.get_by_text("Два сжатия · нажатие").wait_for(timeout=2500)
            press("Готово")
            p.wait_for_timeout(900)
            assert p.evaluate('document.activeElement.hasAttribute("data-first")')
            squeeze(2)
            p.get_by_role("button",name="Правая рука").wait_for(timeout=3000)
            press("Выключить камеру")
        p.wait_for_function("streams.length === 1 && !streams[0].active")
        if test == "pose":
            p.wait_for_url(BASE+"/")
            session = p.evaluate("JSON.parse(localStorage.getItem('bloom.garden.v1')).sessions.at(-1)")
            assert session["reps"] == 2 and session["arm"] == "right" and not session["test"]
        if test != "fallback":
            assert p.evaluate("results.some(r=>r.points)")
        assert not errors and not p.evaluate("failures"), (errors,p.evaluate("failures"))
        print(test, "OK")
    except Exception:
        print(p.locator("body").inner_text()[-850:],errors,p.evaluate("failures"))
        p.screenshot(path=OUT/(test+"-failed.png"))
        raise
    finally:
        data = p.evaluate("results")
        print(test,Counter((r["source"],len(r["points"] or [])) for r in data))
        if data:
            times = sorted(r["cost"] for r in data)
            print("Result latency p50/p95 (ms)",round(times[len(times)//2],1),round(times[int(.95*len(times))],1))
            (OUT/(test+"-frames.json")).write_text(json.dumps(data))
        ctx.close()

if __name__ == "__main__":
    prepare()
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(channel="chrome",headless=True,
            args=["--use-fake-device-for-media-stream","--disable-background-networking"])
        print("Chrome",chrome.version)
        for case in sys.argv[1:] or ["pose","hand","pinch","retry","fallback","bench"]:
            run(chrome,case)
        chrome.close()
