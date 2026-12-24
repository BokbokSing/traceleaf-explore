"""Opt-in paid browser test of area scoping and the materials tray."""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from render import chromium_path

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
    p = b.new_page(viewport={"width": 1440, "height": 900})
    p.set_default_timeout(12000)
    p.add_init_script(
        """if(window===top)localStorage.setItem('research-canvas-lab.v1',JSON.stringify({items:[],camera:{x:0,y:0,zoom:1},selected:''}))"""
    )
    p.goto("http://127.0.0.1:4178/?desk")
    p.locator(".source").wait_for()
    focus = "Do review papers have a higher median citation count than articles? Show a bar chart with group sizes on hover."
    for x, content in [
        (990, "A separate experiment"),
        (455, focus),
        (455, "Only compare those two types in this sample."),
    ]:
        p.get_by_title("Sticky note · N").click()
        p.mouse.click(x, 480 if content.startswith("Only") else 260)
        p.locator("textarea").fill(content)
        p.keyboard.press("Escape")
    p.get_by_title("Research area · R").click()
    p.mouse.move(390, 210)
    p.mouse.down()
    p.mouse.move(828, 670, steps=12)
    p.mouse.up()
    free = "--free" in sys.argv
    if not free:
        p.locator("article.note").nth(1).click(button="right")
    with p.expect_response(
        lambda r: r.url.endswith("/api/runs") and r.request.method == "POST"
    ) as res:
        if free:
            p.get_by_text("Invite Agent", exact=True).click()
        else:
            p.locator("button.explore").click()
        p.locator(".plan .solid").click()
    resp = res.value
    req = resp.request.post_data_json
    assert req["invite"] and "A separate experiment" not in req["notes"]
    uid = resp.json()["id"]
    print("POST", resp.status, uid, "area scoped", flush=True)
    if free:
        assert not req["question"] and focus in req["notes"]
        preview = p.locator(".material img")
        preview.wait_for(timeout=210000)
        assert p.locator("article.chart").count() == 0
        preview.locator("..").drag_to(
            p.locator(".scene"), target_position={"x": 735, "y": 280}
        )
        p.locator("article.chart iframe").wait_for()
        print("Free exploration stayed in its tray until placement.")
    else:
        assert req["question"] == focus and req["notes"] == [
            "Only compare those two types in this sample."
        ]
        item = p.locator('[data-run="' + uid + '"]')
        item.locator("iframe, .pending .lucide-circle-alert").wait_for(timeout=240000)
        assert item.locator("iframe").count(), item.inner_text()[:350]
        p.get_by_title("Fit canvas").click()
        p.locator(".areabar button").nth(1).click()
        p.locator(".material").first.wait_for()
        print(item.inner_text()[:220], p.locator(".material").count(), "materials")
        p.locator(".material").first.drag_to(
            p.locator(".scene"), target_position={"x": 735, "y": 280}
        )
        assert p.locator("article.note, article.paper").count() == 4
        print("Placed a material.")
    b.close()
