"""Проверка собранной страницы в Chrome. Запуск: python3 -m pytest tests/test_ui.py -q"""
import json, os, pathlib, re
import pytest
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "dist" / "index.html").as_uri()
SHOTS = ROOT / "tests" / "shots"
SHOTS.mkdir(exist_ok=True)

TG_STUB = """
window.__tgCalls = [];
window.Telegram = { WebApp: {
  initData: 'user=%7B%22id%22%3A1%7D&auth_date=1&hash=x', initDataUnsafe: { start_param: window.__startParam || '' },
  ready(){}, expand(){}, disableVerticalSwipes(){},
  openTelegramLink(u){ window.__tgCalls.push(['link', u]); },
  HapticFeedback: { notificationOccurred(){} },
  BackButton: { _cb:null, shown:false, show(){ this.shown = true; }, hide(){ this.shown = false; }, onClick(f){ this._cb = f; } }
} };
"""

@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True)
        yield b
        b.close()

def open_page(browser, width=390, height=844, tg=False, scheme="light", init=None, start=""):
    ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme=scheme, device_scale_factor=2,
                              permissions=["clipboard-read", "clipboard-write"])
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "telegram" not in m.text.lower() and "ERR_" not in m.text else None)
    if tg:
        page.route("**/telegram-web-app.js", lambda r: r.fulfill(content_type="application/javascript", body=f"window.__startParam={json.dumps(start)};" + TG_STUB))
    else:
        page.route("**/telegram-web-app.js", lambda r: r.abort())
    if init:
        page.add_init_script(init)
    page.goto(URL)
    page.wait_for_selector(".head, .title")
    page.errors = errors
    return page

def fill(page, key, value):
    page.fill(f'[data-k="{key}"]', value)

def out(page, key):
    return page.inner_text(f'[data-o="{key}"]').replace("\u00a0", " ")

def open_tool(page, tab, tool):
    page.click(f'[data-tab="{tab}"]')
    page.click(f'[data-tool="{tool}"]')
    page.wait_for_selector(".title")

TOOLS = {"smeta": ["itog", "index", "ks"], "pto": ["aktcheck", "aosr", "gsn"], "eng": ["metal", "beton", "kirpich", "elektro"]}

def test_all_tools_open_without_errors(browser):
    page = open_page(browser)
    ids = page.evaluate("window.__szl.tools")
    assert sorted(ids) == sorted(sum(TOOLS.values(), []))
    for tab, tools in TOOLS.items():
        for t in tools:
            open_tool(page, tab, t)
            body = page.inner_text("body")
            assert "NaN" not in body and "Infinity" not in body and "undefined" not in body, t
            page.click(".back")
            page.wait_for_selector(".head")
    assert page.errors == []

def test_itog_control_values(browser):
    page = open_page(browser)
    open_tool(page, "smeta", "itog")
    assert out(page, "total") == "—"
    for k, v in dict(pz="1 000 000", fot="200000", nr="100", sp="50", vrem="1,8", zim="2.2", nepred="2").items():
        fill(page, k, v)
    assert out(page, "smr") == "1 300 000,00 ₽"
    assert out(page, "zim") == "29 114,80 ₽"
    assert out(page, "nds") == "303 504,32 ₽"
    assert out(page, "total") == "1 683 069,42 ₽"
    fill(page, "pz", "abc")
    assert out(page, "total") == "—"
    assert "NaN" not in page.inner_text("body")
    assert page.errors == []

def test_values_survive_reload(browser):
    page = open_page(browser)
    open_tool(page, "smeta", "itog")
    fill(page, "pz", "500")
    page.wait_for_timeout(400)
    page.reload()
    page.wait_for_selector(".head")
    assert page.get_attribute('[data-tab="smeta"]', "aria-selected") == "true"
    page.click('[data-tool="itog"]')
    assert page.input_value('[data-k="pz"]') == "500"
    assert out(page, "total") == "610,00 ₽"

def test_share_copies_outside_telegram(browser):
    page = open_page(browser)
    open_tool(page, "smeta", "itog")
    fill(page, "pz", "1000")
    page.click(".btn.primary")
    page.wait_for_selector("#toast.on")
    clip = page.evaluate("navigator.clipboard.readText()")
    assert "Всего — 1 220,00" in clip.replace("\u00a0", " ")
    assert "t.me/smeta_pod_lupoy_bot?startapp=itog" in clip

def test_share_in_telegram_opens_share_link(browser):
    page = open_page(browser, tg=True)
    open_tool(page, "smeta", "itog")
    assert page.locator(".back").count() == 0
    assert page.evaluate("Telegram.WebApp.BackButton.shown") is True
    fill(page, "pz", "1000")
    page.click(".btn.primary")
    calls = page.evaluate("window.__tgCalls")
    assert calls and calls[0][1].startswith("https://t.me/share/url?url=")
    assert "startapp%3Ditog" in calls[0][1]
    page.evaluate("Telegram.WebApp.BackButton._cb()")
    page.wait_for_selector(".head")
    assert page.evaluate("Telegram.WebApp.BackButton.shown") is False
    assert page.errors == []

def test_start_param_opens_tool(browser):
    page = open_page(browser, tg=True, start="metal")
    assert "Металл" in page.inner_text(".title")

def test_storage_that_throws_does_not_break(browser):
    init = """
    const bad = { getItem(){ throw new Error('no'); }, setItem(){ throw new Error('no'); }, removeItem(){ throw new Error('no'); } };
    Object.defineProperty(window, 'localStorage', { get(){ return bad; } });
    Object.defineProperty(window, 'sessionStorage', { get(){ return bad; } });
    """
    page = open_page(browser, init=init)
    open_tool(page, "smeta", "itog")
    fill(page, "pz", "1000")
    assert out(page, "total") == "1 220,00 ₽"
    assert page.errors == []

def test_metal_spec_and_narrow_screen(browser):
    page = open_page(browser, width=320, height=640)
    no_overflow = "document.documentElement.scrollWidth <= document.documentElement.clientWidth"
    assert page.evaluate(no_overflow)
    open_tool(page, "eng", "metal")
    fill(page, "len", "11,7"); fill(page, "qty", "100")
    assert out(page, "unit") == "0,888 кг"
    assert out(page, "tot") == "1 038,96 кг"
    for _ in range(40):
        page.click(".btn.add")
    assert page.locator(".srow").count() == 40
    assert out(page, "sum") == "41 558,4 кг = 41,558 т"
    assert page.evaluate(no_overflow)
    page.select_option('[data-k="kind"]', "sheet")
    for k, v in dict(t="10", a="1,5", b="6", qty="2").items():
        fill(page, k, v)
    assert out(page, "tot") == "1 413 кг"
    page.click(".srow .x")
    assert page.locator(".srow").count() == 39
    for tab, tools in TOOLS.items():
        for t in tools:
            page.click(".back"); page.wait_for_selector(".head")
            open_tool(page, tab, t)
            assert page.evaluate(no_overflow), t
    assert page.errors == []

def test_engineer_tools_control_values(browser):
    page = open_page(browser)
    open_tool(page, "eng", "beton")
    for k, v in dict(a="10", b="8", h="0,3").items():
        fill(page, k, v)
    assert out(page, "v") == "24 м³"
    page.click(".btn.add"); fill(page, "reserve", "2")
    assert out(page, "res") == "24,48 м³" and out(page, "mix") == "3"
    page.click(".back"); open_tool(page, "eng", "kirpich")
    for k, v in dict(len="10", hgt="3", open="2").items():
        fill(page, k, v)
    assert out(page, "cnt") == "2 798 шт"
    page.click(".btn.add")
    assert page.locator('.sum [data-o="res"]').last.inner_text().replace("\u00a0", " ") == "2 938 шт"
    page.select_option('[data-k="brick"]', "07nf")
    assert page.locator('[data-k="th"] option').count() == 1
    page.click(".back"); open_tool(page, "eng", "elektro")
    fill(page, "p", "10"); fill(page, "u3", "380")
    assert out(page, "i") == "16,88 А" and out(page, "s") == "1,5 мм²" and out(page, "a") == "19 А"
    page.click('.seg [data-v="drop"]')
    assert page.input_value('[data-k="di"]') == "16,88"
    fill(page, "dl", "50"); fill(page, "du", "380")
    assert out(page, "dv") == "9,21 В" and out(page, "pct") == "2,42 %"
    page.click('.seg [data-v="spec"]')
    fill(page, "mark", "ВВГнг(А)-LS 3×2,5"); fill(page, "clen", "120"); fill(page, "lines", "2"); fill(page, "cres", "5")
    page.click(".btn.add")
    fill(page, "clen", "48"); fill(page, "lines", "1"); fill(page, "cres", "0")
    page.click(".btn.add")
    assert out(page, "total") == "300 м"
    assert page.errors == []

def test_generator_forwards_launch_hash_when_enabled(browser):
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.route("**/telegram-web-app.js", lambda r: r.fulfill(content_type="application/javascript", body=TG_STUB))
    seen = []
    page.route("https://aosr-generator-0lh2.onrender.com/**", lambda r: (seen.append(r.request.url), r.fulfill(content_type="text/html", body="<p id=ok>docs</p>")))
    page.add_init_script("window.__szlDocs = {aosr: true, gsn: false};")
    page.goto(URL + "#tgWebAppData=abc%3D1&tgWebAppVersion=8.0")
    page.click('[data-tab="pto"]')
    assert "для подписчиков канала" in page.inner_text('[data-tool="aosr"]')
    page.click('[data-tool="aosr"]')
    page.click(".btn.primary")
    page.wait_for_selector("#ok")
    assert page.url == "https://aosr-generator-0lh2.onrender.com/#tgWebAppData=abc%3D1&tgWebAppVersion=8.0"

def test_locked_tool_says_unavailable_while_docs_server_is_down(browser):
    page = open_page(browser, tg=True)
    page.click('[data-tab="pto"]')
    assert "временно недоступно" in page.inner_text('[data-tool="aosr"]')
    page.click('[data-tool="aosr"]')
    assert "временно недоступен" in page.inner_text(".warn")
    assert page.locator(".btn").count() == 1 and "Подписаться" in page.inner_text(".btn.primary")
    assert page.errors == []

def test_checklist_points_to_channel_post_until_server_serves_it(browser):
    page = open_page(browser, tg=True)
    page.click('[data-tab="pto"]')
    tile = page.inner_text('[data-tool="gsn"]')
    assert "в комментариях" in tile and "временно недоступно" not in tile
    page.click('[data-tool="gsn"]')
    body = page.inner_text(".panel.locked")
    assert "в комментариях" in body and "Получить чек-лист" not in body
    page.click(".btn.primary")
    assert ["link", "https://t.me/smeta_pod_lupoy/54"] in page.evaluate("window.__tgCalls")
    assert page.errors == []

def test_checklist_opens_docs_page_once_server_serves_it(browser):
    page = open_page(browser, tg=True, init="window.__szlDocs = {aosr: true, gsn: true};")
    page.click('[data-tab="pto"]')
    assert "для подписчиков канала" in page.inner_text('[data-tool="gsn"]')
    page.click('[data-tool="gsn"]')
    assert "Получить чек-лист" in page.inner_text(".panel.locked")
    assert page.errors == []
