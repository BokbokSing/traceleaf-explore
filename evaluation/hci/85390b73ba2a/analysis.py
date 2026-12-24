import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

def to_py(x):
    if isinstance(x, (np.integer, np.int64, np.int32, np.int16, np.int8)):
        return int(x)
    if isinstance(x, (np.floating, np.float64, np.float32, np.float16)):
        x = float(x)
        return None if math.isnan(x) else x
    if isinstance(x, (np.bool_,)):
        return bool(x)
    if pd.isna(x):
        return None
    return x

df = pd.read_csv("works.csv")

# Integrity checks
expected_cols = ["work_id", "title", "year", "team_size", "authors", "primary_category", "category_count", "url"]
col_check = list(df.columns) == expected_cols

for c in ["year", "team_size", "category_count"]:
    df[c] = pd.to_numeric(df[c], errors="coerce")

parse_missing = {
    "year": int(df["year"].isna().sum()),
    "team_size": int(df["team_size"].isna().sum()),
    "category_count": int(df["category_count"].isna().sum()),
}

n_rows = int(len(df))
dup_rows = int(df.duplicated().sum())
dup_work_ids = int(df["work_id"].duplicated().sum())
missing_any = int(df.isna().any(axis=1).sum())

# Summary stats
team = df["team_size"].astype(float)
cats = df["category_count"].astype(float)

pearson_r, pearson_p = stats.pearsonr(team, cats)
spearman_r, spearman_p = stats.spearmanr(team, cats)

# Ranking and tie info
df = df.copy()
df["tie_team_rank"] = df.groupby("team_size", sort=True).cumcount() + 1
df["tie_cat_rank"] = df.groupby("category_count", sort=True).cumcount() + 1
df["team_tie_size"] = df.groupby("team_size")["work_id"].transform("size")
df["cat_tie_size"] = df.groupby("category_count")["work_id"].transform("size")

# Deterministic micro-jitter based on tie rank
def jitter_for_rank(rank, size, step=0.06):
    if size <= 1:
        return 0.0
    center = (size - 1) / 2.0
    return (rank - 1 - center) * step

df["x_jitter"] = [jitter_for_rank(r, s) for r, s in zip(df["tie_team_rank"], df["team_tie_size"])]
df["y_jitter"] = [jitter_for_rank(r, s) for r, s in zip(df["tie_cat_rank"], df["cat_tie_size"])]
df["team_size_j"] = df["team_size"] + df["x_jitter"]
df["category_count_j"] = df["category_count"] + df["y_jitter"]

# Ordered table
ordered = df.sort_values(["team_size", "category_count", "year", "work_id"], ascending=[False, False, False, True])

max_team = df["team_size"].max()
max_cat = df["category_count"].max()
max_team_ids = set(df.loc[df["team_size"] == max_team, "work_id"])
max_cat_ids = set(df.loc[df["category_count"] == max_cat, "work_id"])

exceptions = {
    "max_team_size": to_py(max_team),
    "max_category_count": to_py(max_cat),
    "largest_team_not_largest_category": sorted(max_team_ids - max_cat_ids),
    "largest_category_not_largest_team": sorted(max_cat_ids - max_team_ids),
}

# Repeated values groups
tie_groups = {
    "team_size": [],
    "category_count": [],
}
for col in ["team_size", "category_count"]:
    for val, g in df.groupby(col, sort=True):
        if len(g) > 1:
            tie_groups[col].append({
                "value": to_py(val),
                "count": int(len(g)),
                "work_ids": g["work_id"].tolist()
            })

# Build compact records for plotting/inspection
records = []
for _, r in ordered.iterrows():
    records.append({
        "work_id": r["work_id"],
        "title": r["title"],
        "year": to_py(r["year"]),
        "team_size": to_py(r["team_size"]),
        "category_count": to_py(r["category_count"]),
        "team_size_j": round(to_py(r["team_size_j"]), 3),
        "category_count_j": round(to_py(r["category_count_j"]), 3),
        "primary_category": r["primary_category"],
        "tie_team_rank": int(r["tie_team_rank"]),
        "tie_cat_rank": int(r["tie_cat_rank"]),
        "team_tie_size": int(r["team_tie_size"]),
        "cat_tie_size": int(r["cat_tie_size"]),
        "authors": r["authors"],
        "url": r["url"],
        "exception": bool((r["work_id"] in max_team_ids and r["work_id"] not in max_cat_ids) or (r["work_id"] in max_cat_ids and r["work_id"] not in max_team_ids))
    })

summary = (
    f"n={n_rows}; team size and category count show a weak descriptive association "
    f"(Pearson r={pearson_r:.2f}, Spearman ρ={spearman_r:.2f}). "
    f"The sample is a relevance-ranked arXiv search set, so this is descriptive only, not population inference."
)

data = {
    "plot": {
        "type": "scatter",
        "x": "team_size",
        "y": "category_count",
        "jitter": {"x": "x_jitter", "y": "y_jitter"},
        "encoding": {
            "color": "category_count",
            "tooltip_fields": ["work_id", "title", "year", "authors", "team_size", "category_count", "url"]
        }
    },
    "records": records,
    "tie_groups": tie_groups,
    "ranked_by_team_size": [
        {
            "work_id": r["work_id"],
            "title": r["title"],
            "year": to_py(r["year"]),
            "team_size": to_py(r["team_size"]),
            "category_count": to_py(r["category_count"]),
            "primary_category": r["primary_category"]
        }
        for _, r in ordered.iterrows()
    ],
    "association": {
        "pearson_r": to_py(pearson_r),
        "pearson_p": to_py(pearson_p),
        "spearman_rho": to_py(spearman_r),
        "spearman_p": to_py(spearman_p)
    },
    "exceptions": exceptions
}

checks = {
    "sample_size": n_rows,
    "columns_expected": expected_cols,
    "columns_match_expected": bool(col_check),
    "duplicate_rows": dup_rows,
    "duplicate_work_ids": dup_work_ids,
    "rows_with_any_missing": missing_any,
    "parse_missing": parse_missing,
    "team_size_min": to_py(df["team_size"].min()),
    "team_size_max": to_py(df["team_size"].max()),
    "category_count_min": to_py(df["category_count"].min()),
    "category_count_max": to_py(df["category_count"].max()),
    "pearson_r": to_py(pearson_r),
    "spearman_rho": to_py(spearman_r),
    "max_team_size": to_py(max_team),
    "max_category_count": to_py(max_cat),
    "largest_team_only_count": len(max_team_ids - max_cat_ids),
    "largest_category_only_count": len(max_cat_ids - max_team_ids),
    "unique_team_size_values": int(df["team_size"].nunique()),
    "unique_category_count_values": int(df["category_count"].nunique())
}

out = {
    "summary": summary,
    "data": data,
    "checks": checks
}

print(json.dumps(out, ensure_ascii=False, default=to_py))
