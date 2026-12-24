"""Copy measured examples into an empty or existing workspace. Never answers a query."""

import json
import shutil

from library import HCI
from workflow import HERE, RUNS, TABLES, catalog


def replay():
    for src in sorted(
        (HERE / "examples").iterdir(),
        key=lambda f: json.loads((f / "request.json").read_text())["created"],
    ):
        dst = RUNS / src.name
        if dst.exists():
            continue
        req = json.loads((src / "request.json").read_text())
        current = catalog(HCI if req.get("collection") == "hci" else TABLES)["files"]
        metadata = json.loads((src / "catalog.json").read_text())["files"]
        if any(
            name not in current or current[name]["sha256"] != entry["sha256"]
            for name, entry in metadata.items()
        ):
            raise ValueError("Use the matching sample dataset to open archived results")
        shutil.copytree(src, dst)
        print("Loaded recorded run", src.name)


if __name__ == "__main__":
    replay()
