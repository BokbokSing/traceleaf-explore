"""Opt-in billed end-to-end evaluation. These are user questions, never app logic."""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from workflow import new_run, process, read, resolve, save

TASKS = {
    "fixation": "How does the number of authors vary across these papers on design fixation? Place each paper at its submission year and team size. Separate coincident points and show the title, year and team size on hover. Keep the source work IDs for inspection. No trend line.",
    "trend": "For each publication year with at least five works with known author counts, show median team size. Exclude missing teams. Include annual sample size and missing count on hover.",
    "network": "Among the 60 works with the highest total degree in the internal citation network, show the directed citations between them. Use a force layout. Color by field, let me drag nodes, and reveal a paper's title and neighbors on hover. Keep the field and subfield for later comparisons.",
    "bundle": "Keep exactly the same works, links and data. Replace the layout with hierarchical edge bundling, grouping papers by field and subfield. Highlight incoming and outgoing links on hover so I can read cross-field connections. Avoid labeling every paper at once.",
    "other": "Build an interactive space-filling treemap of works by field and subfield. Area should encode counts of works, with distinct field colors. Hover to see field, subfield and count. Make small regions readable without overlapping text.",
}
if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("task", choices=TASKS)
    parser.add_argument("--parent")
    parser.add_argument("--include-followup", action="store_true")
    args = parser.parse_args()

    def trial(key, parent):
        uid = new_run(TASKS[key], parent)
        if key == "fixation":
            path = resolve(uid) / "request.json"
            save(path, {**read(path), "collection": "hci"})
        print(key, uid, flush=True)
        item = process(uid)
        print(item["summary"], item["estimated_usd"], flush=True)
        if key == "bundle":
            assert item["data_id"] == read(resolve(parent) / "result.json")["data_id"]
        return uid

    uid = trial(args.task, args.parent)
    if args.include_followup:
        trial("bundle", uid)
