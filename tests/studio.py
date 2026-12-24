"""Browser tests of research objects and graph-to-paper provenance. Never bill the API."""

import os
import struct
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from geometry import BUNDLE, chromium_path
from playwright.sync_api import sync_playwright

URL = os.getenv("CANVAS_URL", "http://127.0.0.1:4178")


def test_browser(pw, output):
    browser = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(9000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)[:170]))

    def guard(route):
        r = route.request
        if r.method != "GET" or not r.url.startswith((URL + "/", "data:", "blob:")):
            errors.append("Nonlocal or non-GET request")
            route.abort()
        else:
            route.continue_()

    page.route("**/*", guard)
    page.goto(URL + "/?desk")
    el = page.locator
    title = page.get_by_title

    def click(text):
        title(text, exact=True).first.click()

    def drag(x, y, w, h):
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + w, y + h, steps=10)
        page.mouse.up()

    def shot(key):
        page.screenshot(path=output / (key + ".png"))

    def scene():
        return page.evaluate(
            "JSON.parse(localStorage.getItem('research-canvas-lab.v1')).items"
        )

    def paste(s):
        page.evaluate(
            """s=>{const d=new DataTransfer();d.setData('text/plain',s);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true}))}""",
            s,
        )

    def ready():
        el('canvas[data-ready="true"]').first.wait_for()
        page.wait_for_timeout(350)

    try:
        el(".contents button").first.wait_for()
        shot("issue")
        assert el(".edition").count() == 2
        click("Next leaf")
        el(".guide .solid").click()
        ready()
        click("Find in PDF")
        el(".findPdf input").fill("disrupt")
        el(".findPdf input").press("Enter")
        el(".hits button").first.wait_for(timeout=30000)
        print("PDF matching pages", el(".hits button").count(), flush=True)
        click("Next page")
        ready()
        click("Clip figure")

        def crop(a, b):
            r = el(".reader canvas").first.bounding_box()
            drag(
                r["x"] + r["width"] * 0.15,
                r["y"] + r["height"] * a,
                r["width"] * 0.66,
                r["height"] * b,
            )

        crop(0.16, 0.14)
        el(".cut img").wait_for()
        c = next(i for i in scene() if i["type"] == "clip")
        assert (
            c["clip"]["page"] == 2
            and c["clip"]["work"] == "W2913773162"
            and "1709.02445" in c["clip"]["version"]
        )
        assert all(0 <= v <= 1 for v in c["clip"]["rect"])
        assert len(c["clip"]["fingerprint"]) == 64
        click("Previous page")
        ready()
        click("Highlight text")
        crop(0.39, 0.13)
        el(".cut p").first.wait_for()
        assert len(el(".cut p").first.inner_text()) > 40
        el(".ask input").fill("How is disruption measured?")
        click("Run analysis")
        assert "Ask about an excerpt" in el(".plan").inner_text()
        click("Cancel question")
        el(".cut button").first.click()
        ready()
        el(".mark").first.wait_for()
        page.reload()
        ready()
        el(".cut img").wait_for(state="attached")
        assert el(".readtools span").first.inner_text().startswith("2 /")
        click("Focus reading")
        el(".focused").wait_for()
        ready()
        shot("reading")
        click("Return to desk")
        click("Close reading")
        click("Save to shelf")
        assert "W2913773162" in page.evaluate(
            'JSON.parse(localStorage.getItem("rc.groups"))["Reading list"]'
        )
        print(
            "PASS reader, PDF search, clipping, highlight, links, restore, focus, shelf",
            flush=True,
        )
        if not el(".library").count():
            click("Study library")
        click("Back to shelf")
        el(".edition").nth(1).click()
        el(".issue.chosen .turn").get_by_text("Explore data").click()
        page.wait_for_function(
            "document.querySelector('.sources .localSummary')?.innerText.includes('18 records')"
        )
        assert el(".records tbody tr").count() == 18
        assert "Median authors 4" in el(".localSummary").inner_text()
        shot("fixation")
        el(".records").get_by_text("Authors", exact=True).click()
        for k in range(8):
            el(".records tbody tr").nth(k).click()
        el(".browse .solid").click()
        el(".stackList").wait_for()
        assert len(next(i for i in scene() if i["type"] == "stack")["ids"]) == 8
        el(".stackList button").first.click()
        assert len(next(i for i in scene() if i["type"] == "stack")["ids"]) == 8
        click("Remove from Stack")
        assert len(next(i for i in scene() if i["type"] == "stack")["ids"]) == 7
        click("Undo")
        assert len(next(i for i in scene() if i["type"] == "stack")["ids"]) == 8
        el(".stack .readhead b").click()
        el(".ask input").fill("Which teams?")
        click("Run analysis")
        assert "8 unique papers" in el(".plan").inner_text()
        click("Cancel plan")
        print("PASS second dataset and 8 → 8 → 7 → undo, scoped review", flush=True)
        paste("https://arxiv.org/abs/2403.11164")
        el(".paper.chosen .paperCard").wait_for()
        assert scene()[-1]["work"] == "A2403.11164"
        el("article.paper .paperCard").last.get_by_text("Open PDF", exact=True).click()
        ready()
        assert "2403.11164" in el(".readfoot").inner_text()
        click("Close reading")
        click("Back to shelf")
        el(f'.saved img[src*="{BUNDLE}"]').click()
        item = el(f'[data-run="{BUNDLE}"]')
        item.locator("iframe").wait_for()
        item.dblclick()
        frame = item.frame_locator("iframe")
        dots = frame.locator("circle[transform]")
        rect = item.locator("iframe").bounding_box()
        # Check a visible line near an endpoint. Verify the selected pair is a real directed edge.
        frame.locator("circle[transform]").first.wait_for()
        points = frame.locator("svg path").evaluate_all("""els=>els.filter(d=>d.__data__?.source?.id).slice(0,15).map(p=>{
          const q=p.getPointAtLength(.14*p.getTotalLength()).matrixTransform(p.getScreenCTM())
          return [q.x,q.y]
        })""")
        for x, y in points:
            page.mouse.click(
                rect["x"] + x * rect["width"] / 900,
                rect["y"] + y * rect["height"] / 540,
            )
            page.wait_for_timeout(130)
            if el(".picked").count():
                break
        pair = el(".picked [data-work]").evaluate_all("els=>els.map(e=>e.dataset.work)")
        assert len(pair) == 2 and frame.locator("svg path").evaluate_all(
            """(els,ids)=>els.some(p=>p.__data__?.source?.id===ids[0] && p.__data__?.target?.id===ids[1])""",
            pair,
        )
        print("PASS inspected directed edge", pair, flush=True)
        ids = []
        for k in [0, 1]:
            dot = dots.nth(k)
            ids.append(dot.evaluate("d=>d.__data__.data.id"))
            rect = item.locator("iframe").bounding_box()
            x, y = dot.evaluate(
                "d=>{const r=d.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}"
            )
            if k:
                page.keyboard.down("Shift")
            page.mouse.click(
                rect["x"] + x * rect["width"] / 900,
                rect["y"] + y * rect["height"] / 540,
            )
            if k:
                page.keyboard.up("Shift")
            page.wait_for_timeout(200)
        el(".takeSelection").get_by_text("Extract 2 papers").wait_for()
        shot("selection")
        el(".takeSelection").click()
        el(".stack.chosen").wait_for()
        stack = scene()[-1]
        assert (
            stack["ids"] == ids
            and stack["origin"]["from"] == BUNDLE
            and len(stack["origin"]["hash"]) > 6
        )
        print("PASS pasted paper and chart selection", ids, flush=True)
        el(".stack.chosen .stackList button").first.click()
        el(".detailPaper").get_by_text("Show source", exact=False).click()
        item.locator('button[title="Show execution"]').wait_for()
        with page.expect_download(timeout=12000) as event:
            click("Export selection as PNG")
        path = output / "export.png"
        event.value.save_as(path)
        data = path.read_bytes()
        assert data[:8] == b"\x89PNG\r\n\x1a\n"
        assert struct.unpack(">II", data[16:24]) == (1588, 1236)
        print("PNG", len(data), flush=True)
        click("Create a topic edition")
        el(".compose input").first.fill("Design fixation")
        el(".compose input").last.fill("75")
        el(".compose .solid").click()
        assert el(".edition").count() == 3
        assert "Design fixation" in el(".issue.chosen").inner_text()
        page.reload()
        el(".edition").nth(2).wait_for()
        click("Home")
        el(".home form input").fill("Private workspace")
        el(".home form button").click()
        el(".welcome").wait_for()
        assert not el("article").count()
        for mode, tag in [
            ("Pencil · P", "stroke"),
            ("Highlighter", "stroke"),
            ("Rectangle", "shape"),
        ]:
            click(mode)
            drag(458, 258, 160, 120)
            assert el("article." + tag).count()
        click("Write · T")
        page.mouse.click(709, 310)
        el("textarea").fill("My text")
        page.keyboard.press("Escape")
        click("Sticky note · N")
        page.mouse.click(700, 470)
        el("textarea").fill("My idea")
        page.keyboard.press("Escape")
        click("Connect objects")
        el("article.text p").click()
        el("article.note p").click()
        el(".links .connection > path:not(.hitPath)").wait_for(state="attached")
        click("Research area · R")
        drag(392, 218, 623, 432)
        el(".areabar").wait_for()
        page.get_by_text("Invite Agent", exact=True).click()
        assert (
            "My idea" in el(".plan").inner_text()
            and "My text" in el(".plan").inner_text()
        )
        click("Cancel plan")
        el("input[type=file]").set_input_files(
            [
                str(output / "export.png"),
                str(
                    Path(__file__).resolve().parents[1] / "data/library/W2913773162.pdf"
                ),
            ]
        )
        el(".asset img").wait_for()
        el("article.paper .paperCard").last.get_by_text("Open PDF", exact=True).click()
        ready()
        assert not errors, errors
        print(
            "PASS PNG export, projects, drawing, area review, image/PDF import. No external requests or API calls."
        )
    except Exception:
        shot("failure")
        print("Browser errors", errors)
        raise
    finally:
        browser.close()


if __name__ == "__main__":
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        out = Path(sys.argv[1] if len(sys.argv) > 1 else tmp)
        out.mkdir(exist_ok=True, parents=True)
        test_browser(pw, out)
