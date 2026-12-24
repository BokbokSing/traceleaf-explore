"""Repeat browser QA on a completed result. Only repair if a reproducible check fails."""

import argparse
import json
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory

from controls import CanvasRun as Run
from engine.harness import now, save
from workflow import inspect_visual, new_run, pack, read, resolve, sample, verify


def repair(uid):
    old = resolve(uid)
    original = read(old / "result.json")
    values = read(old / "values.json")
    code = (old / "view.js").read_text()
    with TemporaryDirectory() as tmp:
        try:
            verify(pack(code, values["data"]), Path(tmp))
            print("Current checks pass")
            return
        except ValueError as exc:
            reason = str(exc)[:900]
    result_id = new_run(original["question"], original.get("parent"))
    path = resolve(result_id)
    print(result_id, reason, flush=True)
    job = Run(path)
    req = read(path / "request.json")
    for key in ("collection", "work_ids", "project", "limit_usd"):
        if key in original:
            req[key] = original[key]
    req.setdefault("limit_usd", 0.5)
    req["repaired_from"] = uid
    save(path / "request.json", req)
    for name in [
        "analysis.py",
        "values.json",
        "catalog.json",
        "review.json",
        "plan.json",
    ]:
        copyfile(old / name, path / name)
    job.emit(
        "Browser", "Rechecking the original view failed", detail=reason, source=uid
    )
    description = json.dumps(
        {
            "summary": values["summary"],
            "checks": values.get("checks"),
            "preview": sample(values["data"]),
        }
    )[:6500]
    task = (
        """Make the smallest correction necessary to the existing, otherwise working interactive view.
Return the complete JavaScript function body only. Preserve algorithms, data keys, element structure, colors, labels and styling.
Available variables are root (HTML div), data, width=900, height=540, d3 v7 and Plot. Use only offline DOM operations.
Do not reanalyze the data, add new features, or write any explanatory prose. Preserve the user's intent.
Request: """
        + req["question"]
        + "\nBrowser failure: "
        + reason
        + "\nPrior code:\n"
        + code
    )

    def check(src):
        return inspect_visual(job, req, values, description, src)

    try:
        _, stats = job.build("Visualizer", task, "view.js", check, limit=7300, tries=3)
        job.emit("Browser", "Repaired view checked", visible=stats["visible"])
        save(
            path / "result.json",
            {
                **original,
                **req,
                "model": job.model,
                "estimated_usd": round(job.spent, 7),
                "finished": now(),
            },
        )
    except Exception as error:
        save(
            path / "failure.json",
            dict(
                message=str(error)[:650]
                if isinstance(error, (ValueError, RuntimeError))
                else type(error).__name__
            ),
        )
        raise


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("run_id")
    repair(p.parse_args().run_id)
