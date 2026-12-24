"""Pen, source picker and paused chart tests. Only use archived runs in a blank context."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from playwright.sync_api import sync_playwright
from geometry import chromium_path, BUNDLE

URL = os.getenv("CANVAS_URL", "http://127.0.0.1:4178")
STORE = "research-canvas-lab.v1"


def test_interaction(page, out):
    el = page.locator
    title = lambda s: page.get_by_title(s, exact=True).first
    wait = page.wait_for_timeout
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route(
        "**/*",
        lambda route: (
            route.continue_()
            if route.request.method == "GET"
            and route.request.url.startswith((URL + "/", "blob:", "data:"))
            else route.abort()
        ),
    )
    page.add_init_script(
        """if(top===window&&!localStorage.getItem('research-canvas-lab.v1'))localStorage.setItem('research-canvas-lab.v1',JSON.stringify({items:[],camera:{x:0,y:0,zoom:1},selected:''}))"""
    )
    page.set_default_timeout(5200)

    def items():
        return page.evaluate(
            "JSON.parse(localStorage.getItem('research-canvas-lab.v1')).items"
        )

    def snap(key):
        wait(300)
        page.screenshot(path=out / (key + ".png"))

    m = page.mouse

    def drag(x, y, dx, dy):
        m.move(x, y)
        m.down()
        m.move(x + dx, y + dy, steps=13)
        m.up()
        wait(130)

    def download(target, name):
        with page.expect_download(timeout=5000) as d:
            target.click()
        f = out / name
        d.value.save_as(f)
        return f

    page.goto(URL + "/?home")
    el(".exampleDesk").first.wait_for()
    snap("home")
    assert "RESEARCH STUDIO" not in el(".heroDesk").inner_text()
    el(".returnDesk").click()
    el(".dataset").click()
    el(".sourceBody nav").get_by_text("Design fixation").click()
    el(".records tbody tr").nth(17).wait_for()
    snap("sources")
    el(".sourceFoot").get_by_text("Cancel").click()
    assert "Research teams" in el(".dataset").inner_text()
    el(".dataset").click()
    el(".sourceBody nav").get_by_text("Design fixation").click()
    el(".sourceFoot").get_by_text("Use dataset").click()
    assert "Design fixation" in el(".dataset").inner_text()
    print("PASS preview, cancel, explicit dataset change", flush=True)
    title("Pen tool · B").click()
    m.click(480, 300)
    drag(650, 210, 76, 3)
    m.click(840, 360)
    m.click(710, 490)
    assert el(".penAnchor").count() == 4
    snap("pen")
    m.click(480, 300)
    wait(250)
    shape = items()[-1]
    assert shape["closed"] and len(shape["knots"]) == 4
    assert "C" in el("article.stroke path").first.get_attribute("d")
    title("Edit anchors").click()
    el(".addAnchor").first.wait_for(state="attached")
    mid = el(".addAnchor").first.evaluate(
        """p=>{let a=p.getPointAtLength(p.getTotalLength()/2).matrixTransform(p.getScreenCTM());return [a.x,a.y]}"""
    )
    m.click(*mid)
    wait(150)
    assert el(".penAnchor").count() == 5
    page.keyboard.press("Delete")
    wait(100)
    assert el(".penAnchor").count() == 4
    drag(710, 490, 52, -8)
    title("Finish path").click()
    el(".format").get_by_text("Fill", exact=True).click()
    wait(180)
    svg = download(title("Export SVG"), "pen.svg")
    assert (
        "C" in ET.parse(svg).find(".//{*}path").attrib["d"]
        and "#edff14" in svg.read_text()
    )
    assert items()[-1]["knots"] != shape["knots"]
    print(
        "PASS Bézier handles, anchor insertion, deletion, closed fill and SVG",
        flush=True,
    )
    page.keyboard.press("Delete")
    title("Home").click()
    el(".exampleDesk").first.click()
    chart = el('article[data-run="' + BUNDLE + '"]')
    chart.locator("iframe").wait_for()
    wait(1000)
    chart.get_by_title("Show execution").click()
    wait(300)
    snap("evidence")
    el(".inspect li").filter(has=el(".fileJump")).first.locator("summary").first.click()
    assert el(".inspect .fileJump").first.is_visible()
    title("Close details").click()
    chart.get_by_text("Inspect", exact=True).click()
    wait(350)
    box = chart.locator("iframe").bounding_box()
    x, y = box["x"], box["y"]
    frm = next(f for f in page.frames if BUNDLE in f.url)
    frm.evaluate(
        """()=>{const svg=document.querySelector('#viz svg');svg.setAttribute('data-test','test');const c=svg.querySelector('circle');c.setAttribute('r',11)}"""
    )
    title("Highlighter").click()
    drag(x + 175, y + 115, 110, 12)
    el(".shotLayer img").wait_for()
    snap("in-place")
    assert el(".shotLayer polyline").count() == 1
    title("Undo annotation").click()
    assert el(".shotLayer polyline").count() == 0
    title("Redo annotation").click()
    assert el(".shotLayer polyline").count() == 1
    title("Pen tool · B").click()
    m.click(x + 120, y + 70)
    drag(x + 280, y + 61, 48, 7)
    m.click(x + 370, y + 180)
    m.click(x + 120, y + 70)
    el(".shotLayer path").wait_for(state="attached")
    el(".saveShot").click()
    el("article.snapshot img").wait_for()
    wait(300)
    snap("saved")
    card = next(i for i in items() if i["type"] == "snapshot")
    assert (
        card["source"] == BUNDLE
        and len([i for i in items() if i.get("bound") == card["id"]]) == 2
    )
    svg = download(el(".format").get_by_text("SVG", exact=True), "observation.svg")
    parsed = ET.parse(svg)
    assert len(parsed.findall(".//{*}path")) >= 420
    assert parsed.find(".//{*}circle").get("r") == "11"
    assert not parsed.findall(".//{*}script")
    png = download(el(".format").get_by_text("PNG", exact=True), "observation.png")
    assert png.read_bytes().startswith(b"\x89PNG") and png.stat().st_size > 20000
    page.goto(URL + "/?desk")
    el("article.snapshot img").wait_for()
    el(".format").get_by_text("Original chart").click()
    el("article.chart.live").wait_for()
    chart.get_by_title("Annotate snapshot").click()
    el(".shotLayer img").wait_for()
    title("Discard snapshot").click()
    assert len([i for i in items() if i["type"] == "snapshot"]) == 1
    print(
        "PASS frozen live chart, editable overlays, undo, cancel, linked reload, current SVG and PNG",
        flush=True,
    )
    frm = next(f for f in page.frames if BUNDLE in f.url)
    frm.evaluate(
        """()=>{const cv=document.createElement('canvas');cv.width=65;cv.height=40;cv.style.cssText='position:absolute;top:18px;left:18px';cv.getContext('2d').fillRect(0,0,65,40);document.querySelector('#viz').append(cv)}"""
    )
    chart.get_by_title("Annotate snapshot").click()
    el(".shotLayer img").wait_for()
    title("Write · T").click()
    node = el(".shotLayer").bounding_box()
    m.click(node["x"] + 120, node["y"] + 90)
    el(".snapshotText").fill("Check labels")
    el(".snapshotText").press("Enter")
    el(".saveShot").click()
    mixed = download(el(".format").get_by_text("Mixed SVG", exact=True), "mixed.svg")
    assert "Check labels" in mixed.read_text()
    assert (
        ET.parse(mixed)
        .find(".//{*}image")
        .get("href")
        .startswith("data:image/png;base64,")
    )
    print("PASS mixed SVG and Canvas export with text overlay", flush=True)
    assert not errors, errors


if __name__ == "__main__":
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        out = Path(os.getenv("TRACELEAF_QA", tmp))
        out.mkdir(parents=True, exist_ok=True)
        b = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
        page = b.new_page(viewport={"width": 1440, "height": 900})
        try:
            test_interaction(page, out)
        except Exception:
            page.screenshot(path=out / "debug.png")
            raise
        finally:
            b.close()
