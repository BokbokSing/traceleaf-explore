"""Local, versioned reading copies, catalog and per-run table subsets."""

import csv
import hashlib
import json
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

from prepare_readings import CACHE, PAPERS

HERE = Path(__file__).resolve().parent
HCI = HERE / "collections" / "hci"
ROOT = HERE / "sample"
SEED = "W2913773162"


def rows(file):
    with file.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


@lru_cache(maxsize=24)
def digest(path, timestamp):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def documents():
    authors = defaultdict(list)
    for row in rows(ROOT / "authorship.csv"):
        authors[row["work_id"]].append(row["author_name"])
    records = []
    for collection, folder in [("main", ROOT), ("hci", HCI)]:
        for row in rows(folder / "works.csv"):
            k = row["work_id"]
            records.append(
                dict(
                    id=k,
                    collection=collection,
                    title=row["title"],
                    year=int(row["year"]),
                    by=row.get("authors", "").split(" | ")
                    if collection == "hci"
                    else authors[k],
                    field=row.get("field") or row["primary_category"],
                    topic=row.get("topic", ""),
                    citations=int(row["cited_by_count"])
                    if row.get("cited_by_count")
                    else None,
                    url=row.get("doi") or row.get("url") or "https://openalex.org/" + k,
                )
            )
    records.append(
        dict(
            id=SEED,
            collection="main",
            title="Large teams develop and small teams disrupt science and technology",
            by=["Lingfei Wu", "Dashun Wang", "James A. Evans"],
            year=2019,
            field="Nature",
            topic="Science of science",
            url="https://doi.org/10.1038/s41586-019-0941-9",
            seed=True,
        )
    )
    for r in records:
        k = r["id"]
        if k in PAPERS:
            r["version"] = "arXiv " + PAPERS[k]
            r["preprint"] = "https://arxiv.org/abs/" + PAPERS[k]
            if (CACHE / (k + ".pdf")).is_file():
                cached = CACHE / (k + ".pdf")
                r["fingerprint"] = digest(cached, cached.stat().st_mtime_ns)
                r["pdf"] = "/api/papers/" + k + "/pdf"
    return records


def validate_selection(folder, ids):
    requested = list(dict.fromkeys(ids))
    if not requested:
        return []
    if not (folder / "works.csv").is_file():
        raise ValueError("Select a collection containing works.csv.")
    known = {row.get("work_id") for row in rows(folder / "works.csv")}
    if set(requested) - known:
        raise ValueError(
            "Some selected papers are outside the active dataset. Choose papers from one collection."
        )
    return requested


def prepare_tables(folder, req, default):
    """Only selected works and their associated records are visible to the analyst."""
    src = HCI if req.get("collection") == "hci" else default
    ids = req.get("work_ids")
    if not ids:
        return src
    dest = folder / "subset"
    if (dest / "source.json").exists():
        return dest
    selected = set(validate_selection(src, ids))
    dest.mkdir(exist_ok=True)
    for file in src.glob("*.csv"):
        with file.open(encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            keys = [
                k
                for k in reader.fieldnames
                if k in ["work_id", "citing_id", "cited_id"]
            ]
            if not keys:
                continue
            with (dest / file.name).open("w", newline="") as output:
                writer = csv.DictWriter(output, fieldnames=reader.fieldnames)
                writer.writeheader()
                for row in reader:
                    if all(row[k] in selected for k in keys):
                        writer.writerow(row)
    source = (
        json.loads((src / "source.json").read_text()).get("source")
        if (src / "source.json").exists()
        else "Local CSV"
    )
    (dest / "source.json").write_text(
        json.dumps(
            dict(
                source=source,
                population=f"Explicit selection of {len(selected)} unique works. References limited to retained endpoints.",
            )
        )
    )
    return dest
