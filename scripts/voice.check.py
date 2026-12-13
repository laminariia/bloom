"""Camera-free speech lifecycle smoke test against a served Bloom build.

Requires Python Playwright and Chrome. BLOOM_URL may override the default.
The mock verifies browser requests, not audible playback.
"""
import os

from playwright.sync_api import sync_playwright, expect

BASE = os.getenv("BLOOM_URL", "http://127.0.0.1:3181/bloom").rstrip("/")
assert BASE.startswith(("http://127.0.0.1:", "http://localhost:"))
MOCK = """
window.spoken = [];
window.cancelled = 0;
window.ruInstalled = true;
window.activeLine = null;
window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
Object.defineProperty(window, "speechSynthesis", {value: {
  getVoices: () => [
    {lang: "ru-RU", localService: false},
    ...(ruInstalled ? [{lang: "ru-RU", localService: true}] : []),
    {lang: "en-US", localService: true}
  ],
  speak: (line) => {
    spoken.push({text: line.text, lang: line.lang, local: line.voice.localService});
    window.activeLine = line;
  },
  cancel: () => {
    window.cancelled++;
    window.activeLine = null;
  }
}});
"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for width in (1366, 375):
        page = browser.new_page(viewport={"width": width, "height": 840})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(MOCK)
        page.goto(BASE + "/session/?test=1")
        page.get_by_role("button", name="Левая рука").click()
        toggle = page.get_by_role("button", name="Автоозвучка упражнений")
        expect(toggle).to_have_attribute("aria-pressed", "false")
        toggle.click()
        page.get_by_role("button", name="Короткая разминка").click()
        listen = page.get_by_role("button", name="Прослушать упражнение")
        expect(listen).to_be_visible()
        page.wait_for_function("spoken.length === 1")
        first = page.evaluate("spoken[0]")
        assert first["local"] and first["lang"] == "ru-RU" and "Пить не нужно" in first["text"]
        listen.click()
        assert page.evaluate("spoken.length === 2 && cancelled === 1")
        page.get_by_role("button", name="Пауза", exact=True).click()
        expect(listen).to_be_disabled()
        page.wait_for_function("activeLine === null && cancelled === 2")
        page.get_by_role("button", name="Продолжить", exact=True).click()
        expect(listen).to_be_enabled()
        assert page.evaluate("spoken.length === 2")
        page.get_by_role("button", name="Пропустить", exact=True).click()
        page.wait_for_function("spoken.length === 3")
        assert "лейкой" in page.evaluate("spoken[2].text")
        toggle.click()
        page.wait_for_function("activeLine === null")
        page.evaluate("ruInstalled = false")
        listen.click()
        expect(page.get_by_role("status").filter(has_text="Не найден русский голос")).to_be_visible()
        page.evaluate("ruInstalled = true")
        listen.click()
        page.wait_for_function("spoken.length === 4")
        page.get_by_role("button", name="Завершить занятие", exact=True).click()
        page.wait_for_function("activeLine === null")
        assert not errors, errors
        print(f"Voice flow passed at {width}px")
        page.close()
    browser.close()
