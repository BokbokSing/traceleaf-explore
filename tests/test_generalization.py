"""Offline audits. No production imports from examples or test prompting."""

import csv
import json
import math
import statistics
import sys
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app
import workflow as wf
from engine import harness
from library import HCI, rows
from render import chromium_path, mount_offline_frame, pack, verify


@pytest.mark.parametrize(
    "path",
    [
        "examples/399fe2537f51",
        "examples/42f5db75cfcc",
        "examples/74da761a4571",
        "examples/e47280579300",
        "evaluation/bb5db7e29d17",
        "examples/f262416f6712",
        "evaluation/hci/6bb9849c78f9",
        "evaluation/a4692ae9dfbf",
    ],
)
def test_execute_archived_programs(path, tmp_path):
    directory = wf.HERE / path
    inputs = wf.HERE / ("sample" if path.startswith("examples") else "evaluation")
    if wf.read(directory / "request.json").get("collection") == "hci":
        inputs = HCI
    names = wf.read(directory / "catalog.json")["files"]
    payload = wf.run_analysis(
        (directory / "analysis.py").read_text(), {k: inputs / k for k in names}
    )
    assert payload == wf.read(directory / "values.json")
    checked = verify(
        pack((directory / "view.js").read_text(), payload["data"]), tmp_path
    )
    print(
        path,
        "data matched, visible elements",
        checked["visible"],
        "sampled targets hit",
        checked["hit"],
    )
    assert checked["visible"] and not checked["outside"] and not checked["invalid"]


def test_profile_means_neighbors_and_repair(tmp_path):
    directory = wf.HERE / "evaluation"
    old = directory / "3c50a843543d"
    fixed = directory / "a4692ae9dfbf"
    assert wf.read(fixed / "request.json")["repaired_from"] == old.name
    for name in ("values.json", "analysis.py"):
        assert (old / name).read_bytes() == (fixed / name).read_bytes()
    data = wf.read(fixed / "values.json")["data"]
    with pytest.raises(ValueError, match="crosses several interactive"):
        verify(pack((old / "view.js").read_text(), data), tmp_path)
    with (directory / "sensitivity.csv").open() as stream:
        source = list(csv.DictReader(stream))
    profiles = {}
    for row in data["rows"]:
        size = row["team_size"]
        expected = []
        for i, year in enumerate(range(1960, 2010, 10)):
            selected = [
                r
                for r in source
                if int(r["team_size"]) == size
                and year <= int(r["pub_year"]) < year + 10
            ]
            n = sum(int(r["n"]) for r in selected)
            mean = math.fsum(float(r["sum_d"]) for r in selected) / n
            cell = row["profile"][i]
            assert len(selected) == 10 and cell["decade"] == f"{year}s"
            assert n == cell["n"] == row["paper_count_profile"][i]
            assert cell["mean"] == pytest.approx(mean, abs=1e-12)
            expected.append(mean)
        assert row["mean_profile"] == pytest.approx(expected, abs=1e-12)
        profiles[size] = expected
    assert set(profiles) == set(range(1, 11))
    assert sorted(t for g in data["groups"] for t in g["team_sizes"]) == sorted(
        profiles
    )
    assert sorted(p["team_size"] for p in data["nearest_pairs"]) == sorted(profiles)
    for pair in data["nearest_pairs"]:
        t = pair["team_size"]
        distance, other = min(
            (math.dist(profiles[t], x), j) for j, x in profiles.items() if j != t
        )
        assert other == pair["nearest_team_size"]
        assert distance == pytest.approx(pair["euclidean_distance"], abs=1e-12)
    print(
        "Checked all 50 weighted means and counts, 10 nearest neighbors and caption repair"
    )


def test_profile_interactions():
    fixed = wf.HERE / "evaluation/a4692ae9dfbf"
    data = wf.read(fixed / "values.json")["data"]
    html = pack((fixed / "view.js").read_text(), data)
    expected = {
        (r["team_size"], p["decade"]): p for r in data["rows"] for p in r["profile"]
    }
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=chromium_path(), chromium_sandbox=True
        )
        try:
            page = browser.new_page(
                offline=True, viewport={"width": 900, "height": 540}
            )
            page.set_default_timeout(2500)
            mount_offline_frame(page, html)
            frame = page.frames[-1]
            assert frame.evaluate("self.origin") == "null"
            assert page.locator("iframe").get_attribute("sandbox") == "allow-scripts"
            cells = frame.locator("rect.cell")
            cells.first.wait_for()
            assert cells.count() == len(expected) == 50
            for cell in cells.all():
                size, decade = cell.evaluate(
                    "e=>[e.__data__.row.team_size,e.__data__.decade]"
                )
                p = expected.pop((size, decade))
                cell.hover()
                tip = frame.locator("#viz > div").inner_text().replace("−", "-")
                assert f"Size {size} · {decade}" in tip
                assert f"mean: {p['mean']:.6f}" in tip and f"n: {int(p['n']):,}" in tip
                cell.click()
                assert cell.get_attribute("stroke-width") == "1.4"
                assert f"Team size {size}" in frame.locator("svg").text_content()
            assert not expected
            print("Checked 50 hover labels, displayed values, counts and clicks")
        finally:
            browser.close()


def test_open_question_and_lineage():
    original = wf.HERE / "evaluation/hci/85390b73ba2a"
    follow = wf.HERE / "evaluation/hci/6bb9849c78f9"
    fixed = wf.HERE / "examples/f262416f6712"
    source = rows(HCI / "works.csv")
    payload = wf.read(original / "values.json")
    observed = payload["data"]["records"]
    assert len(source) == len(observed) == 18
    assert {
        (r["work_id"], int(r["team_size"]), int(r["category_count"])) for r in source
    } == {(r["work_id"], r["team_size"], r["category_count"]) for r in observed}
    x, y = ([int(r[k]) for r in source] for k in ("team_size", "category_count"))

    def ranks(seq):
        return [sum(v < a for v in seq) + (seq.count(a) + 1) / 2 for a in seq]

    assert payload["checks"]["spearman_rho"] == pytest.approx(
        statistics.correlation(ranks(x), ranks(y))
    )
    assert payload["checks"]["pearson_r"] == pytest.approx(statistics.correlation(x, y))
    assert any(wf.read(original / "lookup.json").values())
    parent = wf.read(original / "result.json")
    child = wf.read(follow / "result.json")
    assert child["parent"] == parent["id"] and child["reused"]
    assert wf.read(fixed / "request.json")["repaired_from"] == parent["id"]
    for path in [follow, fixed]:
        assert (path / "values.json").read_bytes() == (
            original / "values.json"
        ).read_bytes()
    events = [
        json.loads(line) for line in (follow / "events.jsonl").read_text().splitlines()
    ]
    roles = {e["stage"] for e in events if e["message"] == "Model requested"}
    assert "Reviewer" in roles and "Visualizer" in roles and "Analyst" not in roles


def test_different_schema_with_controlled_responses(tmp_path, monkeypatch):
    # Deliberately scripted responses verify the harness contract, not model reasoning.
    data = tmp_path / "source"
    data.mkdir()
    (data / "parts.csv").write_text("batch,minutes\nB,8\nC,17\n")
    monkeypatch.setattr(wf, "TABLES", data)
    monkeypatch.setattr(wf, "RUNS", tmp_path / "tasks")
    prompts = []

    def reply(self, role, prompt, **kwargs):
        prompts.append((role, prompt))
        self.index += 1
        if role == "Planner":
            assert (
                "parts.csv" in prompt
                and "minutes" in prompt
                and "custom local algorithms" in prompt
            )
            return json.dumps(
                {
                    "title": "Test",
                    "reuse": True,
                    "method": "Read durations",
                    "view": "Show durations",
                    "strategy": "Use local DOM",
                    "lookup": ["quantile", "NoMatchingExport"],
                }
            )
        if role == "Analyst":
            return """import csv,json
with open('parts.csv') as f:
 print(json.dumps({'summary':'Test data','data':list(csv.DictReader(f)),'checks':{}}))"""
        if role == "Reviewer":
            return '{"valid":true,"finding":"fixture","repair":""}'
        if role == "Visualizer":
            assert "d3.quantile" in prompt
            if sum(r == role for r, _ in prompts) == 1:
                return "throw new Error('fixture failed')"
            if "Prior visualization source" not in prompt:
                assert "fixture failed" in prompt
            return """const c=root.appendChild(document.createElement('canvas'))
const g=c.getContext('2d')
for (const [i,row] of data.entries()) g.fillText(row.batch+' '+row.minutes,10,20+i*20)
c.onclick=()=>c.style.opacity='0.8'"""
        assert role == "Visual reviewer"
        return '{"valid":true,"finding":"fixture"}'

    monkeypatch.setattr(harness.Run, "call", reply)
    monkeypatch.setenv("CANVAS_VISUAL_REVIEW", "1")
    uid = wf.new_run("Which batches took longer?")
    result = wf.process(uid)
    assert not result["reused"]
    path = wf.resolve(uid)
    assert (path / "04-view.js").exists() and (path / "05-view.js").exists()
    assert (path / "02-values.json").is_file()
    assert wf.read(path / "lookup.json")["NoMatchingExport"] == []
    assert result["dataset_label"] == "Local CSV"
    assert "fixture failed" in (path / "events.jsonl").read_text()
    assert all(app.artifact_name(p.name) for p in path.iterdir())
    follow = wf.process(wf.new_run("Make the same result more compact", uid))
    assert follow["reused"] and follow["data_id"] == result["data_id"]
    (data / "parts.csv").write_text("batch,minutes\nB,11\nC,17\n")
    changed = wf.process(wf.new_run("Show the updated durations", uid))
    assert not changed["reused"] and changed["data_id"] != result["data_id"]


def test_file_boundary():
    for filename in (
        "../../view.js",
        "session_key.py",
        "99-secret.json",
        "stop",
        "anything.png",
    ):
        assert not app.artifact_name(filename)


def test_stopped_run_log_survives_removing_card(tmp_path, monkeypatch):
    monkeypatch.setattr(wf, "RUNS", tmp_path)
    monkeypatch.setattr(app, "RUNS", tmp_path)
    monkeypatch.setattr(harness, "LEDGER", tmp_path / "budget.sqlite")
    uid = wf.new_run("An unsupported request")
    folder = wf.resolve(uid)
    req = wf.read(folder / "request.json")
    harness.save(folder / "request.json", {**req, "project": "lab", "scope": "private"})
    harness.save(folder / "failure.json", {"message": "stopped"})
    assert not app.session(project="other")["stopped"]
    session = app.session(project="lab")
    assert not session["history"]
    assert session["stopped"][0]["id"] == uid
    assert "scope" not in session["stopped"][0]
    logged = app.details(uid)
    assert logged["error"] == "stopped"
    assert "failure.json" in logged["artifacts"]


def test_repair_scope_and_lineage(tmp_path, monkeypatch, capsys):
    import repair

    monkeypatch.setattr(wf, "RUNS", tmp_path)
    uid = wf.new_run("An interactive view")
    folder = wf.resolve(uid)
    req = wf.read(folder / "request.json")
    scope = {
        "collection": "hci",
        "project": "lab",
        "limit_usd": 0.23,
        "work_ids": ["row1"],
    }
    harness.save(folder / "result.json", {**req, **scope})
    harness.save(folder / "values.json", {"data": [2], "summary": "test"})
    for name in ("plan.json", "catalog.json", "review.json"):
        harness.save(folder / name, {})
    for name in ("view.js", "analysis.py"):
        harness.save(folder / name, "invalid")

    def reject(*args):
        raise ValueError("test diagnostic")

    def offline(self, role, prompt, **kwargs):
        assert role == "Visualizer" and "test diagnostic" in prompt
        self.index += 1
        return "root.appendChild(document.createElement('canvas'))"

    monkeypatch.setattr(repair, "verify", reject)
    monkeypatch.setattr(harness.Run, "call", offline)
    monkeypatch.setattr(repair, "inspect_visual", lambda *args: {"visible": 1})
    repair.repair(uid)
    assert "test diagnostic" in capsys.readouterr().out
    (child,) = [p for p in tmp_path.iterdir() if p != folder]
    request = wf.read(child / "request.json")
    assert request["repaired_from"] == uid
    assert all(request[k] == v for k, v in scope.items())
    assert (folder / "view.js").read_text().strip() == "invalid"
    assert (child / "01-view.js").is_file()


def test_lookup_is_literal_and_bounded():
    api = wf.capabilities()["javascript"]
    inventory = wf.browser_exports(api)
    assert "quantile" in inventory["d3"] and "plot" in inventory["Plot"]
    assert not wf.browser_exports({"d3": {"version": "wrong"}})
    hits = wf.lookup_exports(
        ["QuantiLe", ".*", "plot.", 0, None, "", "x" * 100], inventory
    )
    assert hits[".*"] == [] and "d3.quantile" in hits["QuantiLe"]
    assert len(hits) == 3 and len(hits["plot."]) <= 12
    assert len(wf.lookup_exports([str(i) for i in range(10, 40)], inventory)) == 8


@pytest.mark.parametrize(
    "overlay, reason",
    [
        ('<text x="21" y="41">Second</text>', "Overlapping SVG text"),
        ('<rect width="160" height="70" fill="white"/>', "Opaque panels"),
        ('<text x="895" y="100">Beyond</text>', "bounds"),
    ],
)
def test_render_rejects_hidden_or_clipped_text(tmp_path, overlay, reason):
    source = (
        'root.innerHTML=\'<svg width="900" height="540">'
        '<text x="20" y="40">First</text>' + overlay + "</svg>'"
    )
    with pytest.raises(ValueError, match=reason):
        verify(pack(source, {}), tmp_path)


def test_lookup_must_be_an_array(tmp_path, monkeypatch):
    monkeypatch.setattr(wf, "RUNS", tmp_path)
    answers = iter(["Missing lookup", "Typed lookup"])

    def controlled(self, role, prompt, **kwargs):
        assert role == "Planner"
        self.index += 1
        plan = {
            "title": next(answers),
            "method": "",
            "strategy": "look up a symbol",
            "reuse": False,
            "view": "",
            "unavailable": "No further calls",
        }
        if self.index == 2:
            plan["lookup"] = []
        return json.dumps(plan)

    monkeypatch.setattr(harness.Run, "call", controlled)
    uid = wf.new_run("Inspect the data")
    with pytest.raises(ValueError, match="No further calls"):
        wf.process(uid)
    assert wf.read(wf.resolve(uid) / "plan.json")["title"] == "Typed lookup"
