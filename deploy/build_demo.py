"""Build a GitHub Pages folder from reviewed examples only. No server or credentials."""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
MANIFEST = Path(__file__).with_name("replay_manifest.json")
PRIVATE = re.compile(
    # PDF.js ships an emulated Emscripten home named /home/web_user.
    rb'/(?:home/(?!web_user")|(?:mnt|Users|dev/shm)/)|sk-[\w-]{18,}|-----BEGIN [^-]*PRIVATE KEY|TRACELEAF_ACCESS=|NGROK_AUTHTOKEN=|OPENAI_API_KEY='
)


def check_examples():
    reviewed = json.loads(MANIFEST.read_text())
    folders = ROOT / "examples"
    if not reviewed or {p.name for p in folders.iterdir()} != set(reviewed):
        raise ValueError("Review the examples before changing the public manifest.")
    for uid, expected in reviewed.items():
        folder = folders / uid
        if not re.fullmatch("[a-f0-9]{12}", uid) or folder.is_symlink():
            raise ValueError("Invalid example directory.")
        digest = hashlib.sha256()
        for file in sorted(folder.iterdir()):
            if file.is_symlink() or not file.is_file():
                raise ValueError("Expected plain files in the public examples.")
            digest.update(
                file.name.encode() + b"\0" + hashlib.sha256(file.read_bytes()).digest()
            )
        if digest.hexdigest() != expected:
            raise ValueError("Re-review this run before release: " + uid)
    return reviewed


def write_json(file, data):
    file.write_text(
        json.dumps(data, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )


def export_replay(site, scratch):
    ids = check_examples()
    # Run only in this build subprocess. Never consult the developer's workspace.
    os.environ.clear()
    os.environ.update(
        HOME=str(scratch),
        CANVAS_RUNS=str(scratch / "runs"),
        TRACELEAF_REPLAY_ONLY="1",
        RUN_BUDGET_USD="0",
    )
    sys.path.insert(0, str(ROOT))
    import prepare_readings

    prepare_readings.CACHE = scratch / "no-pdfs"
    import app
    import replay

    replay.replay()
    dest = site / "replay"
    dest.mkdir()
    for collection in ("main", "hci"):
        info = app.session(collection)
        if (
            info["live"]
            or info["spent"]
            or info["stopped"]
            or info["custom_data"]
            or {r["id"] for r in info["history"]} != set(ids)
        ):
            raise ValueError("Unexpected session state.")
        info["history"].sort(key=lambda r: r["created"], reverse=True)
        write_json(dest / (collection + ".json"), info)
    papers = app.library()
    if any("pdf" in paper or "fingerprint" in paper for paper in papers):
        raise ValueError("Reading copies must stay private.")
    write_json(dest / "papers.json", papers)
    for uid in ids:
        trace = app.details(uid)
        if (
            trace["result"]["id"] != uid
            or trace["request"]["id"] != uid
            or not trace["events"]
        ):
            raise ValueError("Invalid recording " + uid)
        if trace["request"].get("parent") and trace["request"]["parent"] not in ids:
            raise ValueError("Missing parent recording")
        run = dest / "runs" / uid
        (run / "file").mkdir(parents=True)
        write_json(run / "trace.json", trace)
        (run / "frame.html").write_bytes(app.frame(uid).body)
        for name in trace["artifacts"]:
            if not app.artifact_name(name):
                raise ValueError("Unexpected artifact")
            source = app.RUNS / uid / name
            suffix = "" if name.endswith(".png") else ".txt"
            shutil.copyfile(source, run / "file" / (name + suffix))
    print(f"Exported {len(ids)} runs and {len(papers)} bibliographic records")


def build(site, archive):
    if site.exists() or (
        archive and (archive.exists() or archive.is_relative_to(site))
    ):
        raise ValueError(
            "Choose new, separate destinations. Existing files are never merged."
        )
    if (
        list(WEB.glob(".env*"))
        or (WEB / "public").exists()
        and any((WEB / "public").iterdir())
    ):
        raise ValueError(
            "Build in a clean checkout without Vite dotenv or public files."
        )
    with tempfile.TemporaryDirectory() as tmp:
        scratch = Path(tmp)
        dest = scratch / "site"
        env = {"PATH": os.environ["PATH"], "HOME": tmp, "VITE_TRACELEAF_REPLAY": "1"}
        for args in (
            ["tsc", "--noEmit"],
            ["vite", "build", "--base=./", "--outDir", str(dest)],
        ):
            subprocess.run(
                [WEB / "node_modules/.bin" / args[0], *args[1:]],
                cwd=WEB,
                env=env,
                check=True,
            )
        if {f.name for f in dest.iterdir()} != {"index.html", "assets"}:
            raise ValueError("Unexpected public files.")
        index = dest / "index.html"
        index.write_text(
            index.read_text()
            .replace(
                "<head>",
                """<head>
    <meta name="referrer" content="no-referrer" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' https://arxiv.org/pdf/; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' https://carlbergstrom.com/publications/pdfs/2018Science.pdf; object-src 'none'; form-action 'none'; base-uri 'none'" />""",
            )
            .replace("TraceLeaf · 循页", "TraceLeaf · Interactive replay")
        )
        (dest / ".nojekyll").touch()
        export_replay(dest, scratch)
        files = sorted(f for f in dest.rglob("*") if f.is_file())
        for file in files:
            if (
                file.is_symlink()
                or file.suffix.lower() in {".pdf", ".map", ".sqlite", ".csv", ".env"}
                or PRIVATE.search(file.read_bytes())
            ):
                raise ValueError(
                    "Review potentially private content: " + str(file.relative_to(dest))
                )
        shutil.copytree(dest, site)
        if archive:
            archive.parent.mkdir(parents=True, exist_ok=True)
            with ZipFile(archive, "x", compression=ZIP_DEFLATED) as z:
                for file in files:
                    z.write(file, file.relative_to(dest))
            print(
                "SHA-256",
                hashlib.sha256(archive.read_bytes()).hexdigest(),
                archive.name,
            )
        print("PASS", len(files), "static files. Local build only.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("site", type=Path)
    parser.add_argument("--zip", type=Path)
    args = parser.parse_args()
    build(args.site.resolve(), args.zip.resolve() if args.zip else None)
