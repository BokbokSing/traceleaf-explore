"""Data-independent analysis and rendering. The examples live only in tests."""

import csv
import hashlib
import json
import os
import uuid
from importlib.metadata import version
from pathlib import Path

from controls import CanvasRun as Run
from engine.harness import now, save
from engine.isolation import execute
from library import prepare_tables
from datasets import dataset
from render import pack, verify

HERE = Path(__file__).resolve().parent
RUNS = Path(os.getenv("CANVAS_RUNS", HERE / "runs")).resolve()
TABLES = Path(os.getenv("CANVAS_DATA", HERE / "sample")).resolve()


def read(path):
    return json.loads(path.read_text())


def sample(value, depth=0):
    """Show the model schema and real values without moving the full dataset."""
    if depth > 10:
        return "..."
    if isinstance(value, list):
        # Preserve small category lists and never let preview truncation imply a missing category.
        if len(value) <= 50 and all(not isinstance(i, (dict, list)) for i in value):
            return [sample(i, depth + 1) for i in value]
        return [sample(i, depth + 1) for i in value[:3]]
    if isinstance(value, dict):
        return {k: sample(v, depth + 1) for k, v in list(value.items())[:25]}
    return value[:140] if isinstance(value, str) else value


def catalog(folder):
    info = {}
    for table in sorted(folder.glob("*.csv")):
        with table.open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            examples = []
            rows = 0
            for row in reader:
                rows += 1
                if rows < 3:
                    examples.append(row)
        info[table.name] = {
            "rows": rows,
            "columns": reader.fieldnames,
            "examples": examples,
            "sha256": hashlib.sha256(table.read_bytes()).hexdigest(),
        }
    if not info:
        raise ValueError("No CSV files in CANVAS_DATA")
    meta = folder / "source.json"
    return {
        "files": info,
        "source": read(meta) if meta.exists() else {"source": "Local CSV directory"},
    }


def nonfinite(s):
    raise ValueError("JSON contains non-finite numbers. Convert to null.")


def browser_exports(installed):
    """Read public symbols only when the local build matches installed versions."""
    index = HERE / "web/dist/library-index.json"
    if not index.is_file():
        return {}
    inventory = read(index)
    return {
        lib: entry["exports"]
        for lib, entry in inventory.items()
        if installed.get(lib, {}).get("version") == entry["version"]
    }


def lookup_exports(terms, inventory):
    """Bounded literal search. Model input is never a path, import or expression."""
    if not isinstance(terms, list):
        return {}
    found = {}
    names = [lib + "." + name for lib, exports in inventory.items() for name in exports]
    for query in terms[:8]:
        if not isinstance(query, str) or not 2 <= len(query.strip()) <= 64:
            continue
        key = query.strip().casefold()
        hits = [name for name in names if key in name.casefold()]
        hits.sort(key=lambda name: (len(name), name))
        found[query.strip()] = hits[:12]
    return found


def capabilities():
    """Advertise installed, permitted runtimes without binding questions to algorithms."""
    browser = {}
    for name, symbol in [("d3", "d3"), ("@observablehq/plot", "Plot")]:
        package = HERE / "web" / "node_modules" / name / "package.json"
        if package.is_file():
            browser[symbol] = {"package": name, "version": read(package)["version"]}
    return {
        "python": {p: version(p) for p in ("numpy", "pandas", "scipy")},
        "javascript": browser,
        "indexed_exports": {
            name: len(items) for name, items in browser_exports(browser).items()
        },
        "native": [
            "Python standard library",
            "DOM",
            "SVG",
            "Canvas",
            "custom local algorithms",
        ],
    }


def run_analysis(code, files):
    output = execute(code, files)
    try:
        data = json.loads(output, parse_constant=nonfinite)
        json.dumps(data, allow_nan=False)
    except (TypeError, ValueError) as err:
        raise ValueError("Print only a valid UTF-8 JSON object. " + str(err)) from None
    if (
        not isinstance(data, dict)
        or not isinstance(data.get("summary"), str)
        or not data.get("data")
    ):
        raise ValueError(
            "Output must be an object with summary (string) and nonempty data"
        )
    return data


def resolve(run_id):
    import re

    if not isinstance(run_id, str) or not re.fullmatch("[0-9a-f]{12}", run_id):
        raise ValueError("Bad run id")
    return RUNS / run_id


def new_run(question, parent=None):
    if not question.strip() or len(question) > 2400:
        raise ValueError("Provide a question of 1 to 2400 characters.")
    if parent is not None and not (resolve(parent) / "result.json").exists():
        raise ValueError("Parent must be a completed result")
    inherited = {}
    if parent:
        prior = read(resolve(parent) / "result.json")
        inherited = {
            k: prior[k] for k in ("project", "work_ids", "collection", "dataset_id","dataset_label","mode") if k in prior
        }
    run_id = uuid.uuid4().hex[:12]
    folder = resolve(run_id)
    folder.mkdir(parents=True)
    save(
        folder / "request.json",
        {
            "id": run_id,
            "question": question.strip(),
            "parent": parent,
            "created": now(),
            "limit_usd": 0.5,
            **inherited,
        },
    )
    return run_id


def history_for(parent):
    if not parent:
        return {}
    base = resolve(parent)
    result = read(base / "result.json")
    prev = {
        k: result[k]
        for k in ["question", "title", "summary", "method", "view", "data_id"]
    }
    prev["data_preview"] = sample(read(base / "values.json")["data"])
    return prev


def process(run_id):
    folder = resolve(run_id)
    work = Run(folder)
    req = read(folder / "request.json")
    try:
        result = run_agents(work, req)
        save(folder / "result.json", result)
        return result
    except Exception as exc:
        msg = (
            str(exc)[:900]
            if isinstance(exc, (ValueError, RuntimeError, TimeoutError))
            else type(exc).__name__
        )
        work.emit("System", "Stopped", detail=msg)
        save(folder / "failure.json", {"message": msg})
        raise


def run_agents(work, req):
    folder = work.folder
    parent = req["parent"]
    previous = history_for(parent)
    work.emit("Data", "Inspecting local CSV tables")
    tables = dataset(RUNS,req["dataset_id"],req["project"])[0] if req.get("dataset_id") else prepare_tables(folder, req, TABLES)
    info = catalog(tables)
    files = {name: tables / name for name in info["files"]}
    save(folder / "catalog.json", info)
    work.emit(
        "Data",
        "Source inventory ready",
        tool="catalog",
        artifact="catalog.json",
        rows={k: v["rows"] for k, v in info["files"].items()},
    )
    tools = capabilities()
    save(folder / "capabilities.json", tools)
    work.emit(
        "Data",
        "Inspected available local libraries",
        tool="capabilities",
        artifact="capabilities.json",
    )
    context = (
        "Current analytical request: "
        + req["question"]
        + "\nSelected earlier result: "
        + json.dumps(previous, ensure_ascii=False)
        + "\nPermitted local capabilities: "
        + json.dumps(tools)
        + "\nAvailable evidence (only these files): "
        + json.dumps(info, ensure_ascii=False)[:9000]
    )
    if req.get("scope"):
        context += (
            "\nExplicitly shared research area. Use these notes as context, verify claims against data: "
            + req["scope"][:8000]
        )
    if parent:
        base = resolve(parent)
        context += "\nPrior analyst code:\n" + (base / "analysis.py").read_text()[:5500]
    plan = work.structured(
        "Planner",
        context
        + """
Decide what computation and interactive representation would answer this request.
Return keys title (specific short label under 54 characters), reuse (boolean, true only if a selected earlier result already has all the right data),
method (concrete analytical instructions, fields, scope, units and integrity checks), view (which visual encoding, algorithm and interactions suit the intent and why).
Include a strategy string explaining the choice of algorithm and library over an alternative, based on the actual fields, scale, and intended interaction. You can design a custom algorithm with local primitives. No external imports or downloads. When no method is specified, choose one independently.
Always return a top-level JSON key "lookup" with an array of zero to eight short JavaScript API names or fragments. If indexed_exports are available, use the array to check the library functions you plan to rely on. The host searches the local JavaScript index and sends matches to the visualizer. Exclude Python symbols. Names mentioned only inside strategy or view do not trigger a tool call. Use [] when no check is needed or there is no index.
Plan for one 900 by 540 view. Prioritize the user's task and make secondary detail available on demand. The host already shows the summary, limitations and method alongside the result.
Consider reuse first. For pure presentation/interaction/ordering changes, set reuse=true when the needed raw attributes exist in data_preview. The renderer can transform, group and order data for layout. Recompute when the question asks for different records or new estimates.
Keep legibility in mind. Prefer a concise design. Carry forward the intent of the selected result.
Never infer facts outside these tables. If impossible, return key unavailable with a short explanation plus the other keys.""",
        {"title": str, "reuse": bool, "method": str, "view": str, "strategy": str, "lookup": list},
        limit=1500,
    )
    save(folder / "plan.json", plan)
    if plan.get("unavailable"):
        raise ValueError(str(plan["unavailable"]))
    work.emit("Planner", plan["method"], view=plan["view"])
    matches = lookup_exports(plan["lookup"], browser_exports(tools["javascript"]))
    if matches:
        save(folder / "lookup.json", matches)
        work.emit(
            "Planner",
            "Looked up browser library exports for " + ", ".join(matches),
            tool="lookup_exports",
            artifact="lookup.json",
        )
    analysis_task = (
        context
        + "\nDesign: "
        + json.dumps(plan)
        + """
Write only executable Python 3 source, no commentary. You have pandas, numpy, scipy, stdlib. Files are in current dir.
No network or writing. Use the data, check join integrity, uniqueness and denominators as appropriate. Never synthesize missing observations.
Print exactly one JSON object with fields "summary" (one JSON string with two short factual sentences with key measured counts or effects, scope and caveat),
"data" (a JSON object or array structured to suit the design with clear field names, compact, include all labels and group attributes needed),
"checks" (object containing counts and other numerical checks). Avoid huge embedded strings. All data must fit 1.8 MB.
Convert numpy types to Python types and eliminate NaN values. Use stable string IDs across related collections. When work_id is available, preserve it or a compact work_ids array for each data mark so users can trace the source rows."""
    )

    def execute_analysis(src):
        attempt = f"{work.index:02d}"
        work.emit(
            "Analyst",
            "Running generated Python",
            tool="isolated_python",
            artifact=attempt + "-analysis.py",
            inputs=list(files),
        )
        result = run_analysis(src, files)
        save(folder / (attempt + "-values.json"), result)
        work.emit(
            "Analyst",
            "Stored computed output for review",
            artifact=attempt + "-values.json",
        )
        return result

    def compute(extra=""):
        return work.build(
            "Analyst",
            analysis_task + extra,
            "analysis.py",
            execute_analysis,
            limit=4200,
        )

    reused = bool(
        parent
        and plan["reuse"]
        and read(base / "catalog.json")["files"] == info["files"]
    )
    work.emit(
        "Planner",
        "Reuse verified parent values" if reused else "Compute from source tables",
        parent=parent,
        reuse=reused,
        strategy=plan["strategy"],
        artifact="plan.json",
    )
    if reused:
        code = (base / "analysis.py").read_text()
        save(folder / "analysis.py", code)
        payload = read(base / "values.json")
        work.emit(
            "Analyst",
            "Reusing the selected result without recomputation",
            source=parent,
            artifact="values.json",
        )
    else:
        code, payload = compute()

    def describe(payload):
        full = json.dumps(payload, ensure_ascii=False)
        if len(full) < 7000:
            return full
        return (
            "Preview only. Arrays of records show at most 3 examples. Category lists may also be shortened. Counts in checks apply to the full result. Do not infer missing categories from a preview. "
            + json.dumps(
                {
                    "summary": payload["summary"],
                    "checks": payload.get("checks"),
                    "data": sample(payload["data"]),
                },
                ensure_ascii=False,
            )[:7000]
        )

    def audit():
        return work.structured(
            "Reviewer",
            context
            + "\nPlan:"
            + json.dumps(plan)
            + "\nExecuted Python:\n"
            + code
            + "\nOutput profile:\n"
            + describe(payload)
            + """
Inspect numerical integrity and whether these computed values support the current question. Review the data, not the future graphic.
Return keys valid (boolean), finding (one brief grounded audit observation), repair (specific correction, empty for pass).
Only fail for a substantive error demonstrated by the executed code or an unanswerable request. Never infer omissions in the full data from arrays shortened in a preview.""",
            {"valid": bool, "finding": str, "repair": str},
        )

    review = audit()
    if not review["valid"]:
        work.emit("Reviewer", review["finding"], action=review["repair"])
        code, payload = compute(
            "\nCorrect this substantive problem: "
            + review["repair"]
            + "\nPrevious code:\n"
            + code
        )
        reused = False
        review = audit()
    save(folder / "review.json", review)
    if not review["valid"]:
        raise ValueError("Analysis review failed. " + review["finding"])
    work.emit("Reviewer", review["finding"], artifact="review.json")
    save(folder / "values.json", payload)
    key = hashlib.sha256((folder / "values.json").read_bytes()).hexdigest()[:12]
    raw_data = json.dumps(payload["data"], ensure_ascii=False)
    guide = (
        raw_data
        if len(raw_data) < 9500
        else json.dumps(sample(payload["data"]), ensure_ascii=False)[:10000]
    )
    visual_task = (
        """Create an interactive, legible scientific visualization in JavaScript. Return ONLY JavaScript source for a function body.
The runtime provides root (a blank HTML div), data (the actual value of the data field), width=900, height=540, d3 v7, and Plot (Observable Plot 0.6).
Select suitable algorithms and libraries from these capabilities or implement a custom one. All computation must be local and bounded.
Use SVG with a responsive viewBox or Canvas. Make a polished figure on white with clear units, a small consistent legend if needed,
dark ink, restrained strong colors, large enough type (13-16px at native resolution), and careful margins. The outer app shows the title and summary.
Include meaningful pointer or input interactions. Keep interactive marks on top of background shapes. Avoid invisible layers that block pointer events. Keep content inside width and height. Use compact labels and textContent for arbitrary text.
No external resources, navigation, imports, storage, network, code evaluation or communication. No layout assumptions about any other chart. For marks representing records, keep their original work_id or comma-separated work_ids in data-work-id attributes when available.
The data variable ALREADY contains the computation result shown below, not raw data. Use exactly its keys. Do not recompute statistics.
Do not assume data is wrapped in any additional property. Do not embed literal datasets or hardcode categories. Check that marks exist.
Prioritize legibility: do not label every element in a dense view. Use hover details, no overlapping labels, no large legends overflowing the canvas.
Reserve separate space for controls, axes, ticks, labels and details before sizing the drawing area. Never cover marks with panels. Keep secondary details on demand if space is tight. Ensure all SVG text fits inside the 900 by 540 viewport. Measure text width for truncation. When multiple records would coincide, make each inspectable without obscuring the others.
The plan is advisory. Keep the user's requested comparisons and interactions, but omit redundant panels, repeated summaries and prose. Put long values in wrapping HTML on demand. If a previous layout failed, simplify it instead of squeezing in more text.
Do not add a redundant title or subtitle. No legend when one series is self-explanatory.
Use the available area, with enough spacing. Use full text on demand rather than writing long labels over the plot. Avoid placing the legend over the marks. Choose the implementation that fits the task. Only one succinct render, no animation necessary.
"""
        + context.split("\nAvailable evidence")[0]
        + "\nPlan: "
        + json.dumps(plan)
        + "\nActual data variable (arrays truncated after first few items):\n"
        + guide
        + "\nAlready computed: "
        + payload["summary"]
    )
    if matches:
        visual_task += (
            "\nLocal API search results (bounded name matches only, not signatures). "
            "Choose the appropriate exports or implement your own logic:\n"
            + json.dumps(matches)
        )
    if parent:
        visual_task += (
            "\nPrior visualization source for context:\n"
            + (base / "view.js").read_text()[:10500]
        )

    def check(src):
        return inspect_visual(work, req, payload, describe(payload), src)

    _, checks = work.build(
        "Visualizer", visual_task, "view.js", check, limit=7300, tries=4
    )
    work.emit("Browser", "Rendered in a sandboxed frame", visible=checks["visible"])
    return {
        **req,
        "dataset_label": req.get("dataset_label") or (
            "Design fixation"
            if req.get("collection") == "hci"
            else "Research teams"
            if TABLES == HERE / "sample"
            else "Local CSV"
        ),
        "title": plan["title"],
        "method": plan["method"],
        "view": plan["view"],
        "reused": reused,
        "data_id": key,
        "summary": payload["summary"],
        "checks": payload.get("checks", {}),
        "review": review["finding"],
        "estimated_usd": round(work.spent + req.get("curation_usd", 0), 7),
        "model": " / ".join(dict.fromkeys(getattr(work, "used_models", []))) or work.model,
        "finished": now(),
    }


def inspect_visual(work, req, payload, description, src):
    folder = work.folder
    attempt = f"{work.index:02d}"
    work.emit(
        "Browser",
        "Checking generated JavaScript in offline Chromium",
        tool="playwright",
        artifact=attempt + "-view.js",
        data="values.json",
    )
    doc = pack(src, payload["data"])
    stats = verify(doc, folder)
    save(folder / "browser.json", stats)
    save(folder / (attempt + "-browser.json"), stats)
    work.emit(
        "Browser",
        "Inspected rendered elements and pointer targets",
        artifact=attempt + "-browser.json",
        **stats,
    )
    if os.getenv("CANVAS_VISUAL_REVIEW", "1") != "0":
        audit = work.structured(
            "Visual reviewer",
            "Audit this rendered view of the following data. "
            + req["question"]
            + "\nProfile: "
            + description
            + "\nDOM sample: "
            + str(stats)[:750]
            + "\nReturn {valid:boolean, finding:string}. Fail any empty plot, missing data marks, inaccurate encoding, severe overlap or major clipping. Do not reject for subjective polish, missing labels on small marks, abbreviated or elided labels, things that can be seen on hover, or interactive features that cannot be assessed from a still. Judge only blocking defects. In finding give specific visible evidence and an actionable fix in under 65 words.",
            {"valid": bool, "finding": str},
            limit=1000,
            image=folder / "preview.png",
        )
        work.emit("Visual reviewer", audit["finding"], valid=audit["valid"])
        if not audit["valid"]:
            (folder / "preview.png").rename(folder / f"{work.index:02d}-rejected.png")
            raise ValueError("The screenshot failed review: " + audit["finding"])
    return stats


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("question")
    parser.add_argument("--parent")
    args = parser.parse_args()
    uid = new_run(args.question, args.parent)
    print(uid, flush=True)
    print(json.dumps(process(uid), indent=2))
