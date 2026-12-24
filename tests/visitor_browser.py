"""Local HTTPS rehearsal of a private installation. No API key or public listener."""

import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from xml.etree import ElementTree as ET

from check_previews import check_previews
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from render import chromium_path

HOST = "review.test"
BASE = "https://" + HOST
# A test-only TLS terminator. Both servers have ephemeral loopback ports.
PROXY = """
const https = require("node:https"), http = require("node:http"), fs = require("node:fs");
const server = https.createServer({
  key: fs.readFileSync("key.pem"), cert: fs.readFileSync("test.pem")
}, (req, res) => {
  const upstream = http.request({
    host: "127.0.0.1", port: +process.argv[1], method: req.method, path: req.url,
    headers: {...req.headers, "x-forwarded-proto": "https"}
  }, reply => {
    res.writeHead(reply.statusCode, reply.headers);
    reply.pipe(res);
  });
  upstream.on("error", () => {res.writeHead(502); res.end()});
  req.pipe(upstream);
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
"""


@contextmanager
def service(home, env):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        args = [
            sys.executable,
            "-m",
            "uvicorn",
            "app:app",
            "--fd",
            str(sock.fileno()),
            "--proxy-headers",
            "--forwarded-allow-ips=127.0.0.1",
            "--no-access-log",
            "--log-level=warning",
        ]
        app = subprocess.Popen(args, env=env, cwd=ROOT, pass_fds=(sock.fileno(),))
        try:
            for _ in range(150):
                if app.poll() is not None:
                    raise RuntimeError("Local review server failed to start")
                if sock.getsockopt(socket.SOL_SOCKET, socket.SO_ACCEPTCONN):
                    break
                time.sleep(0.1)
            else:
                raise RuntimeError("Local review server not ready")
            proxy = subprocess.Popen(
                ["node", "-e", PROXY, str(port)],
                cwd=home,
                env={"PATH": os.environ["PATH"]},
                stdout=subprocess.PIPE,
                text=True,
            )
            try:
                yield int(proxy.stdout.readline())
            finally:
                proxy.terminate()
                proxy.wait(timeout=10)
        finally:
            app.terminate()
            app.wait(timeout=10)


def check(home):
    password = secrets.token_urlsafe(32)
    env = {
        "HOME": str(home),
        "PATH": os.environ["PATH"],
        "TRACELEAF_VISITOR": "1",
        "TRACELEAF_REPLAY_ONLY": "1",
        "TRACELEAF_HOST": HOST,
        "TRACELEAF_ACCESS": password,
        "TRACELEAF_EXPIRES": str(int(time.time()) + 300),
        "RUN_BUDGET_USD": "20",
        "CANVAS_RUNS": str(home / ".local/state/whales-visitor/runs"),
    }
    subprocess.run(
        [
            "openssl",
            "req",
            "-x509",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-days",
            "1",
            "-subj",
            "/CN=" + HOST,
            "-addext",
            "subjectAltName=DNS:" + HOST,
            "-keyout",
            "key.pem",
            "-out",
            "test.pem",
        ],
        check=True,
        cwd=home,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        [sys.executable, "replay.py"],
        check=True,
        env=env,
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
    )
    with service(home, env) as port, sync_playwright() as pw:
        b = pw.chromium.launch(
            executable_path=chromium_path(),
            chromium_sandbox=True,
            args=[
                "--no-proxy-server",
                f"--host-resolver-rules=MAP {HOST} 127.0.0.1:{port}",
            ],
        )
        try:
            # Trust is relaxed only inside this test context for the throwaway certificate.
            ctx = b.new_context(
                http_credentials={
                    "username": "reviewer",
                    "password": password,
                    "origin": BASE,
                },
                ignore_https_errors=True,
                viewport={"width": 1440, "height": 900},
            )
            p = ctx.new_page()
            p.set_default_timeout(8500)
            errors, writes = [], []
            p.on("pageerror", lambda e: errors.append(str(e)[:110]))

            def restrict(route):
                r = route.request
                if not r.url.startswith(BASE + "/"):
                    errors.append("unexpected outbound request")
                    return route.abort()
                if r.method != "GET":
                    writes.append(r.url[len(BASE) :])
                    if r.url != BASE + "/api/datasets":
                        return route.abort()
                route.continue_()

            ctx.route("**/*", restrict)
            # Replay gallery must remain usable on a slow connection and a failed PNG.
            held, failed = [], []
            preview_route = "**/api/runs/*/file/preview.png*"

            def delay_images(route):
                url = route.request.url
                if "/74da761a4571/" in url:
                    held.append(route)
                elif "/399fe2537f51/" in url:
                    failed.append(url)
                    route.abort("connectionreset")
                elif "/e47280579300/" in url and "?" not in url:
                    route.abort("connectionreset")
                else:
                    route.continue_()

            p.route(preview_route, delay_images)
            p.goto(BASE + "/?home", wait_until="domcontentloaded")
            p.locator(".exampleDesk").first.wait_for()
            assert not p.locator(".blankMini").count()
            assert not p.locator(".ask,[title='Ask Agent'],.profilePick").count()
            assert not p.get_by_placeholder("Ask a question about your data…").count()
            p.locator(".runPreview.failed").wait_for()
            p.locator(".runPreview.pending").first.wait_for()
            assert len(held) == 1 and len(failed) == 2, (len(held), failed)
            held[0].continue_()
            p.wait_for_function(
                "document.querySelectorAll('.runPreview.ready').length===7"
            )
            assert p.locator(".exampleDesk").count() == 8
            assert (
                p.locator(".exampleDesk")
                .filter(has_text="Preview unavailable")
                .is_enabled()
            )
            assert p.locator(".runPreview.ready img").evaluate_all(
                "imgs=>imgs.every(i=>i.complete && i.naturalWidth>0 && i.getBoundingClientRect().width>0)"
            )
            p.unroute(preview_route)
            p.reload()
            p.wait_for_function(
                "document.querySelectorAll('.runPreview.ready').length===8"
            )
            assert p.locator(".runPreview.ready img").evaluate_all(
                "imgs=>imgs.every(i=>i.naturalWidth>0)"
            )
            painted = check_previews(p)
            if out := os.getenv("TRACELEAF_TEST_EVIDENCE"):
                (Path(out) / "visitor-replay-ready.png").write_bytes(painted)
            field = p.get_by_label("Search recorded analyses")
            field.fill("74da761a4571")
            assert p.locator(".exampleDesk").count() == 1
            print(
                "PASS slow preview, automatic GET retry, persistent failure fallback, 8 decoded thumbnails, searchable replay"
            )
            info = p.evaluate("async () => (await fetch('/api/session')).json()")
            assert (
                len(info["history"]) == 8 and info["spent"] == 0 and info["cap"] == 20
            )
            assert not info["live"] and info["visitor_until"] == int(
                env["TRACELEAF_EXPIRES"]
            )
            print(
                "PASS HTTPS proxy, private login, eight replays, dedicated empty ledger"
            )
            # Fail only the reads of the saved run. Do not resubmit a question.
            attempts = []

            def drop_status(route):
                attempts.append(route.request.url)
                if len(attempts) <= 4:
                    route.abort("connectionreset")
                else:
                    route.continue_()

            p.route("**/api/runs/74da761a4571", drop_status)
            p.locator(".exampleDesk").first.click()
            p.get_by_text("Reconnecting", exact=True).first.wait_for()
            p.get_by_role("button", name="Reconnect to task").click(timeout=18000)
            p.frame_locator("iframe.viz").first.locator("svg path").first.wait_for(
                state="attached"
            )
            assert len(attempts) == 5 and len(set(attempts)) == 1 and not writes
            print(
                "PASS four dropped status reads, manual recovery of the same ID, no resubmission"
            )
            p.get_by_title("Figure Studio", exact=True).first.click()
            with p.expect_download() as download:
                p.get_by_role("button", name="SVG", exact=True).first.click()
            assert (
                len(ET.parse(download.value.path()).getroot().findall(".//{*}path"))
                > 100
            )
            print("PASS private chart iframe and SVG download")
            assert not p.locator(".ask, [title='Ask Agent'], .profilePick").count()
            assert not p.get_by_role("button", name="Follow up", exact=True).count()
            assert p.get_by_title("Browse recorded analyses", exact=True).is_visible()
            # Private replay still allows explicit non-model imports from the canvas.
            with p.expect_file_chooser() as chooser:
                p.get_by_title("Import files", exact=True).click()
            chooser.value.set_files(ROOT / "evaluation/sensitivity.csv")
            p.locator(".tablesDialog").wait_for()
            assert not writes
            p.get_by_role("button", name="Add table to canvas").click()
            p.locator(".dataSlip").first.wait_for()
            assert not p.get_by_role("button", name="Understand my data").count()
            assert not p.get_by_title("Run analysis", exact=True).count()
            assert writes == ["/api/datasets"] and not errors, (writes, errors)
            print(
                "PASS explicit upload without misleading live controls or model requests"
            )
            p.get_by_title("Home", exact=True).first.click()
            p.get_by_label("Search recorded analyses").wait_for()
            field = p.get_by_placeholder("Ask a question about your data…")
            # UI fixtures only. The server has no key and no requests reach a model.
            fixture = dict(info, live=True, spent=2.50)
            p.route("**/api/session?*", lambda r: r.fulfill(json=fixture))
            seen = []

            def intercept(route):
                seen.append(
                    (
                        route.request.headers.get("x-traceleaf-confirmed"),
                        route.request.post_data_json,
                    )
                )
                route.fulfill(status=429, json={"detail": "Test limit reached"})

            p.route("**/api/runs", intercept)
            p.goto(BASE + "/?home")
            p.locator(".railNote").filter(has_text="Private trial").wait_for()
            assert "$17.50 left of $20.00" in p.locator(".railNote").inner_text()
            p.wait_for_function(
                "document.querySelectorAll('.runPreview.ready').length===3"
            )
            assert p.get_by_role("button", name="Upload data", exact=True).is_visible()
            assert not p.get_by_label("Search recorded analyses").count()
            field.fill("Compare the years")
            field.press("Enter")
            once = p.get_by_role("button", name="Run once")
            once.wait_for()
            assert once.is_enabled() and not seen
            p.get_by_label("Limit per task").select_option("0.5")
            once.click()
            p.get_by_text("Error: Test limit reached", exact=True).wait_for()
            assert (
                len(seen) == 1 and seen[0][0] == "1" and seen[0][1]["limit_usd"] == 0.5
            )
            assert seen[0][1]["question"] == "Compare the years"
            assert p.locator(".plan textarea").input_value() == "Compare the years"
            p.get_by_title("Cancel plan", exact=True).click()
            fixture["spent"] = 20
            p.get_by_title("Home", exact=True).first.click()
            field.fill("Try again")
            field.press("Enter")
            p.get_by_text("Trial budget used.", exact=False).first.wait_for()
            assert once.is_disabled() and len(seen) == 1 and not errors
            p.get_by_role("button", name="View recorded analyses").click()
            p.locator(".exampleDesk").first.wait_for()
            print(
                "PASS UI fixtures: available balance, approved scope, retained input after rejection, exhausted trial"
            )
        finally:
            b.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="traceleaf-review-") as d:
        check(Path(d))
