import json
import pandas as pd
import numpy as np

works = pd.read_csv("works.csv")

# Basic integrity checks
required_cols = {"work_id", "type", "cited_by_count"}
missing_required = sorted(required_cols - set(works.columns))
if missing_required:
    raise ValueError(f"Missing required columns: {missing_required}")

# Filter to requested sample only
subset = works[works["type"].isin(["review", "article"])].copy()

# Numeric conversion and missing handling
subset["cited_by_count_num"] = pd.to_numeric(subset["cited_by_count"], errors="coerce")
excluded_non_numeric = int(subset["cited_by_count_num"].isna().sum())
filtered = subset.dropna(subset=["cited_by_count_num"]).copy()
filtered["cited_by_count_num"] = filtered["cited_by_count_num"].astype(float)

# Group stats
grp = (
    filtered.groupby("type", as_index=False)
    .agg(
        median_cited_by_count=("cited_by_count_num", "median"),
        n=("work_id", "size"),
        min_cited_by_count=("cited_by_count_num", "min"),
        max_cited_by_count=("cited_by_count_num", "max"),
    )
)

# Ensure both groups exist
expected_order = ["review", "article"]
present_types = set(grp["type"].tolist())

stats = {row["type"]: row for _, row in grp.iterrows()}
review_median = float(stats["review"]["median_cited_by_count"]) if "review" in stats else None
article_median = float(stats["article"]["median_cited_by_count"]) if "article" in stats else None

higher = None
if review_median is not None and article_median is not None:
    if review_median > article_median:
        higher = "review"
    elif review_median < article_median:
        higher = "article"
    else:
        higher = "tie"

delta = None
ratio = None
if review_median is not None and article_median is not None:
    delta = review_median - article_median
    ratio = (review_median / article_median) if article_median != 0 else None

# Build chart data/spec
chart_rows = []
for t in expected_order:
    if t in stats:
        chart_rows.append(
            {
                "type": t,
                "median_cited_by_count": float(stats[t]["median_cited_by_count"]),
                "n": int(stats[t]["n"]),
            }
        )

chart_spec = {
    "title": "Review vs Article Citations",
    "mark": "bar",
    "encoding": {
        "x": {"field": "type", "type": "nominal", "sort": expected_order, "title": "Work type"},
        "y": {"field": "median_cited_by_count", "type": "quantitative", "title": "Median cited_by_count"},
        "tooltip": [
            {"field": "type", "type": "nominal", "title": "Type"},
            {"field": "median_cited_by_count", "type": "quantitative", "title": "Median cited_by_count"},
            {"field": "n", "type": "quantitative", "title": "Group size n"},
        ],
    },
    "data": chart_rows,
}

summary_sentences = []
if review_median is not None and article_median is not None:
    summary_sentences.append(
        f"Within this sample, review median cited_by_count is {review_median:.3g} (n={int(stats['review']['n'])}) versus article median {article_median:.3g} (n={int(stats['article']['n'])})."
    )
    summary_sentences.append(
        f"Reviews have a {'higher' if higher == 'review' else 'lower' if higher == 'article' else 'equal'} median citation count than articles by {abs(delta):.3g}; this is sample-only, and {excluded_non_numeric} rows with non-numeric cited_by_count were excluded."
    )
else:
    summary_sentences.append("One or both requested types are missing after filtering this sample.")
    summary_sentences.append(f"{excluded_non_numeric} rows with non-numeric cited_by_count were excluded.")

output = {
    "summary": " ".join(summary_sentences[:2]),
    "data": {
        "chart": chart_spec,
        "groups": chart_rows,
    },
    "checks": {
        "rows_total": int(len(works)),
        "rows_filtered_types": int(len(subset)),
        "rows_used": int(len(filtered)),
        "excluded_non_numeric_cited_by_count": excluded_non_numeric,
        "group_counts": {k: int(v["n"]) for k, v in stats.items()},
        "group_medians": {k: float(v["median_cited_by_count"]) for k, v in stats.items()},
        "group_min": {k: float(v["min_cited_by_count"]) for k, v in stats.items()},
        "group_max": {k: float(v["max_cited_by_count"]) for k, v in stats.items()},
        "present_types": sorted(list(present_types)),
        "comparison": {
            "higher_median_group": higher,
            "median_difference_review_minus_article": delta,
            "median_ratio_review_over_article": ratio,
        },
    },
}

def to_builtin(obj):
    if isinstance(obj, dict):
        return {str(k): to_builtin(v) for k, v in obj.items()}
    if isinstance(obj, list):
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
