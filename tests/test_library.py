"""Offline studio tests. The examples are evidence, never a prompt router."""

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app
import workflow
from controls import CanvasRun
from engine import harness
from library import HCI, ROOT, SEED, documents, prepare_tables, rows, validate_selection
from prepare_readings import PAPERS, CACHE

HEADERS = {"x-canvas": "1"}


def test_public_library():
    collection = documents()
    assert len(collection) == len({p["id"] for p in collection}) == 319
    assert sum(p.get("seed", False) for p in collection) == 1
    assert set(PAPERS) == {p["id"] for p in collection if p.get("preprint")}
    assert sum(p["collection"] == "hci" for p in collection) == 18
    with TestClient(app.app) as client:
        assert client.get("/api/papers/unknown/pdf").status_code == 404
        if (CACHE / (SEED + ".pdf")).exists():
            response = client.get(
                "/api/papers/" + SEED + "/pdf", headers={"Range": "bytes=0-4"}
            )
            assert response.status_code == 206 and response.content == b"%PDF-"
        assert client.get("/api/session?collection=wrong").status_code == 422


def test_induced_subsets(tmp_path):
    edge = rows(ROOT / "citations.csv")[0]
    selected = [edge["citing_id"], edge["cited_id"]]
    assert validate_selection(ROOT, selected + selected) == selected
    subset = prepare_tables(tmp_path, {"work_ids": selected + selected}, ROOT)
    assert len(rows(subset / "works.csv")) == 2
    assert {row["work_id"] for row in rows(subset / "authorship.csv")} == set(selected)
    links = rows(subset / "citations.csv")
    assert links and all(
        {row["citing_id"], row["cited_id"]} == set(selected) for row in links
    )
    with pytest.raises(ValueError):
        validate_selection(HCI, selected)
    with pytest.raises(ValueError):
        validate_selection(ROOT, [SEED])


def test_second_collection_isolated_execution(tmp_path):
    # Handwritten numerical audit, deliberately independent of the generator.
    source = prepare_tables(tmp_path, {"collection": "hci"}, ROOT)
    assert source == HCI
    program = """
import csv, json, statistics
rows=list(csv.DictReader(open("works.csv")))
sizes=[int(r["team_size"]) for r in rows]
assert all(n==len(r["authors"].split(" | ")) for r,n in zip(rows,sizes))
print(json.dumps({"summary":"Descriptive check of the search snapshot","data":{
 "papers":len(rows),"teams":[min(sizes),statistics.median(sizes),max(sizes)],
 "years":[min(r["year"] for r in rows),max(r["year"] for r in rows)],
 "authorships":sum(sizes)}}))
"""
    observed = workflow.run_analysis(program, {"works.csv": source / "works.csv"})[
        "data"
    ]
    assert observed == {
        "papers": 18,
        "teams": [1, 4, 7],
        "years": ["2018", "2026"],
        "authorships": 78,
    }
    print("Local calculation, no model", observed)


def test_spending_and_stop(monkeypatch, tmp_path):
    monkeypatch.setattr(harness, "LEDGER", tmp_path / "test.sqlite")
    monkeypatch.setattr(
        harness, "ask", lambda *a, **k: pytest.fail("Unexpected network request")
    )
    folder = tmp_path / "0123456789ab"
    run = CanvasRun(folder)
    harness.save(folder / "request.json", {"limit_usd": 0.000001})
    with pytest.raises(harness.ProviderError, match="spending"):
        run.call("test", "no request")
    (folder / "stop").touch()
    with pytest.raises(harness.ProviderError, match="Stopped"):
        run.call("test", "no request")
    assert harness.total() == 0


def test_reading_scope(monkeypatch, tmp_path):
    monkeypatch.setattr(app, "RUNS", tmp_path)

    def fixture(self, role, task, required, **kwargs):
        assert "Only this page" in task
        return {
            "answer": "test",
            "pages": [2, 2, 1, 999, "9", False],
            "next_question": "test",
        }

    monkeypatch.setattr(app.Run, "structured", fixture)
    with TestClient(app.app) as client:
        base = {
            "title": "paper",
            "question": "Explain",
            "passages": {"2": "Only this page"},
        }
        response = client.post("/api/read", json=base, headers=HEADERS)
        assert response.status_code == 200 and response.json()["pages"] == [2]
        for passages in [{}, {"0": "x"}, {"1": "x" * 18501}]:
            assert (
                client.post(
                    "/api/read", json={**base, "passages": passages}, headers=HEADERS
                ).status_code
                == 422
            )


def test_project_boundary_and_follow_up(monkeypatch, tmp_path):
    monkeypatch.setattr(workflow, "RUNS", tmp_path)
    monkeypatch.setattr(app, "RUNS", tmp_path)
    monkeypatch.setattr(app, "pending", set())
    monkeypatch.setattr(app.pool, "submit", lambda *args: None)
    monkeypatch.setattr(harness, "LEDGER", tmp_path / "budget.sqlite")
    selected = [rows(HCI / "works.csv")[0]["work_id"]]
    parent = workflow.new_run("test")
    result = {
        "id": parent,
        "project": "project-one",
        "collection": "hci",
        "work_ids": selected,
    }
    harness.save(tmp_path / parent / "result.json", result)
    with TestClient(app.app) as client:
        assert not client.get("/api/session?project=project-two").json()["history"]
        assert (
            client.get("/api/session?project=project-one").json()["history"][0]["id"]
            == parent
        )
        base = {"project": "project-two", "question": "follow up"}
        for overrides, code in [
            ({"parent": parent}, 403),
            ({"context": [parent]}, 403),
            ({"work_ids": selected}, 422),
            ({"limit_usd": 12}, 422),
        ]:
            assert (
                client.post(
                    "/api/runs", json={**base, **overrides}, headers=HEADERS
                ).status_code
                == code
            )
        req = client.post(
            "/api/runs",
            json={**base, "project": "project-one", "parent": parent},
            headers=HEADERS,
        ).json()
        assert req["collection"] == "hci" and req["work_ids"] == selected
        assert (
            client.post(
                "/api/runs/" + req["id"] + "/stop", json={}, headers=HEADERS
            ).status_code
            == 200
        )
        assert (tmp_path / req["id"] / "stop").exists()
