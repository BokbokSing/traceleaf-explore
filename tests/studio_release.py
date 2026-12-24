"""Isolated browser acceptance. Upload a public table to the local test server. No API calls to the model."""

import os, sys, re
from pathlib import Path
from xml.etree import ElementTree as ET
from playwright.sync_api import sync_playwright
from geometry import chromium_path

URL = os.environ.get("CANVAS_URL", "http://127.0.0.1:4181")
out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
    p = b.new_page(
        viewport={"width": 1600, "height": 900},
        device_scale_factor=1.5,
        permissions=["clipboard-read", "clipboard-write"],
    )
    p.set_default_timeout(6000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)[:150]))
    el = p.locator
    btn = lambda s: p.get_by_role("button", name=s, exact=True).first
    title = lambda s: p.get_by_title(s, exact=True).first

    def shot(n):
        p.wait_for_timeout(650)
        p.screenshot(path=out / (n + ".png"))

    def drag(x, y, dx, dy):
        p.mouse.move(x, y)
        p.mouse.down()
        p.mouse.move(x + dx, y + dy, steps=12)
        p.mouse.up()

    try:
        p.goto(URL + "/?home")
        el(".exampleDesk").first.wait_for()
        shot("01-home")
        el(".exampleDesk").first.click()
        el(".viz").first.wait_for()
        shot("02-analysis")
        title("Figure Studio").click()
        p.get_by_label("Figure palette").select_option("journal")
        p.get_by_label("Figure typeface").select_option("Georgia")
        p.get_by_label("Label size").select_option("1.1")
        shot("03-figure-studio")
        btn("Copy SVG").click()
        p.wait_for_timeout(550)
        print(el(".figureKit small").inner_text(), flush=True)
        svg = p.evaluate("navigator.clipboard.readText()")
        root = ET.fromstring(svg)
        assert len(root.findall(".//{*}path")) > 100 and not re.search(
            r"<script|javascript:|<foreignObject", svg, re.I
        )
        with p.expect_download() as file:
            btn("SVG").click()
        file.value.save_as(out / "bundled-export.svg")
        assert ET.parse(out / "bundled-export.svg").getroot().tag == root.tag
        title("Home").click()
        el(".homeRail").get_by_text("Research Atlas").click()
        el(".atlasPanel input[type=checkbox]").check()
        for topic in [
            "Disruption",
            "Team size",
            "Science of science",
            "Visualization",
            "Networks",
            "Collaboration",
        ]:
            p.get_by_placeholder("Add a focus topic").fill(topic)
            p.get_by_placeholder("Add a focus topic").press("Enter")
        el(".atlasField g[role=button]").first.click()
        shot("04-topic-map-manual")
        el(".homeRail").get_by_text("Canvases", exact=True).click()
        el(".newCanvas input").fill("Field notebook")
        el(".newCanvas button").click()
        p.wait_for_url("**/?desk")
        title("Sticky note · N").click()
        p.mouse.click(450, 200)
        el("textarea[aria-label='Edit note']").fill(
            "Does the pattern hold within each field?"
        )
        p.keyboard.press("Escape")
        title("Stickers and stamps").click()
        title("TO VERIFY").click()
        title("Highlighter").click()
        assert "url(" in el(".scene").evaluate("e=>getComputedStyle(e).cursor")
        drag(454, 298, 177, 2)
        drag(525, 292, 134, 5)
        assert el("article.stroke").count() == 2
        shot("05-ink")
        p.keyboard.press("Escape")
        title("Stickers and stamps").click()
        shot("06-stamps")
        p.keyboard.press("Escape")
        title("Home").click()
        with p.expect_file_chooser() as chooser:
            btn("Upload data").click()
        chooser.value.set_files(
            Path(__file__).resolve().parents[1] / "evaluation/sensitivity.csv"
        )
        el(".tablesDialog").wait_for()
        assert "610 rows" in el(".tablesDialog h2").inner_text()
        shot("07-preview")
        btn("Add table to canvas").click()
        el(".dataSlip").wait_for()
        btn("Understand my data").click()
        shot("08-data")
        assert not errors, errors
        print(
            "PASS Home, recorded chart, styling, copy and download SVG, Atlas, new desk, stationery, CSV upload, consent before AI"
        )
    except Exception:
        shot("debug")
        print(errors, p.locator("body").inner_text()[-530:])
        raise
    finally:
        b.close()
