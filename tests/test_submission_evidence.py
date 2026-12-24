"""Check the two recorded follow-ups against the original snapshot, without the app."""

import csv
import json
from collections import Counter
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[1]


def sample(name):
    with (ROOT / "sample" / name).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def record(run, name):
    return json.loads((ROOT / "examples" / run / name).read_text(encoding="utf-8"))


def test_same_citations_after_layout_change():
    parent, child = "42f5db75cfcc", "74da761a4571"
    assert record(child, "request.json")["parent"] == parent
    graph = record(child, "values.json")["data"]
    assert graph == record(parent, "values.json")["data"]
    fields = {r["work_id"]: r["field"] for r in sample("works.csv")}
    links = [(r["citing_id"], r["cited_id"]) for r in sample("citations.csv")]
    assert len(fields) == 300 and len(links) == 864
    degree = Counter(w for link in links for w in link)
    selected = set(sorted(fields, key=lambda w: (-degree[w], w))[:60])
    assert {v["id"] for v in graph["nodes"]} == selected
    expected = {(a, b) for a, b in links if a in selected and b in selected}
    assert {(e["source"], e["target"]) for e in graph["edges"]} == expected
    assert len(expected) == len(graph["edges"]) == 418
    assert sum(fields[a] != fields[b] for a, b in expected) == 85


def test_filtered_followup_recounts_each_group():
    child = "9f26e664f8be"
    assert record(child, "request.json")["parent"] == "bfe5690aceb8"
    rows = [r for r in sample("works.csv") if 2020 <= int(r["year"]) <= 2023]
    actual = record(child, "values.json")["data"]["groups"]
    assert len(actual) == 2 and {g["type"] for g in actual} == {"article", "review"}
    for group in actual:
        values = [int(r["cited_by_count"]) for r in rows if r["type"] == group["type"]]
        assert (group["n"], group["median_cited_by_count"]) == (len(values), median(values))
