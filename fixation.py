"""Rebuild the Design Fixation collection from an arXiv Atom response."""

import csv
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent / "collections/hci"
URL = "https://export.arxiv.org/api/query?search_query=all:%22design%20fixation%22&start=0&max_results=18"


def curate(blob):
    root = ET.fromstring(blob)
    rows = []
    for paper in root.findall("{*}entry"):
        link = paper.findtext("{*}id").replace("http://", "https://")
        version = link.split("/")[-1]
        uid = "A" + re.sub("v[0-9]+$", "", version)
        authors = [a.findtext("{*}name") for a in paper.findall("{*}author")]
        categories = [c.get("term") for c in paper.findall("{*}category")]
        rows.append(
            [
                uid,
                " ".join(paper.findtext("{*}title").split()),
                paper.findtext("{*}published")[:4],
                len(authors),
                " | ".join(authors),
                paper.find("{*}primary_category").get("term"),
                len(categories),
                link,
            ]
        )
    assert rows and len(set(x[0] for x in rows)) == len(rows)
    ROOT.mkdir(parents=True, exist_ok=True)
    with (ROOT / "works.csv").open("w", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(
            [
                "work_id",
                "title",
                "year",
                "team_size",
                "authors",
                "primary_category",
                "category_count",
                "url",
            ]
        )
        out.writerows(rows)
    (ROOT / "source.json").write_text(
        json.dumps(
            dict(
                source=URL,
                retrieved=root.findtext("{*}updated"),
                works=len(rows),
                population="arXiv search for the phrase “design fixation”. First 18 records, API relevance order. Original submission year and authors on the returned version. Includes related papers. This is a search sample, not a census.",
                category_count="Number of arXiv subject codes on a record. These are indexing labels, not independent measures of interdisciplinarity.",
            ),
            indent=2,
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    if len(sys.argv) > 1:
        curate(Path(sys.argv[1]).read_bytes())
    else:
        r = requests.get(URL, timeout=45)
        r.raise_for_status()
        curate(r.content)
