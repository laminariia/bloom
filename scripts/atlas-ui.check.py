"""Exercise Atlas spoiler protection and persistence in a disposable browser."""
import os
from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("BLOOM_URL", "http://127.0.0.1:3196").rstrip("/")
SPOILERS = ("Подсолнух", "Гриб-фонарь", "Ледяная роза", "Садовая туманность")

def atlas(page):
    page.get_by_role("button", name="Семена", exact=True).click()
    panel = page.get_by_role("dialog", name="Семена", exact=True)
    panel.get_by_role("button", name="Атлас растений").click()
    collection = panel.locator("#farm-atlas")
    expect(collection).to_be_visible()
    return panel, collection

def run(browser, viewport):
    page = browser.new_page(viewport=viewport, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        page.goto(BASE + "/garden/")
        panel, collection = atlas(page)
        expect(collection.get_by_role("img", name="Неоткрытое растение")).to_have_count(4)
        expect(collection.locator("canvas")).to_have_count(2)
        expect(collection.get_by_text("Клубника", exact=True)).to_be_visible()
        expect(collection.get_by_text("Звёздный плод", exact=True)).to_be_visible()
        for spoiler in SPOILERS:
            assert spoiler not in panel.inner_html(), spoiler
            assert spoiler not in panel.aria_snapshot(), spoiler
        for group, number in (("common", "80"), ("uncommon", "12"), ("rare", "7,5"), ("mythic", "0,5")):
            expect(collection.locator(f'[data-atlas-group="{group}"] strong')).to_contain_text(number)

        page.evaluate("Math.random = () => 0.9999")
        panel.get_by_role("button", name="Открыть пакет · 10 капель").click()
        reveal = page.get_by_role("dialog", name="Садовая туманность")
        expect(reveal).to_be_visible()
        reveal.get_by_role("button", name="К саду").click()
        expect(collection.get_by_text("Садовая туманность", exact=True)).to_be_visible()
        expect(collection.get_by_role("img", name="Неоткрытое растение")).to_have_count(3)
        page.reload()
        _, collection = atlas(page)
        expect(collection.get_by_text("Садовая туманность", exact=True)).to_be_visible()
        expect(collection.get_by_role("img", name="Неоткрытое растение")).to_have_count(3)
        save = page.evaluate("localStorage.getItem('bloom.garden.v1')")
        page.goto(BASE + "/garden/?demo=1")
        _, demo_atlas = atlas(page)
        expect(demo_atlas.get_by_role("img", name="Неоткрытое растение")).to_have_count(0)
        expect(demo_atlas.locator('[data-atlas-group="rare"] strong')).to_contain_text("11,25")
        assert page.evaluate("localStorage.getItem('bloom.garden.v1')") == save
        assert not errors, errors
        print(f"atlas UI: {viewport['width']} × {viewport['height']} passed")
    finally:
        page.close()

if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", args=["--disable-background-networking"])
        for size in ({"width": 1366, "height": 840}, {"width": 375, "height": 812}):
            run(browser, size)
        browser.close()
