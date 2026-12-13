"""Browser smoke test for the export using fictitious, isolated journal rows."""
import csv
import io
import os
from datetime import date
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("BLOOM_URL", "http://127.0.0.1:3182/bloom").rstrip("/")
origin = urlsplit(BASE)
assert origin.scheme == "http" and origin.hostname in ("localhost", "127.0.0.1")
fake = {
    "source": "camera", "date": "2026-06-10", "arm": "left", "action": "water",
    "movement": "abduction", "unit": "degrees", "measurementVersion": 1,
    "rest": 10, "max": 60, "targetLow": 45, "targetHigh": 60, "planned": 3,
    "reps": 3, "outcome": "completed", "activeMs": 15235, "trackedMs": 10733,
}
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(accept_downloads=True, service_workers="block", viewport={"width": 375, "height": 840})
    page.route("**/*", lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin.netloc else route.abort())
    page.goto(BASE + "/progress/")
    today = date.today()
    recent = {**fake, "date": today.isoformat(), "max": 56, "targetHigh": 56,
              "reps": 1, "outcome": "stopped"}
    page.evaluate("""([e, recent]) => {
      localStorage.setItem('bloom.garden.v1', JSON.stringify({
        version: 1, journal: {version: 1, entries: [e, recent, {...e,date:'2026-06-11',source:'demo'}]}
      }));
    }""", [fake, recent])
    page.reload()
    expect(page.get_by_role("heading", name="Журнал упражнений")).to_be_visible()
    expect(page.get_by_text("Размах за первый и последний день", exact=False)).to_be_visible()
    page.get_by_label("Период журнала").select_option("7")
    page.get_by_role("button", name="Посмотреть отчёт").click()
    expect(page.get_by_text("1 из 1", exact=True)).to_be_visible()
    with page.expect_download() as download:
        page.get_by_role("button", name="Скачать CSV").click()
    assert download.value.suggested_filename == "bloom-activity.csv"
    text = download.value.path().read_text(encoding="utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(text), delimiter=";"))
    assert len(rows) == 1 and today.strftime("%d.%m.%Y") in text and "11.06.2026" not in text
    assert rows[0]["Итог"] == "Остановлено" and rows[0]["Повторов засчитано"] == "1"
    page.get_by_label("Период журнала").select_option("all")
    expect(page.get_by_role("button", name="Скачать CSV")).to_have_count(0)
    page.get_by_role("button", name="Посмотреть отчёт").click()
    expect(page.get_by_text("2 из 2", exact=True)).to_be_visible()
    page.goto(BASE + "/")
    expect(page.get_by_role("heading", name="Следы в саду")).to_be_visible()
    expect(page.get_by_role("list", name="Последние семь дней").get_by_text("отмечено занятие", exact=False)).to_have_count(1)
    page.goto(BASE + "/progress/")
    assert "Полейте грядку" in text and all(word not in text for word in ("landmarks", "source", "camera"))
    page.on("dialog", lambda d: d.accept())
    page.get_by_role("button", name="Удалить журнал").click()
    expect(page.get_by_role("button", name="Посмотреть отчёт")).to_have_count(0)
    assert page.evaluate("JSON.parse(localStorage.getItem('bloom.garden.v1')).journal.entries.length") == 0
    print("Journal and garden UI: period-scoped CSV, comparison, demo exclusion, one sprout for a shortened session and explicit deletion passed")
    browser.close()
