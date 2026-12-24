"""Check the built application, one archived calculation and both local sandboxes."""

import argparse
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def check(visitor=False, require_pdfs=False):
    if sys.prefix == sys.base_prefix or os.geteuid() == 0:
        raise SystemExit("Run as the unprivileged service user in its Python venv.")
    if not (ROOT / "web/dist/index.html").is_file():
        raise SystemExit("Build the web app first.")
    index = json.loads((ROOT / "web/dist/library-index.json").read_text())
    if not index:
        raise SystemExit("Build the web library index first.")
    from prepare_readings import CACHE
    from render import pack, verify
    from workflow import RUNS, TABLES, read, run_analysis

    if visitor:
        from app import invitation
        from engine.harness import BUDGET, LEDGER

        if not invitation or not (0 < BUDGET <= 20):
            raise SystemExit(
                "Expected a private trial and a positive capped allowance."
            )
        if TABLES != ROOT / "sample" or LEDGER.parent != RUNS.parent:
            raise SystemExit("Review the trial storage and sample set.")
        replay = os.environ.get("TRACELEAF_REPLAY_ONLY") == "1"
        if not replay and not os.environ.get("OPENAI_API_KEY", "").strip():
            raise SystemExit("Dedicated service key missing. Live trial not started.")
        RUNS.mkdir(mode=0o700, parents=True, exist_ok=True)
        with tempfile.TemporaryFile(dir=RUNS):
            pass
        print("PASS private host, expiration, trial storage and limit")
        print("Replay only" if replay else "Live mode, dedicated key present")
    sample = ROOT / "examples/399fe2537f51"
    files = {k: ROOT / "sample" / k for k in read(sample / "catalog.json")["files"]}
    payload = run_analysis((sample / "analysis.py").read_text(), files)
    if payload != read(sample / "values.json"):
        raise SystemExit(
            "Archived calculation changed. Check the sample and Python dependencies."
        )
    with tempfile.TemporaryDirectory() as temp:
        html = pack((sample / "view.js").read_text(), payload["data"])
        report = verify(html, Path(temp))
        print(
            "PASS isolated Python matched archived data, Chromium rendered",
            report["visible"],
            "visible marks",
        )
    manifest = read(ROOT / "reading_copies.json")
    present = 0
    for uid, digest in manifest.items():
        pdf = CACHE / (uid + ".pdf")
        if pdf.is_file():
            if hashlib.sha256(pdf.read_bytes()).hexdigest() != digest:
                raise SystemExit("Verify the changed paper version for " + uid)
            present += 1
    print(f"Reading copies checked: {present}/{len(manifest)}")
    if require_pdfs and present != len(manifest):
        raise SystemExit(
            "Run prepare_readings.py and verify the public preprints first."
        )
    print(
        "No model call. Public DNS, certificate trust and provider access still need host checks."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--visitor", action="store_true")
    parser.add_argument("--require-pdfs", action="store_true")
    args = parser.parse_args()
    check(args.visitor, args.require_pdfs)
