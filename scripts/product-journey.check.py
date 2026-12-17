"""Disposable browser, local export only. No real camera, downloads or user storage."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

BASE = os.environ["BLOOM_URL"].rstrip("/")
origin = urlsplit(BASE)
assert origin.scheme == "http" and origin.hostname in ("localhost", "127.0.0.1")
KEY = "bloom.garden.v1"
# Shape and numeric example from the public main branch's scripts/journal-ui.check.py.
ROW = {"source":"camera","date":"2026-06-10","arm":"left","action":"water","movement":"abduction","unit":"degrees",
       "measurementVersion":1,"rest":10,"max":60,"targetLow":45,"targetHigh":60,"planned":3,
       "reps":3,"outcome":"completed","activeMs":15235,"trackedMs":10733}
SESSION = {"id":"fixture","startedAt":"2026-06-10T16:00:00Z","endedAt":"2026-06-10T16:02:00Z","arm":"left",
           "reps":3,"tasks":["water"],"movements":["abduction"],"scenario":"short","test":False}
CAL = {"movement":"abduction","arm":"left","rest":10,"max":60,"date":SESSION["startedAt"]}
JOURNAL = {"version":1,"entries":[ROW]}
SEED = {"version":1,"arm":"left","tasksCompleted":1,"sessions":[SESSION],"calibrations":{"abduction":CAL},"journal":JOURNAL}
def suite(p):
    browser=p.chromium.launch(channel="chrome")
    ctx=browser.new_context(viewport={"width":1280,"height":800}, reduced_motion="reduce", service_workers="block")
    ctx.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin.netloc else r.abort())
    ctx.add_init_script("Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('test','NotAllowedError')}})")
    pg=ctx.new_page(); errors=[]; pg.on("pageerror",lambda e:errors.append(str(e)))
    def saved(): return pg.evaluate("k=>JSON.parse(localStorage.getItem(k))",KEY)
    pg.goto(BASE+"/garden/"); pg.evaluate("([k,s])=>localStorage.setItem(k,JSON.stringify(s))",[KEY,SEED]); pg.reload()
    pg.get_by_role("button",name="Грядка 1.",exact=False).click()
    pg.get_by_role("button",name="Собрать и продать",exact=False).click()
    assert saved().get("journal")==JOURNAL, "An ordinary garden write discarded the main-version journal"
    pg.goto(BASE+"/progress/"); expect(pg.get_by_role("heading",name="История занятий")).to_be_visible()
    chart=pg.locator('g[tabindex="0"]'); expect(chart).to_have_count(14); chart.nth(11).focus()
    pg.set_viewport_size({"width":400,"height":812}); expect(chart).to_have_count(7); assert not errors,errors
    reset=pg.get_by_role("button",name="Начать сад заново"); before=saved()
    pg.once('dialog',lambda d:d.dismiss()); reset.click(); assert saved()==before
    pg.once('dialog',lambda d:d.accept()); reset.click(); pg.reload(); expect(reset).to_be_visible()
    payload=saved()
    assert payload["journal"]==JOURNAL and payload["sessions"]==[SESSION] and payload["tasksCompleted"]==1
    assert payload["arm"]=="left" and payload["calibrations"]=={"abduction":CAL}
    assert payload["farm"]["coins"]==15 and payload["farm"]["plots"][0]["kind"]=="strawberry"
    pg.get_by_role("link",name="Назад в сад").click(); before=saved()
    pg.get_by_role("link",name="Начать занятие").click(); pg.get_by_role("button",name="Включить камеру",exact=True).click()
    expect(pg.get_by_role("button",name="Попробовать снова")).to_be_visible()
    pg.get_by_role("button",name="Попробовать без камеры").click()
    pg.get_by_role("button",name="Левая рука").click()
    pg.get_by_role("button",name="Мне плохо",exact=False).click()
    pg.get_by_role("alertdialog").get_by_role("button",name="Завершить занятие").click()
    expect(pg.get_by_role("heading",name="Мой сад")).to_be_visible()
    assert saved()==before and not errors,errors
    ctx.close(); browser.close()
    print("OK: main journal survives farm write, scope change, cancelled + confirmed reset, reload; trial and stop isolate practice state.")

def ordinary_calibration(p):
    """UI state machine with a generated stream + known pose; not a detector accuracy test."""
    browser=p.chromium.launch(channel="chrome")
    ctx=browser.new_context(viewport={"width":1100,"height":800},reduced_motion="reduce",service_workers="block")
    ctx.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin.netloc else r.abort())
    ctx.add_init_script("""window.auditAmount = new BroadcastChannel('audit-generated-pose');
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const c=document.createElement('canvas'); c.width=480; c.height=480; const g=c.getContext('2d');
      let n=0; const tick=()=>{g.fillStyle=(n++ % 2)?'#376':'#482';g.fillRect(0,0,480,480)};
      tick(); window.auditTimer=setInterval(tick,40);
      window.auditStream=c.captureStream(25); return auditStream;
    }});""")
    ctx.route("**/vision.worker.js",lambda r:r.fulfill(content_type="text/javascript",body="""
      let amount=0; new BroadcastChannel('audit-generated-pose').onmessage=e=>amount=e.data;
      self.onmessage=({data})=>{
        if(!data.bitmap){self.postMessage({ready:true});return}
        data.bitmap.close();
        const pt=(x,y)=>({x,y,visibility:1});
        const a=amount, s=Array.from({length:33},()=>pt(.5,.5));
        s[9]=pt(.51,.29);s[10]=pt(.49,.29);s[11]=pt(.6,.4);s[12]=pt(.4,.4);
        const w=pt(.62+(.53-.62)*a,.7+(.3-.7)*a);s[15]=w;s[13]=pt((.6+w.x)/2,(.4+w.y)/2);
        s[14]=pt(.4,.55);s[16]=pt(.4,.7);self.postMessage({landmarks:s});
      };
    """))
    pg=ctx.new_page(); errors=[]; pg.on("pageerror",lambda e:errors.append(str(e)))
    pg.set_default_timeout(12000)
    pg.goto(BASE+"/"); pg.get_by_role("link",name="Начать занятие").click()
    pg.get_by_role("button",name="Включить камеру",exact=True).click()
    pg.get_by_role("button",name="Левая рука").click()
    pg.get_by_role("button",name="Короткая разминка",exact=False).click()
    expect(pg.get_by_role("heading",name="Рука ко рту")).to_be_visible(timeout=12000)
    pg.evaluate("auditAmount.postMessage(1)")
    expect(pg.get_by_role("heading",name="Верните руку в покой")).to_be_visible(timeout=10000)
    pg.evaluate("auditAmount.postMessage(0)")
    expect(pg.get_by_role("heading",name="Поднесите чашку")).to_be_visible(timeout=10000)
    for i in range(1,9):
        pg.evaluate("v=>auditAmount.postMessage(v)",i/10);pg.wait_for_timeout(70)
    expect(pg.get_by_role("progressbar").first).to_have_attribute("aria-valuenow","1",timeout=10000)
    pg.get_by_role("button",name="Мне больно или плохо").click()
    pg.wait_for_function("auditStream.getTracks().every(t=>t.readyState==='ended')")
    pg.get_by_role("alertdialog").get_by_role("button",name="Завершить занятие").click()
    expect(pg.get_by_role("heading",name="Мой сад")).to_be_visible()
    state=pg.evaluate("k=>JSON.parse(localStorage.getItem(k))",KEY)
    assert state["sessions"][0]["reps"]==1 and state["sessions"][0]["tasks"]==[]
    assert state["calibrations"]["handToMouth"]["max"]>state["calibrations"]["handToMouth"]["rest"]
    pg.goto(BASE+"/progress/"); expect(pg.get_by_text("Без завершённых заданий",exact=False)).to_be_visible()
    assert not errors,errors
    ctx.close(); browser.close()
    print("OK: generated pose → rest/range/return → counted rep → stop → stopped track + session in history.")

if __name__=="__main__":
    with sync_playwright() as p: suite(p); ordinary_calibration(p)
