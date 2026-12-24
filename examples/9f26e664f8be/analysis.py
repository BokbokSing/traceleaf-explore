import json
import pandas as pd
import numpy as np

works = pd.read_csv("works.csv")

required_cols = {"work_id", "type", "year", "cited_by_count"}
missing = sorted(required_cols - set(works.columns))
if missing:
    raise ValueError(f"Missing required columns: {missing}")

# Parse year and citation count numerically
works = works.copy()
works["year_num"] = pd.to_numeric(works["year"], errors="coerce")
works["cited_by_count_num"] = pd.to_numeric(works["cited_by_count"], errors="coerce")

# Filter requested scope
subset = works[
    works["type"].isin(["review", "article"])
    & works["year_num"].between(2020, 2023, inclusive="both")
].copy()

excluded_non_numeric_cited = int(subset["cited_by_count_num"].isna().sum())
filtered = subset.dropna(subset=["cited_by_count_num"]).copy()

# Group statistics
order = ["review", "article"]
stats = []
for t in order:
    g = filtered[filtered["type"] == t]
    if len(g) > 0:
        stats.append(
            {
                "id": t,
                "type": t,
                "median_cited_by_count": float(g["cited_by_count_num"].median()),
                "n": int(len(g)),
            }
        )

group_map = {r["type"]: r for r in stats}
present_types = sorted(group_map.keys())

review_median = group_map["review"]["median_cited_by_count"] if "review" in group_map else None
article_median = group_map["article"]["median_cited_by_count"] if "article" in group_map else None

higher = None
delta = None
if review_median is not None and article_median is not None:
    delta = review_median - article_median
    if review_median > article_median:
        higher = "review"
    elif review_median < article_median:
        higher = "article"
    else:
        higher = "tie"

chart = {
    "title": "2020–2023 Review vs Article Medians",
    "mark": {"type": "bar", "orient": "horizontal"},
    "encoding": {
        "y": {
            "field": "type",
            "type": "nominal",
            "sort": order,
            "title": "Work type",
        },
        "x": {
            "field": "median_cited_by_count",
            "type": "quantitative",
            "title": "Median cited_by_count",
        },
        "tooltip": [
            {"field": "type", "type": "nominal", "title": "Type"},
            {"field": "median_cited_by_count", "type": "quantitative", "title": "Median cited_by_count"},
            {"field": "n", "type": "quantitative", "title": "Sample size n"},
            {"field": "year_min", "type": "quantitative", "title": "Min year"},
            {"field": "year_max", "type": "quantitative", "title": "Max year"},
        ],
        "text": {"field": "median_label", "type": "nominal"},
    },
    "data": stats,
}

# Add label fields
for row in stats:
    row["median_label"] = f'{row["median_cited_by_count"]:.0f}'
    row["year_min"] = 2020
    row["year_max"] = 2023

summary_parts = []
if review_median is not None and article_median is not None:
    summary_parts.append(
        f"From 2020–2023, review median cited_by_count is {review_median:.0f} (n={group_map['review']['n']}) versus article median {article_median:.0f} (n={group_map['article']['n']})."
    )
    summary_parts.append(
        f"Reviews have a {'higher' if higher == 'review' else 'lower' if higher == 'article' else 'equal'} median by {abs(delta):.0f}; this is limited to the filtered sample, and {excluded_non_numeric_cited} rows with non-numeric cited_by_count were excluded."
    )
else:
    summary_parts.append("After filtering to 2020–2023, one or both requested groups are missing.")
    summary_parts.append(f"{excluded_non_numeric_cited} rows with non-numeric cited_by_count were excluded.")

output = {
    "summary": " ".join(summary_parts[:2]),
    "data": {
        "chart": chart,
        "groups": stats,
    },
    "checks": {
        "rows_total": int(len(works)),
        "rows_filtered_scope": int(len(subset)),
        "rows_used": int(len(filtered)),
        "excluded_non_numeric_cited_by_count": excluded_non_numeric_cited,
        "group_counts": {k: int(v["n"]) for k, v in group_map.items()},
        "group_medians": {k: float(v["median_cited_by_count"]) for k, v in group_map.items()},
        "year_range": {"min": 2020, "max": 2023},
        "present_types": present_types,
        "comparison": {
            "higher_median_group": higher,
            "median_difference_review_minus_article": delta,
        },
    },
}

def to_builtin(obj):
    if isinstance(obj, dict):
        return {str(k): to_builtin(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [to_builtin(v) for v in obj]
    if isinstance(obj, tuple):
        return [to_builtin(v) for v in obj]
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, (np.floating,)):
        return float(obj)
    if isinstance(obj, (np.bool_,)):
        return bool(obj)
    if pd.isna(obj):
        return None
    return obj

print(json.dumps(to_builtin(output), ensure_ascii=False))
