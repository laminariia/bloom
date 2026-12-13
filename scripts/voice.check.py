"""Run with Python Playwright and Chrome against a locally served Bloom export.

Chrome plays the actual MP3s. Only the OS speech fallback is mocked. No camera,
microphone or external HTTP requests are allowed.
"""
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("BLOOM_URL", "http://127.0.0.1:3182/bloom").rstrip("/")
origin = urlsplit(BASE)
if origin.scheme != "http" or origin.hostname not in ("127.0.0.1", "localhost"):
    raise ValueError("BLOOM_URL must be a local HTTP server")

PROBE = """
window.probe = {
  players: [], started: [], ended: [], overlap: false, mediaRequests: 0,
  spoken: [], line: null, cancelled: 0, ruInstalled: true,
  active() { return this.players.filter(p => !p.paused && !p.ended); }
};
navigator.mediaDevices.getUserMedia = async () => {
  probe.mediaRequests++;
  throw new Error("Camera/microphone blocked by smoke test");
};
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function(...args) {
  if (probe.line || probe.active().some(p => p !== this)) probe.overlap = true;
  const url = this.dataset.bloomClip;
  probe.players.push(this);
  this.addEventListener("playing", () => probe.started.push(url), {once: true});
  this.addEventListener("ended", () => probe.ended.push(url), {once: true});
  return play.apply(this, args);
};
window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
Object.defineProperty(window, "speechSynthesis", {value: {
  getVoices: () => [
    {lang: "ru-RU", localService: false},
    ...(probe.ruInstalled ? [{lang: "ru-RU", localService: true}] : []),
    {lang: "en-US", localService: true}
  ],
  speak: line => {
    if (probe.line || probe.active().length) probe.overlap = true;
    probe.spoken.push({text: line.text, voice: line.voice, lang: line.lang});
    probe.line = line;
  },
  cancel: () => {
    probe.cancelled++;
    const previous = probe.line;
    probe.line = null;
    setTimeout(() => previous?.onerror?.({error: "interrupted"}), 0);
  }
}});
"""


def playing(page, clip, count=1):
    page.wait_for_function(
        """([url, count]) => probe.started.filter(s => s === url).length === count &&
           probe.active().length === 1 && probe.active()[0].dataset.bloomClip === url""",
        arg=[clip, count], timeout=10000,
    )


def calibrate(page, movement=None):
    slider = page.locator("#test-amount")
    expect(page.get_by_role("heading", name="Рука в покое")).to_be_visible()
    expect(slider).to_have_value("0")
    if movement:
        playing(page, "rest")
    page.get_by_role("button", name="Измерить покой").click()
    measure = page.get_by_role("button", name="Измерить движение")
    expect(measure).to_be_visible(timeout=10000)
    if movement:
        playing(page, f"range-{movement}")
    slider.fill("80")
    measure.click()
    start = page.get_by_role("button", name="Начать упражнение")
    expect(start).to_be_visible(timeout=10000)
    expect(page.get_by_text("Синтетический размах")).to_be_visible()
    start.click()


def check(browser, width, height, arm, side):
    page = browser.new_page(viewport={"width": width, "height": height}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(PROBE)

    def local_only(route):
        url = urlsplit(route.request.url)
        if (url.scheme, url.netloc) != (origin.scheme, origin.netloc):
            errors.append(f"Blocked external request to {url.hostname}")
            route.abort()
        elif route.request.url == f"{BASE}/voice/ru.json":
            response = route.fetch()
            bundle = response.json()
            bundle["tracks"].pop(f"water-{side}")
            route.fulfill(json=bundle)
        else:
            route.continue_()

    page.route("**/*", local_only)
    # Test both entry points: normal navigation plus the shared camera-free link.
    page.goto(BASE + ("/" if width > 500 else "/session/?test=1"))
    original = page.evaluate("localStorage.getItem('bloom.garden.v1')")
    if width > 500:
        page.get_by_role("link", name="Начать занятие").click()
        page.get_by_role("button", name="Нет камеры").click()
    page.get_by_role("button", name=f"{arm} рука").click()
    toggle = page.get_by_role("button", name="Автоозвучка упражнений")
    expect(toggle).to_be_in_viewport(ratio=1)
    expect(toggle).to_have_attribute("aria-pressed", "false")
    toggle.press("Space")
    expect(toggle).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Короткая разминка").click()

    calibrate(page, "handToMouth")
    listen = page.get_by_role("button", name="Прослушать упражнение")
    expect(page.get_by_role("heading", name="Поднесите руку ко рту")).to_be_visible()
    expect(listen).to_be_in_viewport(ratio=1)
    expect(toggle).to_be_in_viewport(ratio=1)
    drink = f"drink-{side}"
    playing(page, drink)
    listen.press("Enter")
    playing(page, drink, 2)
    page.get_by_role("button", name="Пауза", exact=True).click()
    expect(listen).to_be_disabled()
    page.wait_for_function("!probe.active().length")
    page.get_by_role("button", name="Продолжить", exact=True).click()
    expect(listen).to_be_enabled()
    assert page.evaluate("!probe.active().length && !probe.spoken.length")

    toggle.click()
    expect(toggle).to_have_attribute("aria-pressed", "false")
    listen.click()
    playing(page, drink, 3)
    # Verify a real decoder 'ended' event without waiting at normal speaking speed.
    page.evaluate("probe.active()[0].playbackRate = 4")
    page.wait_for_function("url => probe.ended.includes(url)", arg=drink)
    listen.click()
    playing(page, drink, 4)
    page.get_by_role("button", name="Пропустить", exact=True).click()
    expect(page.get_by_role("heading", name="Рука в покое")).to_be_visible()
    assert page.evaluate("!probe.active().length && !probe.spoken.length")

    # The second step must measure its own range and use only a local voice if its clip is missing.
    calibrate(page)
    expect(page.get_by_role("heading", name="Полейте грядку")).to_be_visible()
    page.evaluate("probe.ruInstalled = false")
    listen.click()
    expect(page.get_by_role("status").filter(has_text="Не найден русский голос")).to_be_visible()
    assert page.evaluate("!probe.spoken.length")
    page.evaluate("probe.ruInstalled = true")
    listen.click()
    page.wait_for_function("probe.spoken.length === 1")
    listen.click()
    page.wait_for_function("probe.spoken.length === 2 && probe.cancelled === 1")
    for line in page.evaluate("probe.spoken"):
        assert line["voice"]["localService"] and line["voice"]["lang"] == line["lang"] == "ru-RU"
        assert line["text"].startswith(f"{arm} рука.") and "в сторону" in line["text"]

    page.get_by_role("button", name="Завершить занятие", exact=True).click()
    expect(page.get_by_role("link", name="Начать занятие")).to_be_visible()
    assert page.evaluate("!probe.line && probe.cancelled === 2 && !probe.active().length")
    assert page.evaluate("!probe.overlap && !probe.mediaRequests")
    assert page.evaluate("localStorage.getItem('bloom.garden.v1')") == original
    assert not errors, errors
    print(f"Voice playback, calibration and offline fallback passed at {width}px ({side})")
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    check(browser, 1366, 768, "Левая", "left")
    check(browser, 375, 840, "Правая", "right")
    browser.close()
