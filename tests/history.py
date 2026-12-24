"""Review saved programs and reopen any stopped run in a separate browser profile."""

import os
import sys
from pathlib import Path

from geometry import chromium_path
from playwright.sync_api import sync_playwright

URL = os.getenv("CANVAS_URL", "http://127.0.0.1:4178")
TREND = "399fe2537f51"


def check(out):
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=chromium_path(), chromium_sandbox=True)
        p = b.new_page(viewport={"width": 1600, "height": 950})
        p.set_default_timeout(8000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))

        def guard(route):
            r = route.request
            if r.method == "GET" and r.url.startswith((URL + "/", "blob:", "data:")):
                route.continue_()
            else:
                errors.append(r.method)
                route.abort()

        p.route("**/*", guard)
        p.goto(URL+"/?desk")
        p.get_by_title("Return issue to shelf", exact=True).click()
        p.locator(".shelf .tabs").get_by_text("Analyses", exact=True).click()
        search = p.get_by_placeholder("Search the library")
        search.fill(TREND[:6])
        p.locator(f'.saved img[src*="{TREND}"]').wait_for()
        assert p.locator(".saved").count() == 1
        search.fill("")
        p.locator(f'.saved img[src*="{TREND}"]').click()
        p.locator("article.chart iframe").wait_for()
        p.get_by_title("Show execution", exact=True).click()
        details = p.locator(".inspect")
        details.locator("li").first.wait_for()
        p.get_by_title("Fit canvas", exact=True).click()
        p.mouse.move(4, 4)
        p.wait_for_timeout(550)
        assert (
            "Recorded run" in details.inner_text() and "Planner" in details.inner_text()
        )
        p.screenshot(path=out / "history-steps.png")
        details.locator(".seg").get_by_text("Code").click()
        for file, fragment in [
            ("plan.json", '"method"'),
            ("analysis.py", "team_size"),
            ("values.json", "median_team_size"),
            ("view.js", "d3."),
            ("browser.json", '"visible"'),
            ("events.jsonl", "Analyst"),
        ]:
            details.locator("select").select_option(file)
            p.wait_for_function(
                "value => document.querySelector('.inspect pre')?.textContent.includes(value)",
                arg=fragment,
            )
            if file in ("plan.json", "analysis.py", "view.js"):
                p.mouse.move(4, 4)
                p.screenshot(path=out / ("history-" + file.split(".")[0] + ".png"))
        print(
            "PASS role timeline, plan, generated Python and JavaScript, values, browser diagnostics and events"
        )
        p.get_by_title("Close details", exact=True).click()
        if p.locator(".failedRuns").count():
            p.locator(".failedRuns summary").click()
            p.locator(".failedRuns button").first.click()
            details.locator(".error").wait_for()
            details.locator(".seg").get_by_text("Code").click()
            details.locator("select").select_option("failure.json")
            p.wait_for_function(
                "document.querySelector('.inspect pre')?.textContent.includes('message')"
            )
            print("PASS reopened a stopped attempt and inspected the stored failure")
        assert not errors, errors
        b.close()


if __name__ == "__main__":
    check(Path(sys.argv[1]))
