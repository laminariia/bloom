"""Synthetic landmark replay through the real Bloom browser gesture path. Never opens a physical camera."""
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("BLOOM_URL", "http://127.0.0.1:3198").rstrip("/")
ORIGIN = urlsplit(BASE)
assert ORIGIN.hostname in {"127.0.0.1", "localhost"} and ORIGIN.scheme == "http"

FIXTURE = r"""
(() => {
const state=window.gestureQA={mode:"pinch",type:"open",hand:"down",x:.5,y:.5,
  freeze:false,frames:0,operations:[],phase:null,tracks:[]};
const Native=window.Worker;
window.Worker=class {
  constructor(url,opts) {
    if (!String(url).endsWith("/vision.worker.js")) return new Native(url,opts);
  }
  terminate() { this.stopped=true; }
  postMessage(data) {
    if (data.model) this.model=data.model;
    const t=data.t;
    const reply=()=> {
      if(this.stopped) return;
      if(!data.bitmap)return this.onmessage?.({data:{ready:true}});
      state.frames++;
      const span=state.phase;
      let shape=state.type;
      if(span) {
        if(span.start===null)span.start=t;
        let elapsed=t-span.start;
        for (const [kind,ms] of span.steps) {
          if(elapsed<ms) {shape=kind;break}
          elapsed-=ms;
        }
      }
      let points=null;
      if(this.model==="hand"&&shape!=="lost") {
        const p=(x,y)=>({x:.5+x/(4/3)+.0008*Math.sin(t),y:.7+y+.0008*Math.cos(t),z:0});
        points=Array.from({length:21},()=>p(0,0));
        for(const i of [5,9,13,17]){
          points[i]=p((i-11)*.010,-.14);
          points[i+3]=p((i-11)*.012,shape==="closed"?-.095:-.28);
        }
        points[4]=shape==="closed"?points[8]:p(-.17,-.14);
      }
      if(this.model==="pose"&&state.hand!=="away") {
        const p=(x,y)=>({x,y,z:0,visibility:.99});
        const jitter=.0006*Math.sin(t);
        points=Array.from({length:33},()=>p(.5,.5));
        points[11]=p(.35,.45);points[12]=p(.65,.45);
        const left=state.hand!=="up"?p(.33,.88):
          p(.425-(state.x-.5)*.72+jitter,.45+(state.y*1.85-1.1)*.4+jitter);
        for(const i of [15,17,19])points[i]=left;
        for(const i of [16,18,20])points[i]=p(.68,.88);
      }
      this.onmessage?.({data:{landmarks:points}});
    };
    queueMicrotask(reply);
  }
};
Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{
   const c=document.createElement("canvas");c.width=640;c.height=480;
   const d=c.getContext("2d");let n=0;
   d.fillRect(0,0,640,480);
   const stream=c.captureStream(30);
   const track=stream.getVideoTracks()[0];state.tracks.push(track);
   const pump=setInterval(()=>{
     if(track.readyState!=="live"){clearInterval(pump);return}
     if(state.freeze)return;
     d.fillStyle=n++%2===0?"#567":"#576";
     d.fillRect(0,0,640,480);
   },35);
   return stream;
}});
document.addEventListener("click",e=>{
   const control=e.target.closest('button,a[href]');
   if(control)state.operations.push([control.getAttribute("aria-label")||control.innerText,performance.now()]);
   if (control?.getAttribute("href")?.startsWith("tel:")) e.preventDefault();
},true);
})();
"""

def test(browser):
    context=browser.new_context(viewport={"width": 1366,"height":840},reduced_motion="reduce")
    context.route("**/*",lambda r: r.continue_() if urlsplit(r.request.url).netloc==ORIGIN.netloc else r.abort())
    context.add_init_script(FIXTURE)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_default_timeout(9000)
    def btn(name):
        return page.get_by_role("button",name=name,exact=True)
    def open_mode(name):
        btn("Жесты").click()
        btn(name).click()
        btn("Включить и попробовать").click()
        expect(btn("Готово")).to_be_enabled(timeout=20000)
        btn("Готово").click()
        page.wait_for_function("gestureQA.frames > 3")
        page.wait_for_timeout(400)
    def set_state(data):
        page.evaluate("data=>Object.assign(gestureQA,data)",data)
    def record(steps):
        set_state({"type":"open","phase":{"start":None,"steps":steps}})
    def point(locator):
        box=locator.bounding_box()
        assert box
        set_state({"hand":"up","x":(box["x"]+box["width"]/2)/1366,"y":(box["y"]+box["height"]/2)/840})
    try:
        page.goto(BASE+"/garden/",wait_until="domcontentloaded",timeout=90000)
        btn("Семена").wait_for()
        for name in ["Щипок","Ладонь"]:
            open_mode(name)
            btn("Семена").focus()
            record([["open",270],["closed",230],["open",1200]])
            expect(btn("Рынок")).to_be_focused(timeout=2600)
            expect(page.get_by_role("dialog")).to_have_count(0)
            page.wait_for_timeout(320)
            record([["open",250],["closed",240],["open",230],["closed",240],["open",1200]])
            market=page.get_by_role("dialog",name="Рынок")
            expect(market).to_be_visible(timeout=2600)
            latency=page.evaluate("""()=>{const s=gestureQA,
                event=s.operations.find(([name])=>name==="Рынок"), p=s.phase;
                return Math.round(event[1]-p.start-960);
            }""")
            assert page.evaluate("gestureQA.operations.filter(s=>s[0]==='Рынок').length")==1
            expect(market.get_by_role("button",name="Закрыть",exact=True)).to_be_focused()
            # Losing acquisition between the two actions must not move focus in the modal.
            record([["open",300],["closed",230],["lost",270],["open",1200]])
            page.wait_for_timeout(1350)
            expect(market.get_by_role("button",name="Закрыть",exact=True)).to_be_focused()
            page.keyboard.press("Escape")
            expect(btn("Рынок")).to_be_focused()
            assert page.evaluate("gestureQA.operations.length")>0
            set_state({"operations":[],"phase":None})
            btn("Выключить камеру").click()
            page.wait_for_function("gestureQA.tracks.every(t=>t.readyState==='ended')")
            print(name,": single focus, double opens once, missing hand cancels, dialog focus stays inside; mock release-to-click",latency,"ms")
        open_mode("Курсор")
        btn("Семена").wait_for()
        point(btn("Семена"))
        expect(btn("Семена")).to_have_attribute("data-air-hover","",timeout=6000)
        # Stop incoming video frames before the dwell can finish. The hover clears and never activates.
        set_state({"freeze":True})
        expect(btn("Семена")).not_to_have_attribute("data-air-hover","",timeout=2500)
        page.wait_for_timeout(1500)
        expect(page.get_by_role("dialog")).to_have_count(0)
        set_state({"freeze":False,"hand":"down"})
        page.wait_for_timeout(620)
        point(btn("Семена"))
        expect(page.get_by_role("dialog",name="Семена")).to_be_visible(timeout=5500)
        assert page.evaluate("gestureQA.operations.filter(s=>s[0]==='Семена').length")==1
        page.wait_for_timeout(1850)
        assert page.evaluate("gestureQA.operations.filter(s=>s[0]==='Семена').length")==1
        # With the dialog open and a new, deliberately valid lowering, keep pointing
        # behind the panel. The background button must not become a target.
        set_state({"hand":"down"})
        page.wait_for_timeout(600)
        set_state({"hand":"up"})
        page.wait_for_timeout(1750)
        assert page.evaluate("gestureQA.operations.filter(s=>s[0]==='Семена').length")==1
        page.keyboard.press("Escape")
        btn("Выключить камеру").click()
        page.wait_for_function("gestureQA.tracks.every(t=>t.readyState==='ended')")
        assert not errors, errors
        print("Курсор: fake-stream halt clears hover and blocks clicks, recovery requires lowering, one valid hold → one click")
    finally:
        context.close()

if __name__=="__main__":
    with sync_playwright() as w:
        browser=w.chromium.launch(channel="chrome",headless=True,args=["--mute-audio","--use-fake-device-for-media-stream"])
        test(browser)
        browser.close()
