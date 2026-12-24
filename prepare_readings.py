"""Cache public preprints for the reader. Do not redistribute third-party files."""

import hashlib
import json
import time
from pathlib import Path

import requests

HERE = Path(__file__).resolve().parent
CACHE = HERE / "data" / "library"
PAPERS = {
    "W2913773162": "1709.02445",
    "W4313545395": "2106.11184",
    "W4226148732": "2201.06726",
    "W4389132405": "2206.01878",
    "A2403.11164": "2403.11164v1",
    "A2502.05870": "2502.05870v1",
    "A2406.11125": "2406.11125v1",
    "A2108.06451": "2108.06451v1",
    "A2001.02746": "2001.02746v1",
}


def fetch():
    CACHE.mkdir(parents=True, exist_ok=True)
    hashes = json.loads((HERE / "reading_copies.json").read_text())
    for identifier, paper in PAPERS.items():
        target = CACHE / (identifier + ".pdf")
        if not target.exists():
            try:
                response = requests.get("https://arxiv.org/pdf/" + paper, timeout=55)
                response.raise_for_status()
                if not response.content.startswith(b"%PDF-"):
                    raise ValueError("Expected PDF")
                tmp = target.with_suffix(".tmp")
                tmp.write_bytes(response.content)
                tmp.replace(target)
            except (ValueError, requests.RequestException) as err:
                print(identifier, type(err).__name__, flush=True)
            time.sleep(3)
        if target.exists():
            current = hashlib.sha256(target.read_bytes()).hexdigest()
            print(identifier, target.stat().st_size, current, flush=True)
            if hashes.get(identifier) != current:
                print(
                    "The reading copy differs from the original snapshot. Verify the version before reusing page references."
                )


if __name__ == "__main__":
    fetch()
