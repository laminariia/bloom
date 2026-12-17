"""Draw, settle, continuously idle, and buy exactly one new seed per activation."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

url = os.environ.get("BLOOM_URL", "http://127.0.0.1:3198/").rstrip("/")
assert urlsplit(url).hostname in ("127.0.0.1", "localhost")
garden = os.environ.get("BLOOM_GARDEN_PATH", "/garden/")
shots = Path(os.environ.get("BLOOM_VISUALS", Path.cwd() / ".bloom-cache" / "cinematics"))
shots.mkdir(parents=True, exist_ok=True)
kinds = {"strawberry":"Клубника","starfruit":"Звёздный плод","sunflower":"Подсолнух","lantern":"Гриб-фонарь","frost":"Ледяная роза","orbit":"Садовая туманность"}

def browser_context(browser, width, height, reduced):
    ctx = browser.new_context(viewport={"width":width,"height":height},reduced_motion="reduce" if reduced else "no-preference")
    ctx.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).hostname==urlsplit(url).hostname else r.abort())
    ctx.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>{throw Error('unexpected physical camera request')};""")
    return ctx

def run(browser, phone=False, reduced=False):
    width,height=(375,812) if phone else (1366,840)
    with browser_context(browser,width,height,reduced) as ctx:
        errors=[]
        p=ctx.new_page()
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.goto(url+garden+"?demo=1")
        p.get_by_role("button",name="Панель защиты").click()
        launch=p.get_by_role("button",name="Показать выпадение")
        keys=["orbit","frost"] if phone or reduced else list(kinds)
        for kind in keys:
            p.get_by_label("Семя для показа").select_option(kind)
            launch.click()
            dialog=p.locator('dialog[data-kind="'+kind+'"]')
            expect(dialog).to_be_visible()
            if not reduced:
                expect(dialog.locator("[data-cinematic-chapter]")).to_be_visible()
                if kind!="frost" or phone:
                    p.keyboard.press("Escape")
            expect(dialog.get_by_role("heading",name=kinds[kind])).to_be_visible(timeout=9000)
            if kind in ("orbit","frost"):
                dialog.screenshot(path=str(shots/f"{kind}-{width}-{'still' if reduced else 'final'}.png"))
            p.wait_for_timeout(1250)
            canvas=dialog.locator("canvas")
            first=canvas.evaluate("el=>el.toDataURL()")
            p.wait_for_timeout(330)
            changed=first!=canvas.evaluate("el=>el.toDataURL()")
            assert changed is not reduced, (kind, "reduced-motion redraw or frozen idle")
            if phone and not reduced and kind=="orbit":
                # Chrome does not mark a new headless tab hidden. Inject just
                # the visibility transition to check cancellation and restart.
                p.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))")
                frozen=canvas.evaluate("el=>el.toDataURL()")
                p.wait_for_timeout(430)
                assert frozen==canvas.evaluate("el=>el.toDataURL()")
                p.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
                p.wait_for_timeout(430)
                assert frozen!=canvas.evaluate("el=>el.toDataURL()")
            expect(dialog.get_by_role("button",name="Повторить",exact=True)).to_have_count(0)
            expect(dialog.get_by_role("button",name="Открыть ещё",exact=True)).to_be_visible()
            assert dialog.evaluate("d=>d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight"),("overflow",kind,width)
            p.keyboard.press("Escape")
            expect(launch).to_be_focused()
        assert not errors,errors
        print(width,"static" if reduced else "live",len(keys),"scenes OK",flush=True)

def paid(browser):
    # Fresh profile and fixed random draw => same cultivar to prove id-driven restart.
    with browser_context(browser,375,812,True) as ctx:
        ctx.add_init_script("""const k='bloom.garden.v1';
        if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({version:1,farm:{drops:30}}));
        Math.random=()=>0;""")
        p=ctx.new_page();p.goto(url+garden)
        p.get_by_role("button",name="Семена",exact=True).click()
        p.get_by_role("button",name="Открыть пакет",exact=False).click()
        dialog=p.locator('dialog[data-kind="strawberry"]')
        expect(dialog.get_by_role("heading",name="Клубника")).to_be_visible()
        read=lambda: p.evaluate("""()=>{const s=JSON.parse(localStorage.getItem('bloom.garden.v1'));
            return [s.farm.drops,s.farm.seeds.strawberry]}""")
        first=read()
        assert first[0]==20,first
        next_pack=dialog.get_by_role("button",name="Открыть ещё",exact=True)
        next_pack.dblclick(delay=20)
        assert read()==[10,first[1]+1],("double click purchased more than one pack",first,read())
        expect(next_pack).to_be_enabled()
        p.wait_for_timeout(325)
        next_pack.click()
        expect(next_pack).to_be_disabled()
        expect(dialog.get_by_text("Не хватает капель",exact=False)).to_be_visible()
        assert read()==[0,first[1]+2],(first,read())
        p.wait_for_timeout(325)
        assert read()==[0,first[1]+2]
        p.keyboard.press("Escape")
        expect(p.locator("dialog[open] [data-dialog-close]")).to_be_focused()
        print("Paid next seed, repeated cultivar, zero balance, focus OK",flush=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",headless=True)
    try:
        run(browser); run(browser,True); run(browser,True,True); paid(browser)
    finally:
        browser.close()
