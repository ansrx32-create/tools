import pathlib, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "dist" / "index.html").as_uri()
OUT = ROOT / "tests" / "shots"; OUT.mkdir(exist_ok=True)
def fill(p, d):
    for k, v in d.items(): p.fill(f'[data-k="{k}"]', v)
def run(scheme):
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome", headless=True)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, color_scheme=scheme, device_scale_factor=2)
        p = ctx.new_page(); p.route("**/telegram-web-app.js", lambda r: r.abort()); p.goto(URL)
        def shot(name, full=True): p.screenshot(path=str(OUT / f"{scheme}-{name}.png"), full_page=full)
        def tool(tab, t): 
            if p.locator(".back").count(): p.click(".back")
            p.click(f'[data-tab="{tab}"]'); p.click(f'[data-tool="{t}"]')
        shot("home-smeta", False); p.click('[data-tab="pto"]'); shot("home-pto", False); p.click('[data-tab="eng"]'); shot("home-eng", False)
        tool("smeta", "itog"); fill(p, dict(pz="1 000 000", fot="200 000", nr="100", sp="50", vrem="1,8", zim="2,2", nepred="2")); shot("itog")
        tool("smeta", "index"); fill(p, dict(base="125 400", idx="8,52", smeta="12 500 000", contract="11 000 000", pos="348 200", sum="122 000")); shot("index")
        tool("smeta", "ks"); fill(p, dict(contract="10 000 000", before="3 000 000", period="2 000 000", adv="3 000 000", advOff="900 000", offPct="30", ret="5", net="1 639 344,26", nds="360 655,74")); shot("ks")
        tool("pto", "aktcheck"); [p.check(f'[data-c="{c}"]') for c in ("f1","f2","p1","p2","d1")]; shot("aktcheck")
        tool("pto", "aosr"); shot("aosr", False)
        tool("eng", "metal"); fill(p, dict(len="11,7", qty="100")); p.click(".btn.add")
        p.select_option('[data-k="kind"]', "angle"); fill(p, dict(len="6", qty="24")); p.click(".btn.add")
        p.select_option('[data-k="kind"]', "sheet"); fill(p, dict(t="10", a="1,5", b="6", qty="2")); p.click(".btn.add"); fill(p, dict(reserve="3")); p.wait_for_timeout(2400); shot("metal")
        tool("eng", "beton"); fill(p, dict(a="10", b="8", h="0,3")); p.click(".btn.add"); fill(p, dict(reserve="2")); p.wait_for_timeout(2400); shot("beton")
        tool("eng", "kirpich"); fill(p, dict(len="10", hgt="3", open="2")); p.click(".btn.add"); p.wait_for_timeout(2400); shot("kirpich")
        tool("eng", "elektro"); fill(p, dict(p="10")); shot("elektro-load")
        p.click('.seg [data-v="drop"]'); fill(p, dict(dl="50")); shot("elektro-drop")
        p.click('.seg [data-v="spec"]'); fill(p, dict(mark="ВВГнг(А)-LS 3×2,5", clen="120", lines="2", cres="5")); p.click(".btn.add"); fill(p, dict(mark="ВВГнг(А)-LS 5×10", clen="35")); p.click(".btn.add"); p.wait_for_timeout(2400); shot("elektro-spec")
        b.close()
for s in sys.argv[1:] or ["light", "dark"]: run(s)
