"""Isolated visual and interaction checks. The mock passage and reply never enter the app bundle."""

import os
import sys
from pathlib import Path

from geometry import chromium_path
from playwright.sync_api import sync_playwright

URL = os.getenv("CANVAS_URL", "http://127.0.0.1:4178")
STORE = "research-canvas-lab.v1"
QUOTE = "Small teams cited a wider range of fields."
SUGGEST = "Compare teams within each field and match reference counts."
DOC = """<style>
@page{margin:0;size:530px 625px}body{margin:27px 30px;color:#141411;font:20px/1.32 'Times New Roman',serif}
header,footer{display:flex;justify-content:space-between;font:600 12px Arial;letter-spacing:1.4px;padding-bottom:12px;border-bottom:1px solid}
h1{font-size:47px;line-height:.99;letter-spacing:-1.7px;margin:20px 0} h2{margin-bottom:8px;font-size:26px}
p{margin:9px 0}footer{margin-top:20px;padding-top:11px;border-top:1px solid;border-bottom:none}
</style><header>ILLUSTRATIVE EXAMPLE <span>RESEARCH NOTE 01</span></header>
<h1>Team size and the<br>reach of ideas</h1>
<h2>Research question</h2>
<p>How might the size of a team shape the range of fields represented in a paper’s references?</p>
<h2>A clue to follow</h2>
<p>Small teams cited a wider range of fields.</p>
<p>Could the difference reflect the mix of disciplines, or simply the number of references in each paper?</p>
<h2>Next step</h2>
<p>Compare papers within fields before drawing a conclusion about the role of team size.</p>
<footer>FICTIONAL EXAMPLE <span>01</span></footer>"""


def test(out):
    out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
        fixture = b.new_page()
        fixture.set_content(DOC)
        pdf = fixture.pdf(prefer_css_page_size=True)
        fixture.close()
        p = b.new_page(
            viewport={"width": 1560, "height": 960},
            permissions=["clipboard-read", "clipboard-write"],
        )
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))

        def guard(route):
            r = route.request
            if r.url == URL + "/api/read" and r.method == "POST":
                assert QUOTE in r.post_data
                route.fulfill(
                    json={
                        "answer": "Test fixture. The excerpt gives no estimate of causality.",
                        "pages": [1],
                        "next_question": SUGGEST,
                    }
                )
            elif r.method == "GET" and r.url.startswith((URL + "/", "blob:", "data:")):
                route.continue_()
            else:
                errors.append(r.method + " " + r.url[:70])
                route.abort()

        p.route("**/*", guard)
        p.add_init_script(
            """if(window===top&&!localStorage.getItem('research-canvas-lab.v1')){localStorage.setItem('research-canvas-lab.v1',JSON.stringify({items:[],camera:{x:0,y:0,zoom:1},selected:''}));localStorage.setItem('rc.projects.v2',JSON.stringify([{id:'default',name:'Example · Cross-field study',interest:''}]))}"""
        )
        p.set_default_timeout(7500)
        el = p.locator

        def scene():
            return p.evaluate("k=>JSON.parse(localStorage.getItem(k))", STORE)

        def click(title):
            p.get_by_title(title, exact=True).first.click()

        def shot(name):
            p.screenshot(path=out / (name + ".png"))

        def drag(x, y, dx, dy):
            p.mouse.move(x, y)
            p.mouse.down()
            p.mouse.move(x + dx, y + dy, steps=12)
            p.mouse.up()

        def select(phrase, until=None):
            el(".textLayer span").first.wait_for()
            p.evaluate(
                """([a,b])=>{
    const nodes=Array.from(document.querySelectorAll('.textLayer span')).filter(x=>x.firstChild?.nodeType===3)
    const start=nodes.find(x=>x.textContent.includes(a))
    const end=b?nodes.find(x=>x.textContent.includes(b)):start
    if(!start||!end)throw Error(nodes.map(x=>x.textContent).join('|'))
    const r=document.createRange();r.setStart(start.firstChild,start.textContent.indexOf(a))
    r.setEnd(end.firstChild,end.textContent.indexOf(b||a)+(b||a).length)
    const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r)
    start.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}))
   }""",
                [phrase, until],
            )
            el(".passageTools").wait_for()

        def check_alignment():
            p.wait_for_timeout(310)
            t = el(".textLayer span").filter(has_text=QUOTE).first.bounding_box()
            m = el(".markLayer .Highlight").first.bounding_box()
            for key in ["x", "y", "width", "height"]:
                assert abs(t[key] - m[key]) < 2.8, (key, t, m)

        try:
            p.goto(URL+"/?desk")
            el(".welcome").wait_for()
            el("input[type=file]").set_input_files(
                {
                    "name": "Sample paper.pdf",
                    "mimeType": "application/pdf",
                    "buffer": pdf,
                }
            )
            el('.reader canvas[data-ready="true"]').wait_for()
            select(QUOTE)
            el(".passageTools").get_by_text("Copy", exact=True).click()
            assert p.evaluate("navigator.clipboard.readText()") == QUOTE
            click("Save mark on page")
            el(".markLayer .Highlight").wait_for()
            assert not el("article.clip").count()
            check_alignment()
            click("Zoom page")
            check_alignment()
            click("Zoom page")
            click("Zoom page")
            el(".markLayer .Highlight").first.click()
            el(".passageTools").get_by_text("Extract").click()
            el("article.clip").wait_for()
            assert el(".cut p").inner_text() == "“" + QUOTE + "”"
            el(".cut button").first.click()
            el(".mark.target").first.wait_for()
            el(".mark.target").first.wait_for(state="hidden")
            el(".cut button").first.click()
            el(".mark.target").first.wait_for()
            p.reload()
            el(".markLayer .Highlight").first.wait_for()
            check_alignment()
            click("Focus reading")
            el(".focused").wait_for()
            assert abs(el(".focused").bounding_box()["width"] - 780) < 2
            drag(780, 450, -115, 0)
            check_alignment()
            select("Compare papers", "team size.")
            click("Save mark on page")
            p.wait_for_timeout(200)
            assert (
                len(
                    [a for a in scene()["items"] if a.get("markOnly")][0]["clip"][
                        "boxes"
                    ]
                )
                >= 2
            )
            p.mouse.move(1200, 410)
            p.wait_for_timeout(3200)
            shot("focus")
            click("Return to desk")
            click("Fit canvas")
            el("article.clip p").click()
            el(".ask input").fill("Does team size explain the gap?")
            click("Run analysis")
            el(".plan .solid").click()
            el("article.suggestion").wait_for()
            assert SUGGEST in el("article.suggestion").inner_text()
            click("Fit canvas")
            el("article.clip p").click()
            el(".format").get_by_text("+ Question", exact=True).click()
            el("textarea").fill("Does team size explain the gap?")
            p.keyboard.press("Escape")
            for text in ["Field mix", "Reference count"]:
                el(".world .question p").click()
                el(".format").get_by_text("+ Branch").click()
                el("textarea").fill(text)
                p.keyboard.press("Escape")
            # Arrange only this isolated test workspace for a reproducible side-by-side review.
            s = scene()
            s["selected"] = ""
            loc = {
                "paper": (0, 0, 490, 710),
                "clip": (600, 124, 295, 209),
                "question": (1010, 130, 300, 162),
                "suggestion": (610, 495, 416, 169),
                "interpretation": (500, 1080, 360, 200),
            }
            for i in s["items"]:
                if i["type"] == "connector" or i.get("markOnly"):
                    continue
                key = i.get("role", i["type"])
                x, y, w, h = (
                    loc[key]
                    if key != "concept"
                    else (
                        1000 if i["text"] == "Field mix" else 1175,
                        395,
                        149 if i["text"] == "Field mix" else 165,
                        80,
                    )
                )
                i.update(x=x, y=y, w=w, h=h)
                if key == "concept":
                    i["fontSize"] = 19
            for tag, width, height in [("desktop", 1720, 1030), ("laptop", 1366, 840)]:
                p.set_viewport_size({"width": width, "height": height})
                scale = min((width - 312) / 1340, (height - 237) / 710)
                s["camera"] = {
                    "x": 256 + (width - 256 - 1340 * scale) / 2,
                    "y": (height - 183 - 710 * scale) / 2,
                    "zoom": scale,
                }
                p.evaluate(
                    "([k,s])=>localStorage.setItem(k,JSON.stringify(s))", [STORE, s]
                )
                p.reload()
                p.mouse.move(10, 10)
                el(".markLayer .Highlight").first.wait_for()
                for theme in ["light", "dark"]:
                    el(".theme select").select_option(theme)
                    p.wait_for_timeout(700)
                    check_alignment()
                    shot(tag + "-" + theme)
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert not errors, errors

            def source():
                return [
                    i
                    for i in scene()["items"]
                    if i["type"] == "clip" or i.get("text") == "Supports"
                ]

            original = source()
            el(".suggestActions .solid").click()
            el("article.task").wait_for()
            assert source() == original
            click("Undo")
            el("article.suggestion").wait_for()
            click("Redo")
            el("article.task").wait_for()
            p.reload()
            el("article.task").wait_for()
            assert source() == original
            # A question about a page-only mark keeps its exact source but draws the line to the paper.
            select(QUOTE)
            el(".passageTools").get_by_text("Ask AI").click()
            el(".plan textarea").fill("Which passage supports this?")
            el(".plan .solid").click()
            el("article.suggestion").wait_for()
            items = scene()["items"]
            suggestion = next(i for i in items if i.get("role") == "suggestion")
            assert any(
                i.get("markOnly") and i["id"] == suggestion["origin"]["from"]
                for i in items
            )
            paper_id = next(i["id"] for i in items if i["type"] == "paper")
            assert any(i.get("attach") == [paper_id, suggestion["id"]] for i in items)
            assert p.evaluate("document.documentElement.dataset.theme") == "dark"
            assert not errors, errors
            print(
                "PASS isolated paper, original selection, clipboard, multiline marks, zoom, resizable focus, source, branches, mocked suggestion, reversible task, theme and layout restoration"
            )
        except Exception:
            shot("failure")
            print(errors)
            raise
        finally:
            b.close()


if __name__ == "__main__":
    test(Path(sys.argv[1]))
