"""Capture a connected literature sample without runtime dependence on OpenAlex."""

import csv
import json
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent / "sample"
SEED = "W2913773162"
URL = "https://api.openalex.org/works"


def fetch(params):
    for n in range(5):
        try:
            r = requests.get(URL, params=params, timeout=40)
            r.raise_for_status()
            return r.json()
        except requests.RequestException:
            if n == 4:
                raise
            time.sleep(2**n)


def save(path, columns, rows):
    with path.open("w", encoding="utf8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(columns)
        writer.writerows(rows)


def snapshot(root=ROOT):
    base = dict(
        filter="cites:" + SEED,
        sort="cited_by_count:desc",
        per_page=100,
        select="id,doi,display_name,publication_year,cited_by_count,primary_topic,referenced_works,authorships,type",
    )
    papers = {}
    for page in range(1, 4):
        res = fetch({**base, "page": page})
        for row in res["results"]:
            papers[row["id"].split("/")[-1]] = row
        print("Retrieved", len(papers), flush=True)
    if len(papers) < 100:
        raise ValueError("Insufficient records")
    works, links, authorships = [], set(), []
    for w, d in papers.items():
        topic = d.get("primary_topic") or {}
        authors = {
            a["author"]["id"].split("/")[-1]: a["author"]["display_name"]
            for a in d["authorships"]
            if a.get("author", {}).get("id")
        }
        works.append(
            [
                w,
                d["display_name"],
                d["publication_year"],
                d["type"],
                d["cited_by_count"],
                len(authors) or None,
                (topic.get("field") or {}).get("display_name") or "Unclassified",
                (topic.get("subfield") or {}).get("display_name") or "Unclassified",
                topic.get("display_name") or "Unclassified",
                d.get("doi") or "",
            ]
        )
        authorships.extend((w, k, v) for k, v in authors.items())
        for target in d["referenced_works"]:
            t = target.split("/")[-1]
            if t != w and t in papers:
                links.add((w, t))
    root.mkdir(parents=True, exist_ok=True)
    save(
        root / "works.csv",
        "work_id title year type cited_by_count team_size field subfield topic doi".split(),
        works,
    )
    save(root / "citations.csv", ["citing_id", "cited_id"], sorted(links))
    save(root / "authorship.csv", ["work_id", "author_id", "author_name"], authorships)
    meta = dict(
        source=URL,
        params=base,
        pages=[1, 2, 3],
        retrieved=datetime.now(timezone.utc).isoformat(),
        works=len(works),
        internal_citations=len(links),
        authorships=len(authorships),
        population="High-citation works citing Wu et al. (2019). Not a representative sample. Seed excluded.",
        edges="Unique directed references between retained works only. Includes isolated works in works.csv.",
        team_size="Count of distinct author IDs in returned authorships. Missing for works with no author IDs. Truncation and missing IDs can undercount.",
        license="OpenAlex metadata, CC0. https://openalex.org/",
    )
    (root / "source.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(meta)


if __name__ == "__main__":
    snapshot()
