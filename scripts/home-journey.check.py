"""Isolated browser checks of the rehab home and garden reveal. No real camera/profile."""
import argparse
from datetime import datetime
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

KEY = "bloom.garden.v1"
MEDIA = """
window.QA = {attempts:0, writes:0, ext:[]};
const realSet=Storage.prototype.setItem;
Storage.prototype.setItem=function(k,v){
  if(this===localStorage && k==='bloom.garden.v1') window.QA.writes++;
  return realSet.call(this,k,v);
};
Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{
  QA.attempts++; throw new DOMException("Fake permission denial","NotAllowedError");
}});
"""
RECORDS = [
    {"id":"qa-real-1","startedAt":"2026-12-17T10:40:00Z","endedAt":"2026-12-17T10:43:00Z","arm":"left","reps":6,"tasks":["water","leaf"]},
    {"id":"qa-real-2","startedAt":"2026-12-13T11:20:00Z","endedAt":"2026-12-13T11:22:00Z","arm":"left","reps":3,"tasks":["water"]},
    {"id":"qa-old-real","startedAt":"2026-11-04T11:20:00Z","endedAt":"2026-11-04T11:21:00Z","arm":"right","reps":99,"tasks":["water"]},
    {"id":"qa-test","startedAt":"2026-12-17T09:20:00Z","endedAt":"2026-12-17T09:21:00Z","arm":"right","reps":99,"tasks":["water"],"test":True},
]

def fixture(history, drops=21):
    return {
        "version":1,"arm":None,"tasksCompleted":100 if history else 0,
        "farm":{"drops":drops,"coins":15,"unlocked":3,"seeds":{"strawberry":1}},
        "sessions":RECORDS if history else [],"calibrations":{},
        "journal":{"qaForeignProtocol":{"preserve":True}},
    }

def setup(browser, base, size, reduced, payload):
    w,h=size
    ctx=browser.new_context(
        viewport={"width":w,"height":h},has_touch=w<700,is_mobile=w<700,
        reduced_motion="reduce" if reduced else "no-preference",locale="ru-RU",timezone_id="America/Chicago",
    )
    ctx.add_init_script(MEDIA)
    # Only seed the disposable origin on its first navigation, never over a subsequent write.
    ctx.add_init_script(
        "if (!sessionStorage.getItem('qa.seed')) {"
        "localStorage.setItem('bloom.garden.v1',JSON.stringify(" + json.dumps(payload) + "));"
        "sessionStorage.setItem('qa.seed','true');}"
    )
    origin=urlsplit(base).netloc
    ctx.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).netloc==origin else r.abort())
    page=ctx.new_page()
    page.clock.set_fixed_time(datetime.fromisoformat("2026-12-17T18:30:00+00:00"))
    page.set_default_timeout(9000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("requestfailed",lambda r: print("ASSET",r.failure,r.url) if urlsplit(r.url).netloc==origin and r.failure!="net::ERR_ABORTED" else None)
    return ctx,page,errors

def get_state(page):
    return page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")

def exact_state(page):
    return page.evaluate(f"localStorage.getItem('{KEY}')")

def find_link(scope, segment):
    return scope.locator(f'a[href$="/{segment}"], a[href$="/{segment}/"]').filter(visible=True).first

def capture(page, folder, name):
    if folder:
        Path(folder).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(folder)/(name+".png")),animations="disabled")

def assert_no_overflow(page):
    assert page.evaluate("Math.ceil(document.documentElement.scrollWidth)<=Math.ceil(innerWidth)+1"), page.url

def find_button(scope, expr):
    return scope.get_by_role("button",name=re.compile(expr,re.I)).first

def visit(page, base, path):
    page.goto(base+path,wait_until="domcontentloaded",timeout=90000)

def open_by_keyboard(page, target):
    # Use actual sequential order, not programmatic activation of a locator.
    for _ in range(35):
        if target.evaluate("el=>el===document.activeElement"):
            page.keyboard.press("Enter")
            return
        page.keyboard.press("Tab")
    raise AssertionError("Could not reach the session action with Tab")

def check_home(browser, base, variants, pics):
    for variant, path in variants:
        for size, history in [((1366,840),True),((375,812),False),((320,568),False)]:
            ctx,page,errors=setup(browser,base,size,True,fixture(history))
            try:
                visit(page,base,path)
                main=page.get_by_role("main")
                heading=main.get_by_role("heading",level=1)
                expect(heading).to_be_visible()
                expect(main).to_have_attribute("data-home-view",variant)
                start=find_link(main,"session")
                expect(start).to_be_visible()
                expect(start).to_have_accessible_name(re.compile("занят|упраж",re.I))
                # Visible physical action area, and within the initial vertical viewport.
                box=start.bounding_box()
                assert box and min(box["width"],box["height"])>=44, (variant,size,box)
                assert box["y"]+box["height"]<=size[1]+1, (variant,size,box)
                assert start.evaluate("""el=>{const r=el.getBoundingClientRect();
                  return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));}""")
                assert_no_overflow(page)
                near=main.evaluate("el=>el.innerText")
                assert not re.search(r"стрик|штраф|пропустили день|обязательно каждый день|должны каждый день|курс на сегодня",near,re.I),near
                print("HOME",variant,size,"history" if history else "empty",heading.inner_text(),
                    "CTA",round(box["width"]),round(box["height"]),round(box["y"]),flush=True)
                if variant=="today":
                    expect(heading).to_contain_text("Тренировка руки")
                    cup=main.locator('img[src$="/cup-sprout.webp"]')
                    expect(cup).to_be_visible()
                    expect(cup).to_have_js_property("complete",True)
                    assert cup.evaluate("el=>el.naturalWidth>0"), "Home illustration failed to load"
                    expect(main.locator("[data-practiced='true']")).to_have_count(2 if history else 0)
                    if history: expect(main.locator("[data-practiced='true'][data-today='true']")).to_have_count(1)
                    else: expect(main.get_by_text(re.compile("После первого занятия"))).to_be_visible()
                if variant=="path":
                    if history:
                        expect(main.get_by_role("list",name="Дни с записями за последнюю неделю").get_by_role("listitem")).to_have_count(2)
                    else: expect(main.get_by_text(re.compile("После первого сохранённого занятия"))).to_be_visible()
                capture(page,pics,variant+"-"+str(size[0]))
                before=exact_state(page)
                open_by_keyboard(page,start)
                page.wait_for_url(re.compile(r"/session/?(?:\?.*)?$"))
                decline=find_button(page,r"попробовать без камер|попробовать без распознавания|вручную|тренировка без камер")
                expect(decline).to_be_visible()
                decline.click()
                expect(find_button(page,r"правая рука|левая рука")).to_be_visible()
                # No permission dialog or media even if the user tries the camera-free path.
                assert page.evaluate("QA.attempts")==0
                assert before==exact_state(page)
                visit(page,base,path)
                expect(heading).to_be_visible()
                direct=main.get_by_role("link",name="Попробовать без камеры",exact=True)
                expect(direct).to_be_visible()
                direct.tap() if size[0]<700 else direct.click()
                page.wait_for_url(re.compile(r"/session/?\?test=1"))
                expect(find_button(page,r"правая рука|левая рука")).to_be_visible()
                if variant=="today" and size[0]==320:
                    find_button(page,"Левая рука").click()
                    find_button(page,"Короткая разминка").click()
                    slider=page.get_by_role("slider",name="Положение руки на экране")
                    hint=page.locator("#trial-hint")
                    expect(hint).to_contain_text("вправо")
                    # The count and return cue must fit above the fold on a small phone.
                    expect(page.get_by_text("Повторы 0 из 4",exact=True)).to_be_in_viewport(ratio=1)
                    for _ in range(8):
                        slider.press("PageUp")
                        page.wait_for_timeout(65)
                    expect(page.get_by_text("Повторы 1 из 4",exact=True)).to_be_in_viewport(ratio=1)
                    expect(hint).to_contain_text("влево")
                    expect(hint).to_be_in_viewport(ratio=1)
                    slider.press("Home")
                    expect(hint).to_contain_text("вправо")
                assert page.evaluate("QA.attempts")==0
                assert before==exact_state(page)
                assert not errors,errors
            except Exception:
                print("FAILED",variant,size,page.url,errors,page.locator("body").inner_text()[:1400],flush=True)
                capture(page,pics,"failure-"+variant+"-"+str(size[0]))
                raise
            finally:
                ctx.close()

def check_calendar(browser,base):
    ctx,page,errors=setup(browser,base,(1366,840),True,fixture(True))
    try:
        page.clock.set_fixed_time(datetime.fromisoformat("2026-12-18T05:59:30+00:00"))
        visit(page,base,"/?views=1")
        today=page.locator("[data-today='true'] time")
        expect(today).to_have_attribute("datetime","2026-12-17")
        before=exact_state(page)
        page.clock.set_fixed_time(datetime.fromisoformat("2026-12-18T06:01:00+00:00"))
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(today).to_have_attribute("datetime","2026-12-18")
        expect(page.locator("[data-today='true']")).to_have_attribute("data-practiced","false")
        expect(page.locator("[data-practiced='true']")).to_have_count(2)
        nav=page.get_by_role("navigation",name="Варианты главной")
        expect(nav.get_by_role('link',name="Спокойный старт")).to_be_visible()
        nav.get_by_role('link',name="Спокойный старт").click()
        expect(page.get_by_role("main")).to_have_attribute("data-home-view","calm")
        assert before==exact_state(page)
        assert not errors,errors
        print("CALENDAR old marks survive local midnight; new day is neutral; layout comparer saves nothing",flush=True)
    finally:
        ctx.close()

def check_paths(browser,base,home,pics):
    ctx,page,errors=setup(browser,base,(1366,840),True,fixture(True))
    try:
        visit(page,base,home)
        start=find_link(page.get_by_role("main"),"session")
        expect(start).to_be_visible()
        before=exact_state(page)
        garden=find_link(page,"garden")
        expect(garden).to_be_visible()
        garden.click()
        page.wait_for_url(re.compile(r"/garden/?(?:\?.*)?$"))
        expect(page.get_by_role("region",name="Игровое окно сада")).to_be_visible()
        expect(page.get_by_role("button",name=re.compile(r"^Грядка 1\b"))).to_be_visible()
        assert before==exact_state(page)
        visit(page,base,"/?demo=1")
        page.wait_for_url(re.compile(r"/garden/?\?demo=1$"))
        expect(find_button(page,"Панель защиты")).to_be_visible()
        expect(page.get_by_text("Демо",exact=True).filter(visible=True).first).to_be_visible()
        find_button(page,"Панель защиты").click()
        find_button(page,r"\+.*кап").click()
        assert before==exact_state(page)
        page.keyboard.press("Escape")
        visit(page,base,home)
        find_link(page,"progress").click()
        page.wait_for_url(re.compile(r"/progress/?$"))
        expect(page.get_by_role("heading",name=re.compile("история занятий",re.I))).to_be_visible()
        assert get_state(page)["sessions"]==RECORDS
        assert before==exact_state(page)
        assert not errors,errors
        print("PATHS garden, old demo URL and progress preserve both journals",flush=True)
    finally:
        ctx.close()

def seeds_snapshot(page):
    s=get_state(page)
    farm=s["farm"]
    return farm["drops"],sum(farm["seeds"].values()),page.evaluate("QA.writes"),s["sessions"],s["journal"]

def one_pack(a,b):
    assert b[:3]==(a[0]-10,a[1]+1,a[2]+1), (a,b)
    assert a[3:]==b[3:]

def check_reveal(browser,base,pics,baseline=False):
    for reduced in [False,True]:
        ctx,page,errors=setup(browser,base,(375,812),reduced,fixture(True,31))
        try:
            garden="/" if baseline else "/garden/"
            visit(page,base,garden)
            find_button(page,r"^Семена$").click()
            parent=page.get_by_role("dialog").last
            opener=find_button(parent,r"^Открыть пакет")
            before=seeds_snapshot(page)
            opener.focus()
            opener.press("Enter")
            reveal=page.get_by_role("dialog").last
            canvas=reveal.locator("canvas").first
            expect(canvas).to_be_visible()
            skip=find_button(reveal,r"^Пропустить")
            if not reduced:
                expect(skip).to_be_visible()
                skip.press("Enter")
            expect(reveal.get_by_role("heading")).to_be_visible()
            first=seeds_snapshot(page)
            one_pack(before,first)
            page.wait_for_timeout(2200)  # Ensure the original intro is over, not the motion under test.
            hashes=[]
            for _ in range(4):
                hashes.append(canvas.evaluate("c=>c.toDataURL('image/png')"))
                page.wait_for_timeout(275)
            variants=len(set(hashes))
            if baseline:
                print("BASELINE idle frames",variants,"reduced",reduced,"replay",find_button(reveal,r"^Повторить$").count())
                continue
            assert (variants == 1 if reduced else variants >= 2),(reduced,variants)
            expect(find_button(reveal,r"^Повторить$")).to_have_count(0)
            capture(page,pics,"seed-idle-reduced" if reduced else "seed-idle")
            more=find_button(reveal,r"^Открыть ещё")
            expect(more).to_be_enabled()
            more.evaluate("""b=>{
              b.focus();
              b.click();
              b.click();  // duplicate events from the same render must not roll twice
            }""")
            if not reduced:
                expect(skip).to_be_visible()
                skip.press("Enter")
            expect(reveal.get_by_role("heading")).to_be_visible()
            second=seeds_snapshot(page)
            one_pack(first,second)
            assert second[0]==11  # Ignored duplicate despite enough drops for another pack.
            page.wait_for_timeout(340)
            expect(more).to_be_enabled()
            more.press("Enter")
            if not reduced:
                expect(skip).to_be_visible()
                skip.press("Enter")
            final=seeds_snapshot(page)
            one_pack(second,final)
            assert final[0]==1
            if more.count():
                expect(more).to_be_disabled()
                more.evaluate("b=>b.click()")
            expect(reveal.get_by_text(re.compile("Не хватает капель",re.I))).to_be_visible()
            assert final==seeds_snapshot(page)
            page.keyboard.press("Escape")
            expect(page.get_by_role("dialog",name="Семена")).to_be_visible()
            expect(find_button(page.get_by_role("dialog",name="Семена"),r"^Закрыть$")).to_be_focused()
            assert final==seeds_snapshot(page)
            assert page.evaluate("QA.attempts")==0
            assert not errors,errors
            print("REVEAL",("reduced" if reduced else "idle"),variants,"distinct images; one pack per activation; duplicate event and insufficient funds ignored; escape focus restored",flush=True)
        finally:
            ctx.close()

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--base",default=os.getenv("BLOOM_URL","http://127.0.0.1:3196"))
    parser.add_argument("--variants",default="/,/?view=calm,/?view=path")
    parser.add_argument("--pics")
    parser.add_argument("--only",choices=["all","home","reveal","baseline"],default="all")
    args=parser.parse_args()
    base=args.base.rstrip("/")
    assert urlsplit(base).hostname in ("127.0.0.1","localhost"), "Use an isolated loopback build"
    variants=list(zip(["today","calm","path"],args.variants.split(",")))
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True,args=["--mute-audio","--use-fake-device-for-media-stream","--disable-background-networking"])
        if args.only in ("all","home"):
            check_home(browser,base,variants,args.pics)
            check_paths(browser,base,variants[0][1],args.pics)
            check_calendar(browser,base)
        if args.only in ("all","reveal","baseline"):
            check_reveal(browser,base,args.pics,baseline=args.only=="baseline")
        browser.close()
