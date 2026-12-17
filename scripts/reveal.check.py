"""Snapshot cinematic milestones on demo data. BLOOM_URL must be a loopback preview."""
import os, time, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

url=os.environ.get("BLOOM_URL","http://127.0.0.1:3196/")
assert urlsplit(url).hostname in ("127.0.0.1","localhost")
out=Path(os.environ.get("BLOOM_VISUALS",Path.cwd()/".bloom-cache"/"cinematics"))
out.mkdir(parents=True,exist_ok=True)
kinds={"strawberry":"Клубника","starfruit":"Звёздный плод","sunflower":"Подсолнух","lantern":"Гриб-фонарь","frost":"Ледяная роза","orbit":"Садовая туманность"}
def run(browser,phone=False,reduce=False):
  width,height=(375,812) if phone else (1366,840)
  c=browser.new_context(viewport=dict(width=width,height=height),reduced_motion="reduce" if reduce else "no-preference")
  errors=[]; c.route("**/*",lambda r:r.continue_() if urlsplit(r.request.url).hostname==urlsplit(url).hostname else r.abort())
  c.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>{throw Error('unexpected real camera request')};""")
  p=c.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto(url.rstrip("/")+"/?demo=1")
  p.get_by_role("button",name="Панель защиты").click()
  launch=p.get_by_role("button",name="Показать выпадение")
  keys=["orbit","frost"] if phone or reduce else list(kinds)
  for k in keys:
    p.get_by_label("Семя для показа").select_option(k)
    launch.click()
    dialog=p.locator('dialog[data-kind="'+k+'"]')
    expect(dialog).to_be_visible()
    if not reduce:
      expect(dialog.locator("[data-cinematic-chapter]")).to_be_visible()
      if k in ("frost","orbit") and not phone:
        p.wait_for_timeout(1230)
        dialog.screenshot(path=str(out/f"{k}-{width}-summon.png"))
    else:
      expect(dialog.get_by_role("button",name="Повторить")).to_have_count(0)
    expect(dialog.get_by_role("heading",name=kinds[k])).to_be_visible(timeout=15000)
    if k in ("orbit","frost"):dialog.screenshot(path=str(out/f"{k}-{width}-{'still' if reduce else 'final'}.png"))
    # A stable final plate: no invisible full-screen render loop once the title has settled.
    p.wait_for_timeout(1450)
    canvas=dialog.locator("canvas")
    h=canvas.evaluate("el=>el.toDataURL()"); p.wait_for_timeout(220)
    assert h==canvas.evaluate("el=>el.toDataURL()"),k+" still redraws after settling"
    if not reduce:
      dialog.get_by_role("button",name="Повторить").click()
      p.keyboard.press("Escape")
      expect(dialog.get_by_role("heading",name=kinds[k])).to_be_visible()
    dialog.get_by_role("button",name="К саду").click()
    expect(launch).to_be_focused()
  assert not errors,errors
  print(width,"reduced" if reduce else "motion",len(keys),"scenes OK")
  c.close()
with sync_playwright() as pw:
  b=pw.chromium.launch(channel="chrome",headless=True)
  try:
    run(b); run(b,True); run(b,True,True)
  finally:b.close()
