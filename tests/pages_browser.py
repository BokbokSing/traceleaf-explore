"""Exercise a local Pages build in a subdirectory, with no API or external requests."""

import argparse
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

from check_previews import check_previews
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from render import chromium_path


def check_reading(p, papers, screenshots=None):
    """Mock only the arXiv transport, and exercise the real PDF renderer."""
    fixture = p.context.new_page()
    fixture.set_content(
        '<p>Fixture: page one</p><p style="break-before:page">Fixture: page two</p>'
    )
    pdf = fixture.pdf()
    fixture.close()
    fetched = []

    def provide(route):
        req = route.request
        assert req.method == "GET" and not req.headers.get("authorization")
        assert not req.headers.get("referer")
        fetched.append(req.url)
        route.fulfill(
            body=pdf,
            content_type="application/pdf",
            headers={"Access-Control-Allow-Origin": "*"},
        )

    p.route("https://arxiv.org/pdf/*", provide)
    records = {r["title"]: r for r in papers if r.get("preprint")}
    seen = set()
    for index, count in enumerate((4, 5)):
        p.locator(".edition").nth(index).click()
        issue = p.locator(".issue.chosen")
        for _ in range(count):
            issue.get_by_title("Next leaf", exact=True).click()
            spread = issue.locator(".leaves")
            image = spread.get_by_alt_text("PDF first page")
            expect(image).to_be_visible()
            assert image.evaluate("img => img.naturalWidth >= 500")
            assert not spread.locator(".noteArt").count()
            record = records[spread.locator("h2").inner_text()]
            url = record["preprint"].replace("/abs/", "/pdf/")
            link = spread.get_by_role("link", name="arXiv")
            expect(link).to_have_attribute("href", url)
            expect(link).to_have_attribute("target", "_blank")
            seen.add(url)
            if record["id"] == "A2108.06451" and screenshots:
                spread.screenshot(path=screenshots / "reading.png")
    assert len(seen) == len(records) == 9
    issue.get_by_title("Previous leaf", exact=True).click()
    issue.get_by_title("Previous leaf", exact=True).click()
    issue.get_by_role("button", name="Open paper").click()
    expect(p.locator(".reader .textLayer")).to_contain_text("Fixture: page one")
    p.get_by_title("Next page", exact=True).click()
    expect(p.locator(".reader .textLayer")).to_contain_text("Fixture: page two")
    assert len(fetched) == 9 and set(fetched) == seen
    p.get_by_title("Zoom page").click()
    p.locator(".reader .pdfscroll").evaluate("view=>view.scrollTop=220")
    p.locator(".reader .readhead b").dblclick()
    expect(p.locator(".reader.focused .textLayer")).to_contain_text("Fixture: page two")
    expect(p.locator(".reader.focused .readtools")).to_contain_text("150%")
    p.keyboard.press("Escape")
    expect(p.locator(".reader:not(.focused) .textLayer")).to_contain_text(
        "Fixture: page two"
    )
    assert (
        abs(p.locator(".reader .pdfscroll").evaluate("view=>view.scrollTop") - 220) < 3
    )
    p.get_by_title("Close reading", exact=True).click()
    p.locator(".paperCard b").dblclick()
    expect(p.locator(".reader.focused .textLayer")).to_contain_text("Fixture: page two")
    p.get_by_title("Return to desk", exact=True).click()
    p.get_by_title("Close reading", exact=True).click()
    p.get_by_title("Back to shelf", exact=True).click()
    print("PASS double-click on title and card, Esc, zoom and reading position")
    p.locator(".tabs").get_by_text("Papers", exact=True).click()
    expect(p.locator(".shelfPaper .paper-thumb")).to_have_count(len(papers))
    assert len(fetched) == 9
    p.get_by_title("Home", exact=True).first.click()
    with p.expect_file_chooser() as chooser:
        p.get_by_role("button", name="Open PDF", exact=True).first.click()
    chooser.value.set_files(
        {"name": "local.pdf", "mimeType": "application/pdf", "buffer": pdf}
    )
    expect(p.locator(".reader .textLayer")).to_contain_text("Fixture: page one")
    expect(p.locator(".reader [title='Ask this page']")).to_have_count(0)
    assert len(fetched) == 9
    print("PASS two issues, nine PDF previews, page turns and local PDF import")


def check(base, screenshots):
    assert urlsplit(base).hostname == "127.0.0.1" and base.endswith("/")
    failures, requests = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=chromium_path(), chromium_sandbox=True
        )
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})

        def restrict(route):
            req = route.request
            if (
                req.method != "GET"
                or not req.url.startswith(base)
                or "/api/" in req.url
            ):
                failures.append((req.method, req.url[:140]))
                return route.abort()
            requests.append(req.url)
            route.continue_()

        ctx.route("**/*", restrict)
        ctx.on(
            "response",
            lambda r: failures.append((r.status, r.url)) if r.status >= 400 else None,
        )
        p = ctx.new_page()
        p.set_default_timeout(6500)
        p.on("pageerror", lambda e: failures.append(str(e)[:200]))
        p.on(
            "console",
            lambda m: failures.append(m.text[:160]) if m.type == "error" else None,
        )
        try:
            p.goto(base + "?home")
            expect(p.locator(".exampleDesk")).to_have_count(8)
            expect(p.locator(".runPreview.ready")).to_have_count(8)
            assert p.locator(".runPreview img").evaluate_all(
                "imgs=>imgs.every(i=>i.complete && i.naturalWidth>0 && i.getBoundingClientRect().width>0)"
            )
            assert not p.locator(
                ".blankMini, .ask, [title='Ask Agent'],[title='Import files']"
            ).count()
            info = p.evaluate("async () => (await fetch('./replay/main.json')).json()")
            assert not info["live"] and not info["spent"] and not info["cap"]
            papers = p.evaluate(
                "async () => (await fetch('./replay/papers.json')).json()"
            )
            assert not any(r.get("pdf") for r in papers)
            painted = check_previews(p)
            if screenshots:
                screenshots.mkdir(exist_ok=True, parents=True)
                (screenshots / "pages-home.png").write_bytes(painted)
            search = p.get_by_label("Search recorded analyses")
            search.fill("74da761a4571")
            expect(p.locator(".exampleDesk")).to_have_count(1)
            search.press("Enter")
            frame = p.frame_locator("iframe.viz").first
            node = frame.locator('circle[r="3.7"]')
            expect(node).to_have_count(60)
            expect(frame.locator("svg path")).to_have_count(418)
            p.get_by_role("button", name="Inspect", exact=True).first.click()
            # The iframe is scaled to the card. Convert the SVG coordinates to
            # CSS pixels in the top-level page for a real mouse movement.
            box = p.locator("iframe.viz").first.bounding_box()
            x, y = node.first.evaluate("""el => {
              const r = el.getBoundingClientRect()
              return [(r.x+r.width/2)/innerWidth, (r.y+r.height/2)/innerHeight]
            }""")
            p.mouse.move(box["x"] + x * box["width"], box["y"] + y * box["height"])
            expect(node.first).to_have_attribute("stroke-width", "2.2")
            assert frame.locator('path[stroke-width="1.7"]').count()
            if screenshots:
                p.screenshot(path=screenshots / "pages-bundling.png")
            print("PASS search, 60 nodes, 418 paths, real pointer hover")
            p.get_by_role("button", name="Done", exact=True).first.click()
            p.get_by_title("Show execution", exact=True).first.click()
            expect(p.locator("aside.inspect")).to_contain_text("Recorded run")
            p.get_by_title("Inspect source", exact=True).first.click()
            p.get_by_label("Run artifact").select_option("view.js")
            expect(p.locator("aside.inspect pre")).to_have_text(
                (ROOT / "examples/74da761a4571/view.js").read_text()
            )
            p.get_by_title("Close details", exact=True).click()
            p.get_by_title("Figure Studio", exact=True).first.click()
            with p.expect_download() as download:
                p.get_by_role("button", name="SVG", exact=True).first.click()
            assert (
                len(ET.parse(download.value.path()).getroot().findall(".//{*}path"))
                == 418
            )
            p.get_by_title("Compare with parent", exact=True).first.click()
            expect(
                p.locator('article[data-run="42f5db75cfcc"] iframe.viz')
            ).to_have_count(1)
            print(
                "PASS recorded steps, exact generated JS, SVG export and parent comparison"
            )
            for result in info["history"]:
                uid = result["id"]
                p.evaluate("localStorage.clear()")
                p.goto(base + "?home")
                search.fill(uid)
                search.press("Enter")
                frame.locator("svg").first.wait_for(state="attached")
                assert frame.locator("svg").first.locator("*").count() > 2, uid
                assert (
                    p.locator("iframe.viz").first.get_attribute("sandbox")
                    == "allow-scripts"
                )
                trace = p.evaluate(
                    "async id => (await fetch('./replay/runs/'+id+'/trace.json')).json()",
                    uid,
                )
                assert trace["result"]["id"] == uid and trace["events"]
                assert trace["events"] == [
                    json.loads(row)
                    for row in (ROOT / "examples" / uid / "events.jsonl")
                    .read_text()
                    .splitlines()
                ]
            print("PASS all 8 interactive chart frames and original event logs")
            p.get_by_title("Home", exact=True).first.click()
            p.get_by_label("New canvas name").fill("Methods")
            p.get_by_title("Create canvas", exact=True).click()
            p.wait_for_url(base + "?desk")
            expect(p.locator(".projectSwitch")).to_contain_text("Methods")
            p.emulate_media(reduced_motion="reduce")
            check_reading(p, papers, screenshots)
            p.wait_for_load_state("networkidle")
            assert not failures, failures[:4]
            print(
                "PASS canvas creation at repository prefix,",
                len(requests),
                "local GETs, no API calls, writes or external requests",
            )
        except Exception:
            print("Browser failures", failures[:5])
            if screenshots:
                screenshots.mkdir(exist_ok=True, parents=True)
                p.screenshot(path=screenshots / "pages-error.png")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("url")
    parser.add_argument("--screenshots", type=Path)
    opts = parser.parse_args()
    check(opts.url, opts.screenshots)
