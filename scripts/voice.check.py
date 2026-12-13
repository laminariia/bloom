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
window.overlap = false;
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
    if (activeLine) window.overlap = true;
    spoken.push({text: line.text, lang: line.lang, local: line.voice.localService, voice: line.voice.lang});
    window.activeLine = line;
  },
  cancel: () => {
    window.cancelled++;
    const previous = activeLine;
    window.activeLine = null;
    // Edge reports interrupted utterances asynchronously, sometimes after a replay.
    setTimeout(() => previous?.onerror?.({error: "interrupted"}), 0);
  }
}});
"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    for width, height, arm in ((1366, 768, "Левая"), (375, 840, "Правая")):
        page = browser.new_page(viewport={"width": width, "height": height})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(MOCK)
        page.goto(BASE + "/")
        page.get_by_role("link", name="Начать занятие").click()
        page.get_by_role("button", name="Нет камеры").click()
        page.get_by_role("button", name=f"{arm} рука").click()
        toggle = page.get_by_role("button", name="Автоозвучка упражнений")
        expect(toggle).to_be_in_viewport(ratio=1)
        expect(toggle).to_have_attribute("aria-pressed", "false")
        toggle.press("Space")
        expect(toggle).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="Утро в саду").click()
        listen = page.get_by_role("button", name="Прослушать упражнение")
        skip = page.get_by_role("button", name="Пропустить", exact=True)
        expect(listen).to_be_in_viewport(ratio=1)
        expect(toggle).to_be_in_viewport(ratio=1)
        page.wait_for_function("spoken.length === 1")
        expect(page.get_by_role("heading", name="Поднесите руку ко рту")).to_be_visible()
        expect(page.get_by_text("Пить не нужно", exact=False)).to_be_visible()
        first = page.evaluate("spoken[0].text")
        assert "Пить не нужно" in first and "пустую руку ко рту" in first
        listen.press("Enter")
        assert page.evaluate("spoken.length === 2 && cancelled === 1 && activeLine.text === spoken[0].text")
        page.get_by_role("button", name="Пауза", exact=True).click()
        expect(listen).to_be_disabled()
        page.wait_for_function("activeLine === null && cancelled === 2")
        page.get_by_role("button", name="Продолжить", exact=True).click()
        expect(listen).to_be_enabled()
        assert page.evaluate("spoken.length === 2")
        skip.click()
        page.wait_for_function("spoken.length === 3")
        expect(page.get_by_role("heading", name="Полейте грядку")).to_be_visible()
        expect(listen).to_be_in_viewport(ratio=1)
        assert "в сторону" in page.evaluate("spoken[2].text")
        toggle.click()
        page.wait_for_function("activeLine === null")
        expect(toggle).to_have_attribute("aria-pressed", "false")
        page.evaluate("ruInstalled = false")
        listen.click()
        expect(page.get_by_role("status").filter(has_text="Не найден русский голос")).to_be_visible()
        assert page.evaluate("spoken.length === 3")
        page.evaluate("ruInstalled = true")
        listen.click()
        page.wait_for_function("spoken.length === 4")
        # A manual instruction must stop on skip even with auto-play disabled.
        skip.click()
        expect(page.get_by_role("heading", name="Сорвите яблоки")).to_be_visible()
        assert page.evaluate("activeLine === null && spoken.length === 4")
        toggle.click()
        page.wait_for_function("spoken.length === 5")
        same = "левым" if arm == "Левая" else "правым"
        assert f"перед {same} плечом" in page.evaluate("activeLine.text")
        skip.click()
        expect(page.get_by_role("heading", name="Смахните листья")).to_be_visible()
        other = "правом" if arm == "Левая" else "левом"
        leaf = page.evaluate("activeLine.text")
        assert f"на {other} плече" in leaf and "Коснитесь" in leaf and "Задержите" not in leaf
        skip.click()
        page.get_by_role("button", name="Едем на дачу").click()
        expect(page.get_by_role("heading", name="Пристегните ремень")).to_be_visible()
        expect(toggle).to_be_in_viewport(ratio=1)
        hip = "правого" if arm == "Левая" else "левого"
        assert f"у {hip} бедра" in page.evaluate("activeLine.text")
        expect(page.get_by_role("status").filter(has_text="Не удалось")).to_have_count(0)
        page.get_by_role("button", name="Завершить занятие", exact=True).click()
        expect(page.get_by_role("link", name="Начать занятие")).to_be_visible()
        assert page.evaluate("!activeLine && !overlap && spoken.length === 7 && cancelled === 7")
        for line in page.evaluate("spoken"):
            assert line["local"] and line["lang"] == line["voice"] == "ru-RU"
            assert line["text"].startswith(f"{arm} рука.") and "опустите" in line["text"]
        assert not errors, errors
        print(f"Voice flow passed at {width}px")
        page.close()
    browser.close()
