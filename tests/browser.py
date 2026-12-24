"""Offline (no OpenAI requests) browser checks against the local server after replay.py."""

import os
import sys
from pathlib import Path

from geometry import BUNDLE, FORCE, check, chromium_path
from playwright.sync_api import sync_playwright

URL = os.getenv("CANVAS_URL", "http://127.0.0.1:4178").rstrip("/")


def main(out):
    errors = []
    requests = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
        p = b.new_page(viewport=dict(width=1440, height=900))
        p.set_default_timeout(6500)
        p.on("pageerror", lambda e: errors.append(str(e)[:170]))
        p.on(
            "request",
            lambda r: (
                requests.append(r.url)
                if r.method == "POST" or not r.url.startswith((URL + "/", "data:"))
                else None
            ),
        )
        p.add_init_script(
            """if (window===top && !localStorage.getItem('research-canvas-lab.v1'))localStorage.setItem('research-canvas-lab.v1',JSON.stringify({items:[],camera:{x:0,y:0,zoom:1},selected:''}))"""
        )
        p.goto(URL + "/?desk")

        def chart(uid):
            return p.locator(f'article[data-run="{uid}"]')

        def open_saved(uid):
            p.locator(f'.saved img[src*="{uid}"]').click()
            chart(uid).locator("iframe").wait_for()
            p.wait_for_timeout(450)

        def frame(uid):
            return next(f for f in p.frames if uid in f.url)

        def drag(x, y, dx, dy):
            p.mouse.move(x, y)
            p.mouse.down()
            p.mouse.move(x + dx, y + dy, steps=12)
            p.mouse.up()

        def snap(name):
            if out:
                p.screenshot(path=out / (name + ".png"))

        def position(locator):
            el = locator.element_handle()
            f = el.owner_frame()
            a = el.evaluate(
                "e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}"
            )
            if f == p.main_frame:
                return tuple(a)
            bounds = f.frame_element().bounding_box()
            return (
                bounds["x"] + bounds["width"] * a[0] / 900,
                bounds["y"] + bounds["height"] * a[1] / 540,
            )

        open_saved(BUNDLE)
        item = chart(BUNDLE)
        item.get_by_title("Compare with parent").click()
        chart(FORCE).locator("iframe").wait_for()
        p.wait_for_timeout(1300)
        assert p.locator(".links path").count() == 1
        snap("compare")
        p.mouse.click(410, 180)
        assert not p.locator(".links path").count()
        p.get_by_title("Show all analysis links").click()
        assert p.locator(".links path").count() == 1
        item.get_by_title("Show execution").click()
        p.locator(".inspect li").first.wait_for()
        p.locator(".seg").get_by_text("Code").click()
        p.locator(".inspect select").select_option("view.js")
        p.wait_for_function("document.querySelector('pre')?.textContent.includes('curveBundle')")
        snap("evidence")
        p.get_by_title("Close details").click()
        # Pointer events on a node move the entire inactive figure.
        dot = frame(BUNDLE).locator("circle[transform]").first
        x, y = position(dot)
        before = item.bounding_box()
        drag(x, y, 37, 28)
        after = item.bounding_box()
        assert abs(after["x"] - before["x"] - 37) < 2
        assert abs(after["y"] - before["y"] - 28) < 2
        item.dblclick()
        assert "live" in item.get_attribute("class")
        p.wait_for_timeout(250)
        p.mouse.move(*position(dot))
        p.wait_for_timeout(300)
        assert dot.get_attribute("stroke-width") == "2.2"
        assert frame(BUNDLE).locator("body").inner_text().find("Year") >= 0
        snap("hover")
        item.get_by_text("Done", exact=True).click()
        item.click(button="right")
        assert p.locator(".popover b").text_content() == item.locator(".charthead b").text_content()
        p.keyboard.press("Escape")
        # Bring both cards back into view after focusing the child chart.
        p.keyboard.press("f")
        chart(FORCE).get_by_text("Inspect", exact=True).click()
        node = frame(FORCE).locator("circle").first
        x, y = position(node)
        article = chart(FORCE).bounding_box()
        p.mouse.move(x, y)
        p.mouse.down()
        p.mouse.move(x + 102, y - 15, steps=15)
        p.wait_for_timeout(220)
        dragged = position(node)
        p.mouse.up()
        assert dragged[0] - x > 65, (x, dragged)
        assert abs(chart(FORCE).bounding_box()["x"] - article["x"]) < 1
        chart(FORCE).get_by_text("Done", exact=True).click()
        p.get_by_title("Write · T").click()
        p.mouse.click(333, 177)
        p.locator("textarea").fill("A local idea")
        p.keyboard.press("Escape")
        p.reload()
        p.get_by_text("A local idea").wait_for()
        assert p.locator("article.chart").count() == 2
        p.set_viewport_size(dict(width=1366, height=768))
        open_saved("399fe2537f51")
        f = frame("399fe2537f51")
        chart("399fe2537f51").dblclick()
        p.mouse.move(*position(f.locator("circle").nth(2)))
        p.wait_for_timeout(160)
        snap("statistics")
        assert "Sample size: 56" in f.locator("body").inner_text()
        print("Stat hover", f.locator("body").inner_text()[-165:])
        chart("399fe2537f51").get_by_text("Done", exact=True).click()
        open_saved("e47280579300")
        chart("e47280579300").dblclick()
        p.mouse.move(*position(chart("e47280579300")))
        p.wait_for_timeout(160)
        f = frame("e47280579300")
        assert "Subfield" in f.locator("body").inner_text()
        snap("treemap")
        print("Treemap hover", f.locator("body").inner_text()[-145:])
        assert not errors, errors
        assert not requests, requests
        check(p, URL + "/api/runs/" + BUNDLE + "/frame")
        print(
            "PASS compare, provenance, links, details, move, activate, hover, drag, follow-up, note, reload, no external or billable requests"
        )
        b.close()


if __name__ == "__main__":
    where = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if where:
        where.mkdir(parents=True, exist_ok=True)
    main(where)
