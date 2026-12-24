"""Exercise real pointer coordinates and camera transforms in a temporary browser."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

from geometry import chromium_path
from playwright.sync_api import sync_playwright


def check(page, folder):
    def click(t):
        page.get_by_title(t, exact=True).first.click()

    def drag(x, y, a, b):
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + a, y + b, steps=9)
        page.mouse.up()
        page.wait_for_timeout(90)

    def items():
        return page.evaluate(
            "JSON.parse(localStorage.getItem('research-canvas-lab.v1')).items"
        )

    def hit(loc):
        r = loc.bounding_box()
        return r["x"] + r["width"] / 2, r["y"] + r["height"] / 2

    def last(tag):
        return [i for i in items() if i["type"] == tag][-1]

    el = page.locator
    page.set_default_timeout(6500)
    page.goto(os.getenv("CANVAS_URL", "http://127.0.0.1:4178") + "/?desk")
    el(".contents button").first.wait_for()
    click("Close cover")
    el(".closedBook").dblclick()
    el(".contents").wait_for()
    page.keyboard.press("ArrowRight")
    el(".guide").wait_for()
    page.keyboard.press("ArrowLeft")
    el(".contents:not(.guide)").wait_for()
    click("Return issue to shelf")
    el(".welcome").wait_for()
    click("Choose shape")
    click("Draw Star")
    drag(410, 230, 145, 105)
    assert last("shape")["geometry"] == "Star"
    assert el(".selectionFrame [title^=Resize]").count() == 8
    drag(*hit(el("[title='Resize e']")), 55, 0)
    assert abs(last("shape")["w"] - 200) < 1
    click("Sticky note · N")
    page.mouse.click(790, 330)
    el("textarea").fill("Study factor")
    page.keyboard.press("Escape")
    el("input[aria-label='Font size']").fill("25")
    assert last("note")["fontSize"] == 25
    page.mouse.move(841, 386)
    page.mouse.wheel(0, -240)
    page.wait_for_timeout(250)
    assert (
        page.evaluate(
            "JSON.parse(localStorage.getItem('research-canvas-lab.v1')).camera.zoom"
        )
        > 1.3
    )
    click("Pencil · P")
    drag(841, 410, 127, 7)
    page.keyboard.press("Escape")
    assert last("stroke")["bound"] == last("note")["id"]
    xy = el("article.stroke polyline").evaluate(
        "(e)=>{const p=e.points.getItem(0);return [p.x,p.y].map((_,k)=>new DOMPoint(p.x,p.y).matrixTransform(e.getScreenCTM())[k?'y':'x'])}"
    )
    assert abs(xy[0] - 841) < 1.2 and abs(xy[1] - 410) < 1.2, xy
    old = last("stroke")
    drag(840, 367, 35, 31)
    assert last("stroke")["x"] > old["x"] + 20
    page.keyboard.press("Control+z")
    assert last("stroke")["x"] == old["x"]
    click("Fit canvas")
    click("Connect objects")
    el("article.shape").click()
    el("article.note p").click()
    el('[aria-label="Relationship"]').click()
    el(".wireMenu").get_by_text("Supports", exact=True).click()
    el('[aria-label="Path"]').click()
    el('[aria-label="Path elbow"]').click()
    assert last("connector")["end"] == "arrow" and last("connector")["route"] == "elbow"
    click("Delete link")
    assert not [i for i in items() if i["type"] == "connector"]
    click("Undo")
    assert last("connector")["text"] == "Supports"
    r = el("article.shape").bounding_box()
    t = el("article.note").bounding_box()
    drag(
        r["x"] - 25,
        r["y"] - 25,
        t["x"] + t["width"] - r["x"] + 45,
        t["y"] + t["height"] - r["y"] + 45,
    )
    assert el(".selectionFrame [title^=Resize]").count() == 4
    page.keyboard.press("Control+g")
    assert last("shape")["group"] == last("note")["group"]
    page.keyboard.press("Control+Shift+g")
    assert not last("shape").get("group")
    page.keyboard.press("Control+d")
    assert len([i for i in items() if i["type"] == "stroke"]) == 2
    page.keyboard.press("Control+z")
    page.mouse.click(360, 180)
    image = folder / "input.png"
    el("article.shape").screenshot(path=image)
    el("input[type=file]").set_input_files(str(image))
    el(".imageCard img").wait_for()
    r = el("article.imageCard").bounding_box()
    drag(r["x"] + 38, r["y"] + 34, 47, 22)
    assert len([i for i in items() if i["type"] == "asset"]) == 1
    drag(*hit(el("[title='Resize e']")), -50, 0)
    assert last("asset")["crop"]["w"] > 1
    el("article.imageCard").dblclick()
    page.get_by_text("Reset crop", exact=True).click()
    assert not last("asset").get("crop")
    print(
        "PASS issue cover and keys, shape, handles, font, over-object zoom, pen alignment and binding, semantic wires, undo, grouping, movement without duplicate images, reversible crop"
    )


if __name__ == "__main__":
    with sync_playwright() as pw, TemporaryDirectory() as d:
        b = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
        p = b.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route(
            "**/*",
            lambda r: (
                r.continue_()
                if r.request.method == "GET"
                and r.request.url.startswith(("http://127.0.0.1:", "blob:", "data:"))
                else r.abort()
            ),
        )
        try:
            check(p, Path(d))
            assert not errors, errors
        except Exception:
            p.screenshot(path="/tmp/traceleaf-tools-error.png")
            print(errors)
            raise
        finally:
            b.close()
