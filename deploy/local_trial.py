"""Check an isolated WSL trial offline. Only the explicit share command opens ngrok."""

import argparse
import base64
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from http.client import HTTPConnection
from pathlib import Path

from build_demo import ROOT, WEB, check_examples
from configure import create

CONFIG = Path.home() / ".config/traceleaf/ngrok.yml"
NGROK = Path.home() / ".local/share/traceleaf/bin/ngrok"
BROWSERS = os.getenv(
    "PLAYWRIGHT_BROWSERS_PATH", str(Path.home() / ".cache/ms-playwright")
)
RUNTIME = [
    "app.py",
    "controls.py",
    "datasets.py",
    "library.py",
    "prepare_readings.py",
    "reading_copies.json",
    "render.py",
    "replay.py",
    "vector.js",
    "visitor.py",
    "workflow.py",
    "engine/__init__.py",
    "engine/harness.py",
    "engine/isolation.py",
    "engine/model_api.py",
    "engine/session_key.py",
    "sample/works.csv",
    "sample/authorship.csv",
    "sample/citations.csv",
    "sample/source.json",
    "collections/hci/works.csv",
    "collections/hci/source.json",
    "deploy/preflight.py",
    "web/node_modules/d3/dist/d3.min.js",
    "web/node_modules/d3/package.json",
    "web/node_modules/@observablehq/plot/dist/plot.umd.min.js",
    "web/node_modules/@observablehq/plot/package.json",
]


def require_private(path):
    st = path.lstat()
    if path.is_symlink() or st.st_uid != os.getuid() or st.st_mode & 0o077:
        raise SystemExit("Expected owner-only permissions on " + path.name)


def stage(root, tests=False):
    """No links to the working tree at runtime, no personal runs or cached papers."""
    check_examples()
    if list(WEB.glob(".env*")) or (
        (WEB / "public").exists() and any((WEB / "public").iterdir())
    ):
        raise SystemExit("Build from a clean checkout without dotenv or public files.")
    files = list(RUNTIME)
    if tests:
        files.extend(
            [
                "tests/visitor_smoke.py",
                "tests/visitor_browser.py",
                "tests/check_previews.py",
                "evaluation/sensitivity.csv",
            ]
        )
    for name in files:
        dest = root / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, dest)
    shutil.copytree(ROOT / "examples", root / "examples")
    web = root / "web"
    env = {"HOME": str(root), "PATH": os.environ["PATH"]}
    subprocess.run(
        [
            WEB / "node_modules/.bin/vite",
            "build",
            "--logLevel",
            "error",
            "--outDir",
            web / "dist",
        ],
        cwd=WEB,
        env=env,
        check=True,
    )
    # Run the normal library inventory builder in a separate directory.
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        (tmp / "dist").mkdir()
        (tmp / "node_modules").symlink_to(
            WEB / "node_modules", target_is_directory=True
        )
        shutil.copyfile(WEB / "library-index.mjs", tmp / "library-index.mjs")
        subprocess.run(["node", "library-index.mjs"], cwd=tmp, env=env, check=True)
        shutil.copyfile(
            tmp / "dist/library-index.json", web / "dist/library-index.json"
        )
    if any(f.is_symlink() or f.suffix in {".pdf", ".sqlite"} for f in root.rglob("*")):
        raise SystemExit("Unexpected files in trial build.")


def environment(directory, live=False):
    if directory.resolve().is_relative_to(ROOT):
        raise SystemExit("Store each invitation outside the source tree.")
    for path in [directory, directory / "trial.env", directory / "access"]:
        require_private(path)
    host, expiry = (directory / "trial.env").read_text().splitlines()
    if not re.fullmatch(r"TRACELEAF_HOST=[a-z0-9.-]+", host) or not re.fullmatch(
        r"TRACELEAF_EXPIRES=[0-9]+", expiry
    ):
        raise SystemExit("Invalid trial.env. Use deploy/configure.py.")
    if live:
        require_private(directory / "api_key")
    home = directory / "home"
    home.mkdir(mode=0o700, exist_ok=True)
    require_private(home)
    return {
        "HOME": str(home),
        "PATH": "/usr/bin:/bin",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PLAYWRIGHT_BROWSERS_PATH": BROWSERS,
        "TRACELEAF_VISITOR": "1",
        "TRACELEAF_SYSTEMD_CREDS": "1",
        "CREDENTIALS_DIRECTORY": str(directory),
        "TRACELEAF_REPLAY_ONLY": "0" if live else "1",
        "RUN_BUDGET_USD": "20",
        "TRACELEAF_HOST": host.split("=")[1],
        "TRACELEAF_EXPIRES": expiry.split("=")[1],
        "CANVAS_RUNS": str(home / ".local/state/whales-visitor/runs"),
    }


@contextmanager
def child(args, **options):
    proc = subprocess.Popen(args, **options)
    try:
        yield proc
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=15)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()


def check_access(env, port):
    host = env["TRACELEAF_HOST"]
    password = (Path(env["CREDENTIALS_DIRECTORY"]) / "access").read_bytes().strip()
    auth = "Basic " + base64.b64encode(b"reviewer:" + password).decode()

    def call(status, credential=None, scheme="https", domain=host, path="/api/session"):
        headers = {"Host": domain, "X-Forwarded-Proto": scheme}
        if credential:
            headers["Authorization"] = credential
        conn = HTTPConnection("127.0.0.1", port, timeout=8)
        try:
            conn.request("GET", path, headers=headers)
            answer = conn.getresponse()
            if answer.status != status or (
                status in (401, 200) and answer.getheader("Cache-Control") != "no-store"
            ):
                raise RuntimeError("Invitation checks failed. Tunnel not opened.")
            return answer.read()
        finally:
            conn.close()

    call(403, auth, "http")
    call(403, auth, domain="not-the-invitation.test")
    call(401)
    call(401, "Basic dGVzdA==", path="/api/runs/74da761a4571/frame")
    session = json.loads(call(200, auth))
    if (
        sum(r["recorded"] for r in session["history"]) != 8
        or session["cap"] != 20
        or session["visitor_until"] != int(env["TRACELEAF_EXPIRES"])
        or session["live"] != (env["TRACELEAF_REPLAY_ONLY"] == "0")
    ):
        raise RuntimeError("Session checks failed. Tunnel not opened.")
    if b"TraceLeaf" not in call(200, auth, path="/"):
        raise RuntimeError("Missing trial app.")
    print(
        "PASS loopback, HTTPS and host checks, login, expiry setting, 8 replays, $20 app limit",
        flush=True,
    )


@contextmanager
def serve(root, env):
    for script in (["deploy/preflight.py", "--visitor"], ["replay.py"]):
        subprocess.run([sys.executable, *script], cwd=root, env=env, check=True)
    # Reserve an ephemeral port for the whole lifetime of the forwarding process.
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
        with child(args, cwd=root, env=env, pass_fds=(sock.fileno(),)) as app:
            for _ in range(200):
                if app.poll() is not None:
                    raise RuntimeError("Visitor service failed.")
                if sock.getsockopt(socket.SOL_SOCKET, socket.SO_ACCEPTCONN):
                    break
                time.sleep(0.1)
            else:
                raise RuntimeError("Visitor service did not start.")
            check_access(env, port)
            yield app, port


def share(root, env):
    host = env["TRACELEAF_HOST"]
    if not re.fullmatch(r"[a-z0-9-]+\.ngrok-free\.(app|dev)", host):
        raise SystemExit("Use the dev domain assigned by ngrok.")
    require_private(CONFIG.parent)
    require_private(CONFIG)
    with serve(root, env) as (app, port):
        if time.time() >= int(env["TRACELEAF_EXPIRES"]):
            raise SystemExit("Invitation expired.")
        cmd = [
            NGROK,
            "http",
            f"http://127.0.0.1:{port}",
            "--url=https://" + host,
            "--inspect=false",
            "--log=false",
            "--config",
            str(CONFIG),
        ]
        print(
            "Starting the invitation. Verify externally before sending. Ctrl+C closes it.",
            flush=True,
        )
        with child(
            cmd, cwd=root, env={"HOME": str(root), "PATH": "/usr/bin:/bin"}
        ) as tunnel:
            while time.time() < int(env["TRACELEAF_EXPIRES"]):
                if app.poll() is not None or tunnel.poll() is not None:
                    raise SystemExit("Local app or ngrok stopped. Invitation offline.")
                time.sleep(1)
            print("Invitation expired. Closing tunnel.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest="command", required=True)
    check = subs.add_parser(
        "check", help="Offline rehearsal with a temporary invitation"
    )
    check.add_argument("--browser", action="store_true")
    expose = subs.add_parser("share", help="Open the time-limited external endpoint")
    expose.add_argument("directory", type=Path)
    expose.add_argument(
        "--live",
        action="store_true",
        help="Use only the dedicated api_key in this trial directory",
    )
    args = parser.parse_args()
    if os.geteuid() == 0 or sys.prefix == sys.base_prefix:
        raise SystemExit("Use the unprivileged project Python venv.")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="traceleaf-visitor-") as tmp:
        root = Path(tmp) / "app"
        stage(root, tests=args.command == "check")
        if args.command == "check":
            trial = Path(tmp) / "trial"
            create(trial, "review.test", datetime.now(UTC) + timedelta(minutes=5))
            env = environment(trial)
            with serve(root, env):
                print("PASS no tunnel started, replay only")
            if args.browser:
                for name in ("visitor_smoke.py", "visitor_browser.py"):
                    subprocess.run(
                        [sys.executable, "tests/" + name],
                        cwd=root,
                        check=True,
                        env={
                            "PATH": os.environ["PATH"],
                            "HOME": tmp,
                            "PLAYWRIGHT_BROWSERS_PATH": BROWSERS,
                        },
                    )
        else:
            share(root, environment(args.directory.absolute(), args.live))


if __name__ == "__main__":

    def stop(*_):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, stop)
    try:
        main()
    except KeyboardInterrupt:
        print("Stopped.")
    except FileNotFoundError as err:
        raise SystemExit(
            "Required file or program missing: " + Path(err.filename).name
        ) from None
