"""Paid local pilot. Same pipeline and isolated renderer. No routing by fixture."""

from pathlib import Path
import csv, time, json, sys, os, sqlite3, argparse, math

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import workflow as wf
from controls import CanvasRun
from engine.harness import LEDGER, save, total

TASKS = {
    "count": "For 2010 through 2014 inclusive, how many papers were there per team size? Sum n by team size.",
    "weighted": "Across 1960 through 2009 inclusive, who gets more citations per paper by team size? Use pooled sum_c divided by pooled n within each size.",
}
END = " Give me an interactive comparison of all ten team sizes. Choose the representation and library. For external verification return a list at data.rows, with numeric team_size and value in each row at full precision. Show each value on hover."


def expected(name, table):
    years = (2010, 2014) if name == "count" else (1960, 2009)
    with table.open() as f:
        rows = list(csv.DictReader(f))
    out = {}
    for k in range(1, 11):
        kept = [
            r
            for r in rows
            if int(r["team_size"]) == k and years[0] <= int(r["pub_year"]) <= years[1]
        ]
        n = sum(int(r["n"]) for r in kept)
        out[k] = (
            n if name == "count" else math.fsum(float(r["sum_c"]) for r in kept) / n
        )
    return out


def trial(folder, name, profile, repeat):
    # Ablations use the same Mini model, deterministic validation and post-hoc oracle.
    os.environ["CANVAS_VISUAL_REVIEW"] = "0" if profile == "no_visual" else "1"
    uid = wf.new_run(TASKS[name] + END)
    root = wf.resolve(uid)
    req = wf.read(root / "request.json")
    req.update(
        mode=profile
        if profile in ["pro", "economy", "terra", "adaptive"]
        else "economy",
        limit_usd=2.0,
    )
    save(root / "request.json", req)
    start = time.monotonic()
    result = {
        "task": name,
        "profile": profile,
        "repeat": repeat,
        "id": uid,
        "pass": False,
        "finished": False,
    }
    original = CanvasRun.build

    def single(self, *a, **kw):
        return original(self, *a, **{**kw, "tries": 1})

    try:
        if profile == "single_attempt":
            CanvasRun.build = single
        r = wf.process(uid)
        result["finished"] = True
        answer = wf.read(root / "values.json")["data"]["rows"]
        truth = expected(name, wf.TABLES / "sensitivity.csv")
        result["pass"] = (
            len(answer) == 10
            and {int(a["team_size"]) for a in answer} == set(truth)
            and all(
                math.isclose(
                    float(a["value"]), truth[int(a["team_size"])], rel_tol=1e-9
                )
                for a in answer
            )
        )
        result["models"] = r["model"]
    except Exception as exc:
        result["error"] = str(exc)[:170]
    finally:
        CanvasRun.build = original
    log = [json.loads(l) for l in (root / "events.jsonl").read_text().splitlines()]
    repair = sum(
        e.get("attempt", 0) > 1 and e["message"] == "Executing in isolation"
        for e in log
    )
    result.update(
        seconds=round(time.monotonic() - start, 2),
        repairs=repair,
        checks_failed=sum(e["message"] == "Execution check failed" for e in log),
        calls=sum(e["message"] == "Model requested" for e in log),
        review_revisions=sum(
            e["stage"] == "Reviewer" and bool(e.get("action")) for e in log
        ),
        schema_retries=sum(e["message"].startswith("Object failed") for e in log),
    )
    with sqlite3.connect(LEDGER) as db:
        result["usd"], result["reserved"] = db.execute(
            "select coalesce(sum(usd),0),count(case when status='reserved' then 1 end) from calls where run=?",
            (uid,),
        ).fetchone()
    with (folder / "pilot.jsonl").open("a") as f:
        f.write(json.dumps(result) + "\n")
    print(json.dumps(result), flush=True)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--paid", action="store_true", required=True)
    parser.add_argument("--repeats", type=int, default=2)
    args = parser.parse_args()
    wf.RUNS = args.out.resolve()
    wf.TABLES = wf.RUNS / "inputs"
    wf.TABLES.mkdir(exist_ok=True, parents=True)
    (wf.TABLES / "sensitivity.csv").write_bytes(
        (wf.HERE / "evaluation" / "sensitivity.csv").read_bytes()
    )
    done = set()
    if (wf.RUNS / "pilot.jsonl").exists():
        for line in (wf.RUNS / "pilot.jsonl").read_text().splitlines():
            x = json.loads(line)
            done.add((x["task"], x["profile"], x["repeat"]))
    for k in range(args.repeats):
        profiles = [
            "pro",
            "terra",
            "economy",
            "adaptive",
            "no_visual",
            "single_attempt",
        ]
        for name in list(TASKS) if not k % 2 else list(TASKS)[::-1]:
            for mode in profiles if not k % 2 else profiles[::-1]:
                if (name, mode, k + 1) in done:
                    continue
                if total() > 10:
                    sys.exit("Stopping below the development ceiling")
                trial(wf.RUNS, name, mode, k + 1)
