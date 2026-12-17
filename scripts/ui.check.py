"""Local smoke test. Python + Playwright + installed Chrome. No physical webcam."""
import os
import re
from urllib.parse import urlsplit
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.getenv("BLOOM_URL", "http://127.0.0.1:3178/bloom").rstrip("/")
ORIGIN = "http://" + urlsplit(BASE).netloc
GARDEN = BASE + "/garden/"
assert BASE.startswith(("http://127.0.0.1:", "http://localhost:"))
# Windows may otherwise encode printed Russian page diagnostics as CP949.
sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
out = Path(".bloom-cache")
out.mkdir(exist_ok=True)
MEDIA = """
window.streams = [];
window.requests = 0;
navigator.mediaDevices.getUserMedia = async () => {
  window.requests++;
  if (window.deny) throw new DOMException('test','NotAllowedError');
  if (window.delay) await new Promise(resolve=>window.grant=resolve);
  const c=document.createElement("canvas"); c.width=640; c.height=480;
  const ctx=c.getContext("2d");
  const timer=setInterval(()=>{ctx.fillStyle="#416b57";ctx.fillRect(0,0,640,480);},33);
  const s=c.captureStream(30);
  streams.push(s);
  return s;
};
window.trackStates=()=>streams.flatMap(s=>s.getTracks().map(t=>t.readyState))
"""

def synthetic_commands(page):
    # Pure application modules run in this test tab only. No test input in production.
    source = subprocess.check_output(["node", "-e", """
const ts=require('typescript'),fs=require('node:fs');
for (const file of ['gestures','focus']) {
  const source=fs.readFileSync('src/lib/'+file+'.ts','utf8');
  process.stdout.write(ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}));
}
"""], encoding="utf-8")
    page.evaluate("""() => {
      const exports={};
    """+source+"""
      const items=exports.controls();
      exports.highlight(items.at(-1));
      const seq=new exports.SqueezeSeries();
      let t=0;
      const commands=[];
      const sample=(s,n)=>{for(let i=0; i<n; i++){
        const action=seq.update(s,t+=60);
        if(action) commands.push(action);
        if(action && action!=='cancel') exports.gestureCommand(action,document.activeElement);
      }};
      sample('open',6); sample('closed',5); sample('open',10);
      if(document.activeElement!==items.at(-1)) throw Error('early single');
      sample('open',25);
      if(!document.activeElement.hasAttribute("data-first")) throw Error('focus');
      sample('closed',5); sample('open',4); sample('closed',4); sample('open',20);
      if(commands.join(',')!=='next,activate') throw Error(commands.join(','));
    }""")
    page.wait_for_url(re.compile(re.escape(BASE)+r"/session/?$"))
    print("Synthetic series -> visible garden focus -> session link OK")

def inside_world(layer):
    assert layer.evaluate("""el=>{
      const frame=document.querySelector('[data-garden-frame]').getBoundingClientRect(), r=el.getBoundingClientRect();
      return r.width>0 && r.height>0 && r.left>=frame.left-2 && r.top>=frame.top-2 &&
        r.right<=frame.right+2 && r.bottom<=frame.bottom+2;
    }"""), "Game window escaped the garden frame"

def check_world(page):
    """Every plot is usable without page scroll in the default game view."""
    boxes=page.locator('button[aria-label^="Грядка "]').evaluate_all("""beds=>beds.map(b=>{
      const r=b.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
      return [b.getAttribute('aria-label'),Math.round(r.width),Math.round(r.height),
        b.contains(document.elementFromPoint(x,y))];
    })""")
    assert len(boxes)==8 and all(w>=44 and h>=44 and hit for _,w,h,hit in boxes), boxes
    frame=page.get_by_role("region",name="Игровое окно сада")
    expect(frame.get_by_role("button",name="Меню",exact=True)).to_be_visible()
    inspect=frame.get_by_role("button",name="Семена",exact=True)
    inspect.click()
    layer=page.get_by_role("dialog",name="Семена")
    expect(layer).to_be_visible()
    inside_world(layer)
    assert layer.evaluate("el=>el.contains(document.activeElement)")
    page.keyboard.press("Escape")
    expect(layer).not_to_be_visible()
    expect(inspect).to_be_focused()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    show_panel(page,"Рынок")
    market=page.get_by_role("dialog",name="Рынок")
    expect(market).to_be_visible()
    inside_world(market)
    expect(market.locator("[data-market-slot]")).to_have_count(6)
    expect(market.locator('[data-state="locked"]')).to_have_count(3)
    page.keyboard.press("Escape")
    expect(market).not_to_be_visible()

def close_drawer(page):
    """Return to the scene from a game panel; never dismiss another dialog by mistake."""
    close=page.locator("#garden-window[open]").get_by_role("button",name="Закрыть",exact=True)
    if close.is_visible(): close.click()

def show_panel(page,label):
    close_drawer(page)
    page.get_by_role("button",name=label,exact=True).click()

def run(browser, phone=False):
    errors, external = [], []
    size = dict(width=375, height=812) if phone else dict(width=1366,height=840)
    context=browser.new_context(viewport=size, has_touch=phone, is_mobile=phone, reduced_motion="reduce")
    context.add_init_script(MEDIA)
    def route(r):
        if r.request.url.startswith(ORIGIN+"/"): r.continue_()
        else:
            external.append(r.request.url.split('/')[2])
            r.abort()
    context.route("**/*",route)
    page=context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror",lambda e: errors.append(str(e)))
    def visit(url):
        page.goto(BASE+url, timeout=90000,wait_until="domcontentloaded")
        page.wait_for_timeout(900)
    def shot(name):
        page.wait_for_timeout(500)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),name
        page.screenshot(path=str(out/(name+("-m" if phone else "")+".png")))
    def button(name):
        return page.get_by_role("button",name=name,exact=True).first
    def click(el):
        el.tap() if phone else el.click()
    def press(name):
        click(button(name))
    def plot(index):
        return page.get_by_role("button",name=re.compile(rf"^Грядка {index}\b"))
    def saved_garden():
        return page.evaluate("localStorage.getItem('bloom.garden.v1')")
    try:
        visit("/garden/")
        plot(3).wait_for()
        expect(plot(2)).to_have_accessible_name("Грядка 2. Звёздный плод, можно собрать")
        expect(page.get_by_role("button",name=re.compile(r"Морковь",re.I))).to_have_count(0)
        check_world(page)
        shot("home")
        if not phone:
            click(plot(1))
            page.get_by_role("button",name=re.compile(r"^Собрать и продать за ")).click()
            show_panel(page,"Семена")
            page.get_by_role("button",name=re.compile(r"^Открыть пакет")).click()
            popup = page.get_by_role("dialog").last
            expect(popup.get_by_role("heading")).to_be_visible()
            popup.get_by_role("button",name="К саду").click()
            close_drawer(page)
            click(plot(3))
            page.get_by_role("button",name=re.compile(r"^Посадить · Клубника")).click()
            page.wait_for_function("""() => {
                const farm=JSON.parse(localStorage.getItem('bloom.garden.v1'))?.farm;
                return farm?.drops === 0 && farm?.plots[0] === null && farm?.plots[2]?.kind === 'strawberry';
            }""")
            saved = saved_garden()
            visit("/garden/")
            expect(plot(3)).to_have_accessible_name(re.compile(r"Клубника", re.I))
            assert saved == saved_garden()
            print("Garden harvest, seed pack, planting and reload OK")

            visit("/garden/?demo=1")
            expect(plot(4)).to_have_accessible_name("Грядка 4. Ледяная роза, можно собрать")
            check_world(page)
            show_panel(page,"Панель защиты")
            page.get_by_role("heading",name="Панель защиты").wait_for()
            expect(page.get_by_label("Семя для показа").locator('option[value="starfruit"]')).to_have_text("Звёздный плод")
            expect(page.get_by_label("Семя для показа").locator('option[value="carrot"]')).to_have_count(0)
            page.get_by_label("Семя для показа").select_option("frost")
            press("Показать выпадение")
            expect(popup.get_by_role("heading",name="Ледяная роза")).to_be_visible()
            canvas = popup.locator("canvas")
            expect(canvas).to_be_visible()
            page.wait_for_function("""() => {
                const canvas = document.querySelector("dialog[open][data-kind] canvas");
                if (!canvas) return false;
                const pixels = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
                return pixels?.some((value, index) => index % 4 === 3 && value === 255);
            }""")
            popup.get_by_role("button",name="К саду").click()
            press("+1 000 монет")
            press("Удача +1")
            show_panel(page,"Удача")
            expect(page.get_by_role("heading",name="Удача · уровень 2")).to_be_visible()
            close_drawer(page)
            click(plot(7))
            press("Открыть за 300 монет")
            close_drawer(page)
            click(plot(8))
            expect(button("Открыть за 550 монет")).to_be_enabled()
            show_panel(page,"Панель защиты")
            page.get_by_label("Семя для показа").select_option("orbit")
            press("Показать выпадение")
            expect(popup.get_by_role("heading",name="Садовая туманность")).to_be_visible()
            shot("mythic")
            popup.get_by_role("button",name="К саду").click()
            close_drawer(page)
            click(plot(6))
            terrain = page.locator('section[aria-label="Грядки"] > canvas')
            # Motion is reduced here. Only a change to the terrain should change this frame.
            original = terrain.evaluate("c => c.toDataURL()")
            page.get_by_role("button",name=re.compile(r"^Посадить · Садовая туманность")).click()
            expect(page.get_by_role("progressbar",name="Рост растения")).to_be_visible()
            press("Показать середину роста")
            expect(page.get_by_text(re.compile(r"Молодое растение · до урожая"))).to_be_visible()
            press("Пропустить рост")
            close_drawer(page)
            expect(plot(6)).to_have_accessible_name(re.compile("можно собрать"))
            click(plot(6))
            assert terrain.evaluate("c => c.toDataURL()") != original
            press("Собрать и продать за 240 монет")
            close_drawer(page)
            expect(plot(6)).to_have_accessible_name(re.compile("Посадить"))
            page.wait_for_function("""frame => document.querySelector('section[aria-label="Грядки"] > canvas').toDataURL() === frame""", arg=original)
            show_panel(page,"Рынок")
            fourth=page.locator('[data-market-slot="4"]')
            expect(fourth).to_have_attribute("data-state","locked")
            fourth.get_by_role("button",name=re.compile(r"^Открыть ящик 4 за ")).click()
            expect(fourth).to_have_attribute("data-state","open")
            expect(page.locator('[data-market-slot="5"]')).to_have_attribute("data-state","locked")
            boost = page.get_by_role("button",name=re.compile(r"^Купить Ускоритель роста за "))
            boost.click()
            expect(button("Ускоритель роста куплен")).to_be_disabled()
            show_panel(page,"Панель защиты")
            press("Следующий день")
            show_panel(page,"Рынок")
            expect(boost).to_be_enabled()
            expect(fourth).to_have_attribute("data-state","open")
            shot("farm-demo")
            assert saved == saved_garden()
            show_panel(page,"Меню")
            click(page.get_by_role("link",name="Выйти из демо"))
            page.wait_for_url(GARDEN)
            expect(page.get_by_role("heading",name="Панель защиты")).to_have_count(0)
            assert saved == saved_garden()
            print("Demo effects, beds, growth skip, market refresh and storage isolation OK")
        press("Жесты")
        press("Ладонь")
        inside_world(page.get_by_role("dialog",name="Управление рукой"))
        shot("training")
        page.keyboard.press("Escape")
        assert page.evaluate("requests") == 0
        if phone: click(page.get_by_role("link",name="Начать занятие",exact=True))
        else: synthetic_commands(page)
        button("Включить камеру").wait_for()
        shot("camera")
        page.evaluate("window.deny=true")
        press("Включить камеру")
        page.get_by_text("Доступ к камере запрещён",exact=False).wait_for()
        press("Попробовать без камеры")
        press("Правая рука")
        page.get_by_text("Какую разминку сделаем?").wait_for()
        press("Назад к выбору руки")
        press("На главную")
        page.wait_for_url(BASE+"/")
        print("Garden, gestures, denied, manual fallback, back OK",phone)
        before_test = saved_garden()
        visit("/session/?test=1")
        button("Левая рука").wait_for()
        shot("arm")
        if phone: press("Левая рука")
        else:
            button("Левая рука").focus()
            page.keyboard.press("Enter")
        short=page.get_by_role("button",name="Короткая разминка",exact=False)
        short.wait_for()
        shot("choose")
        click(short)
        slider=page.get_by_role("slider")
        slider.wait_for()
        shot("play")
        def move(n):
            slider.focus()
            slider.press('Home')
            for i in range(n): slider.press("PageUp")
            page.wait_for_timeout(1750 if n else 620)
        move(8)
        bar=page.get_by_role("progressbar")
        expect(bar).to_have_attribute("aria-valuenow","1")
        press("Пауза")
        shot("pause")
        move(0)
        move(8)
        expect(bar).to_have_attribute("aria-valuenow","1")
        press("Продолжить")
        if not phone:
            for i in range(3):
                move(0)
                move(8)
            popup=page.get_by_role("dialog")
            popup.wait_for()
            expect(popup.get_by_text("+10 капель",exact=True)).to_be_visible()
            shot("reward")
            page.wait_for_timeout(10200)
            assert popup.is_visible()
            page.get_by_role("button",name="Дальше:",exact=False).click()
        press("Пропустить")
        if not phone:
            page.get_by_role("dialog").get_by_role("button",name="Завершить занятие").click()
        else:
            page.get_by_text("Полейте грядку",exact=True).last.wait_for()
            press("Пропустить")
            page.get_by_text("Какую разминку сделаем?").wait_for()
            press("Завершить занятие")
        page.wait_for_url(BASE+"/")
        assert page.evaluate("requests") == 0
        assert saved_garden() == before_test
        visit("/garden/")
        show_panel(page,"Меню")
        click(page.get_by_role("link",name="Прогресс",exact=True))
        page.get_by_text("История занятий").wait_for()
        shot("progress")
        click(page.get_by_role("link",name="Назад в сад"))
        print("Test mode, pause, skip, finish and progress OK",phone)
        if not phone:
            # All five scenes. Exercise real UI, animation and counters without saving rewards.
            for arm,scene,tasks in [
                ("Правая рука","Утро в саду",["Поднесите чашку","Полейте грядку","Сорвите яблоки","Смахните листья"]),
                ("Левая рука","Едем на дачу",["Поправьте лямку","Поднесите чашку","Сорвите яблоки"]),
            ]:
                before = page.evaluate("localStorage.getItem('bloom.garden.v1')")
                visit("/session/?test=1")
                press(arm)
                page.get_by_role("button",name=scene,exact=False).click()
                for index,task in enumerate(tasks):
                    page.get_by_role("heading",name=task,exact=True).wait_for()
                    move(0)
                    move(8)
                    expect(bar).to_have_attribute("aria-valuenow","1")
                    shot("exercise-"+scene.split()[0]+"-"+str(index))
                    assert page.locator("main canvas").first.evaluate("""c=>{
                      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
                      return pixels.some((v,i)=>i%4===3 && v>0);
                    }""")
                    press("Пропустить")
                page.get_by_text("Какую разминку сделаем?").wait_for()
                press("Завершить занятие")
                page.wait_for_url(BASE+"/")
                assert before == page.evaluate("localStorage.getItem('bloom.garden.v1')")
                print(arm, scene, "rendered and counted",len(tasks),"tasks, no storage changes")
        if phone:
            visit("/session/?test=1")
            button("Левая рука").wait_for()
            press("Мне плохо")
            page.get_by_role("alertdialog").get_by_role("button",name="Завершить занятие").tap()
            page.wait_for_url(BASE+"/")
            print("Safety exit OK")
            return
        visit("/session/")
        page.evaluate("window.delay=true")
        press("Включить камеру")
        press("Отменить запрос")
        page.evaluate("window.grant()")
        page.wait_for_timeout(350)
        assert page.evaluate("trackStates()") == ['ended']
        page.evaluate("window.delay=false")
        press("Включить камеру")
        button("Правая рука").wait_for()
        press("Правая рука")
        page.get_by_text("Проверим положение").wait_for()
        page.get_by_text("Руку не видно",exact=True).wait_for(timeout=25000)
        shot("position")
        print("Pose status",page.locator("main").inner_text()[:350])
        press("Завершить занятие")
        page.wait_for_url(BASE+"/")
        assert page.evaluate("trackStates()") == ['ended','ended']
        # Stay in the same document to preserve the fake-media track log.
        click(page.get_by_role("main").get_by_role("link",name="Мой сад",exact=True))
        page.wait_for_url(GARDEN)
        press("Жесты")
        press("Включить и попробовать")
        expect(button("Готово")).to_be_enabled(timeout=30000)
        page.wait_for_timeout(1200)
        print("Hand status",page.get_by_role("dialog").inner_text()[-300:])
        press("Ладонь")
        press("Готово")
        click(page.get_by_role("link",name="Начать занятие",exact=True))
        button("Левая рука").wait_for()
        press("Завершить занятие")
        page.wait_for_url(BASE+"/")
        assert page.evaluate("trackStates()") == ['ended','ended','live']
        press("Выключить камеру")
        button("Выключить камеру").wait_for(state="hidden")
        assert page.evaluate("trackStates()") == ['ended']*3
        print("Late, session-only, persistent and explicit camera stop OK")
    except Exception:
        print(page.locator("body").inner_text()[:800])
        page.screenshot(path=str(out/"failure.png"))
        raise
    finally:
        print("Page errors",errors,"External domains",set(external))
        context.close()
        assert not errors and not (set(external) - {"odml.pa.googleapis.com"})

def check_game_input(browser):
    """Exercise disappearing controls and a refused camera without using a real device."""
    page=browser.new_page(viewport={"width":375,"height":812},reduced_motion="reduce")
    page.add_init_script("""Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:
        ()=>new Promise((_,reject)=>{window.denyQA=()=>reject(new DOMException('test','NotAllowedError'));})});""")
    try:
        page.goto(GARDEN)
        bed=page.get_by_role("button",name=re.compile(r"^Грядка 1\b"))
        bed.press("Enter")
        layer=page.get_by_role("dialog")
        # A square canvas once spilled out of its short preview, hiding the description and price.
        canvas=layer.locator("canvas").first
        assert canvas.evaluate("""c=>{const r=c.getBoundingClientRect(),p=c.parentElement.getBoundingClientRect();
          return r.width>0 && r.height>0 && r.left>=p.left-1 && r.right<=p.right+1 &&
            r.top>=p.top-1 && r.bottom<=p.bottom+1;}""")
        layer.get_by_role("button",name=re.compile("^Собрать и продать")).press("Enter")
        # A repeated Enter on a disappeared action must not spend another item.
        close=layer.get_by_role("button",name="Закрыть",exact=True)
        expect(close).to_be_focused()
        page.keyboard.press("Tab")
        expect(layer.get_by_role("button",name=re.compile("^Посадить"))).to_be_focused()
        page.keyboard.press("Shift+Tab")
        expect(close).to_be_focused()
        page.keyboard.press("Escape")
        expect(bed).to_be_focused()
        trigger=page.get_by_role("button",name="Жесты",exact=True)
        trigger.click()
        page.get_by_role("button",name="Включить и попробовать").click()
        page.wait_for_function("typeof window.denyQA === 'function'")
        page.evaluate("window.denyQA()")
        expect(page.get_by_role("status").filter(has_text="Браузер запретил доступ")).to_be_visible()
        page.keyboard.press("Escape")
        expect(trigger).to_be_focused()
        print("Plot preview contained, keyboard sale and denied gesture camera focus restored OK")
    finally:
        page.close()

def check_seed_reveal(browser):
    page = browser.new_page(viewport={"width":375,"height":812},reduced_motion="no-preference")
    page.add_init_script("Math.random=()=>0.2;")  # Second (regular) pack is not the forced demo mythic.
    errors = []
    page.on("pageerror",lambda error: errors.append(str(error)))
    try:
        page.goto(GARDEN+"?demo=1")
        show_panel(page,"Панель защиты")
        page.locator("#demo-seed").select_option("orbit")
        page.get_by_role("button",name="Показать выпадение").click()
        dialog = page.get_by_role("dialog").last
        expect(dialog.get_by_role("heading")).to_have_count(0)
        inside_world(dialog)
        dialog.get_by_role("button",name="Пропустить").click()
        expect(dialog.get_by_role("heading",name="Садовая туманность")).to_be_visible()
        expect(dialog.get_by_role("button",name="Звук анимации")).to_have_attribute("aria-pressed","false")
        expect(dialog.get_by_role("button",name="Повторить")).to_have_count(0)
        dialog.get_by_role("button",name="Открыть ещё",exact=False).click()
        expect(dialog.get_by_role("button",name="Пропустить")).to_be_visible()
        dialog.get_by_role("button",name="Пропустить").click()
        expect(dialog.get_by_role("heading")).to_be_visible()
        assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight")
        dialog.get_by_role("button",name="К саду").click()
        show_panel(page,"Семена")
        expect(page.get_by_text("Садовая туманность ×1",exact=True)).to_be_visible()
        assert page.evaluate("localStorage.getItem('bloom.garden.v1')") is None
        page.goto(GARDEN)
        show_panel(page,"Семена")
        page.get_by_role("button",name=re.compile("^Открыть пакет")).click()
        saved=page.evaluate("localStorage.getItem('bloom.garden.v1')")
        page.keyboard.press("Escape")
        expect(dialog.get_by_role("button",name="Открыть ещё",exact=False)).to_be_disabled()
        dialog.get_by_role("button",name="К саду").click()
        assert saved and page.evaluate("localStorage.getItem('bloom.garden.v1')")==saved
        assert not errors,errors
        print("Cinematic reveal, skip, open another, mobile layout and single reward OK")
    finally:
        page.close()

if __name__ == "__main__":
    with sync_playwright() as pw:
        chrome=pw.chromium.launch(channel="chrome",headless=True,args=["--use-fake-device-for-media-stream","--disable-background-networking"])
        check_game_input(chrome)
        check_seed_reveal(chrome)
        for small in [True, False]:
            run(chrome,small)
        chrome.close()
