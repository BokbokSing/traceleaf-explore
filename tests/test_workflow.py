"""Offline integrity, runtime and regression tests. No billed calls."""

import csv
import hashlib
import statistics as stats
import sys
from collections import Counter
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import workflow as wf
from engine import harness
from engine.isolation import execute
from geometry import BUNDLE, FORCE
from render import pack

SAMPLE = wf.HERE / "sample"
ARCHIVE = wf.HERE / "examples"


def rows(path):
    with path.open(newline="") as f:
        return list(csv.DictReader(f))


def payload(uid):
    return wf.read(ARCHIVE / uid / "values.json")


def test_data_integrity():
    works = rows(SAMPLE / "works.csv")
    authors = rows(SAMPLE / "authorship.csv")
    counts = Counter(r["work_id"] for r in authors)
    assert len({r["work_id"] for r in works}) == len(works) == 300
    assert len({(r["work_id"], r["author_id"]) for r in authors}) == len(authors) == 1318
    assert all(counts[w["work_id"]] == int(w["team_size"] or 0) for w in works)
    assert sum(not w["team_size"] for w in works) == 2


def test_graph():
    works = {r["work_id"]: r for r in rows(SAMPLE / "works.csv")}
    links = rows(SAMPLE / "citations.csv")
    all_edges = set((r["citing_id"], r["cited_id"]) for r in links)
    assert len(links) == len(all_edges) == 864
    assert all(a in works and b in works and a != b for a, b in all_edges)
    degree = Counter(n for pair in all_edges for n in pair)
    top = set(sorted(works, key=lambda x: (-degree[x], x))[:60])
    induced = {(a, b) for a, b in all_edges if a in top and b in top}
    assert len(induced) == 418
    assert sum(works[a]["field"] != works[b]["field"] for a, b in induced) == 85
    for uid in [FORCE, BUNDLE]:
        data = payload(uid)["data"]
        assert {n["id"] for n in data["nodes"]} == top and len(data["nodes"]) == 60
        assert {(l["source"], l["target"]) for l in data["edges"]} == induced and len(
            data["edges"]
        ) == 418
        for n in data["nodes"]:
            for k in ["title", "field", "subfield"]:
                assert works[n["id"]][k] == n[k]
    assert (ARCHIVE / FORCE / "values.json").read_bytes() == (
        ARCHIVE / BUNDLE / "values.json"
    ).read_bytes()
    result = wf.read(ARCHIVE / BUNDLE / "result.json")
    assert result["parent"] == FORCE and result["reused"]


def test_statistics_and_revision():
    works = rows(SAMPLE / "works.csv")
    trend = payload("399fe2537f51")["data"]
    assert len(trend) == 8
    for r in trend:
        year = [w for w in works if int(w["year"]) == r["year"]]
        valid = [int(w["team_size"]) for w in year if w["team_size"]]
        assert len(valid) == r["sample_size"] >= 5
        assert len(year) - len(valid) == r["missing_count"]
        assert stats.median(valid) == r["median_team_size"]
    for uid, period in [("bfe5690aceb8", False), ("9f26e664f8be", True)]:
        check = payload(uid)["checks"]
        for kind in ("article", "review"):
            subset = [
                int(r["cited_by_count"])
                for r in works
                if r["type"] == kind and (not period or 2020 <= int(r["year"]) <= 2023)
            ]
            assert stats.median(subset) == check["group_medians"][kind]
            assert len(subset) == check["group_counts"][kind]
    r = wf.read(ARCHIVE / "9f26e664f8be/result.json")
    assert r["parent"] == "bfe5690aceb8" and not r["reused"]


def test_generalization():
    groups = Counter((r["field"], r["subfield"]) for r in rows(SAMPLE / "works.csv"))
    fields = payload("e47280579300")["data"]["root"]["children"]
    assert len(fields) == 13 and len(groups) == 34
    assert {
        (r["field"], r["subfield"]): r["count"] for f in fields for r in f["children"]
    } == groups
    alt = wf.HERE / "evaluation"
    source = rows(alt / "sensitivity.csv")
    cells = wf.read(alt / "bb5db7e29d17" / "values.json")["data"]["cells"]
    assert len({(c["decade"], c["team_size"]) for c in cells}) == len(cells) == 50
    for c in cells:
        selected = [
            r
            for r in source
            if int(r["pub_year"]) // 10 * 10 == c["decade"]
            and int(r["team_size"]) == c["team_size"]
        ]
        assert len(selected) == 10
        n = sum(int(r["n"]) for r in selected)
        assert n == c["total_papers"] and sum(
            float(r["sum_d"]) for r in selected
        ) / n == pytest.approx(c["mean_d"])


def test_replay_has_matching_sources():
    from library import HCI

    for item in ARCHIVE.iterdir():
        if not item.is_dir():
            continue
        r = wf.read(item / "result.json")
        observed = wf.catalog(HCI if r.get("collection") == "hci" else SAMPLE)["files"]
        key = hashlib.sha256((item / "values.json").read_bytes()).hexdigest()[:12]
        assert r["data_id"] == key
        assert all(
            v["sha256"] == observed[k]["sha256"]
            for k, v in wf.read(item / "catalog.json")["files"].items()
        )
        assert wf.read(item / "review.json")["valid"]
        assert not wf.read(item / "browser.json")["invalid"]
        assert not r.get("parent") or (ARCHIVE / r["parent"] / "result.json").is_file()


def test_isolation(monkeypatch, tmp_path):
    monkeypatch.setenv("TEST_PARENT_ONLY", "yes")
    path = tmp_path / "data.csv"
    path.write_text("index\n1")
    out = execute(
        """import os, pathlib
assert 'TEST_PARENT_ONLY' not in os.environ
assert 'OPENAI_API_KEY' not in os.environ
assert not pathlib.Path('/home').exists()
assert not pathlib.Path('/dev/shm').joinpath('fsu-whales-'+str(os.getuid())).exists()
assert open('data.csv').read().endswith('1')
try:open('data.csv','w')
except OSError:print('read-only')
""",
        {"data.csv": path},
    )
    assert out.strip() == "read-only" and path.read_text() == "index\n1"
    with pytest.raises(ValueError):
        wf.run_analysis("print('NaN')", {})
    with pytest.raises(ValueError):
        wf.run_analysis("print('{}')", {})


def test_paths_and_render():
    for s in ["../1234abcd", "Z" * 12, "", "/dev/shm"]:
        with pytest.raises(ValueError):
            wf.resolve(s)
    with pytest.raises(ValueError):
        pack('fetch("https://invalid.example")', [])
    with pytest.raises(ValueError):
        pack("</script>", [])
    assert r"\u003c/script>" in pack("return;", {"value": "</script>"})


def test_budget_no_network(monkeypatch, tmp_path):
    monkeypatch.setattr(harness, "LEDGER", tmp_path / "budget.sqlite")
    monkeypatch.setattr(harness, "BUDGET", 0.005)
    harness.reserve("a", "test", "analyst", "gpt-5.4-mini", "", 500)
    assert 0 < harness.total() < 0.005
    with pytest.raises(harness.ProviderError):
        harness.reserve("b", "test", "analyst", "gpt-5.4-mini", "", 500)
    with pytest.raises(ValueError):
        harness.reserve("c", "test", "analyst", "unpriced", "", 1)


def test_failed_code_revised(monkeypatch, tmp_path):
    run = harness.Run(tmp_path)
    prompts = []

    def answer(role, prompt, **kwargs):
        prompts.append(prompt)
        return "valid" if len(prompts) > 1 else "invalid"

    monkeypatch.setattr(run, "call", answer)

    def evaluate(src):
        if src.strip() == "invalid":
            raise ValueError("fixture failure")
        return 3

    assert run.build("tester", "query", "sample.py", evaluate) == ("valid\n", 3)
    assert "fixture failure" in prompts[1]
    assert (tmp_path / "sample.py").read_text() == "valid\n"


def test_local_http(monkeypatch, tmp_path):
    import app
    from fastapi.testclient import TestClient

    monkeypatch.setattr(wf, "RUNS", ARCHIVE)
    monkeypatch.setattr(app, "RUNS", ARCHIVE)
    monkeypatch.setattr(harness, "LEDGER", tmp_path / "budget.sqlite")
    with TestClient(app.app) as client:
        assert client.post("/api/runs", json={}).status_code == 403
        assert (
            client.post(
                "/api/runs",
                json={"question": "x"},
                headers={"origin": "https://external.invalid", "x-canvas": "1"},
            ).status_code
            == 403
        )
        assert client.get("/api/session", headers={"host": "external.invalid"}).status_code == 400
        assert (
            client.post(
                "/api/runs", json={"question": "   "}, headers={"x-canvas": "1"}
            ).status_code
            == 422
        )
        assert client.get("/api/runs/000000000000").status_code == 404
        base = "/api/runs/" + BUNDLE
        assert client.get(base + "/file/.env").status_code == 404
        assert client.get(base + "/file/analysis.py").status_code == 200
        response = client.get(base + "/frame")
        assert "sandbox allow-scripts" in response.headers["content-security-policy"]
        assert "connect-src 'none'" in response.text
        assert not client.get(base).json().get("error")
        assert client.get("/api/session").json()["cap"] <= 15
