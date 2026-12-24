import json
import pandas as pd
import numpy as np

works = pd.read_csv("works.csv")

# Keep only the two requested types and valid numeric cited_by_count
sub = works.loc[works["type"].isin(["review", "article"]), ["work_id", "type", "cited_by_count"]].copy()
sub["cited_by_count"] = pd.to_numeric(sub["cited_by_count"], errors="coerce")
sub = sub.dropna(subset=["type", "cited_by_count"])

# Integrity checks
group_counts = sub.groupby("type", sort=False).size().to_dict()
group_medians = sub.groupby("type", sort=False)["cited_by_count"].median().to_dict()

# Ensure both groups are present
for t in ["review", "article"]:
    group_counts.setdefault(t, 0)
    group_medians.setdefault(t, np.nan)

review_median = float(group_medians["review"]) if pd.notna(group_medians["review"]) else None
article_median = float(group_medians["article"]) if pd.notna(group_medians["article"]) else None
higher = None
if review_median is not None and article_median is not None:
    higher = review_median > article_median

# Prepare compact data for visualization
data = []
for t in ["review", "article"]:
    median_val = group_medians[t]
    data.append({
        "type": t,
        "n": int(group_counts[t]),
        "median_cited_by_count": None if pd.isna(median_val) else float(median_val),
    })

# Sort by median descending for easier visual comparison
data = sorted(data, key=lambda x: (x["median_cited_by_count"] is None, -(x["median_cited_by_count"] or -1)))

summary = (
    f"In this local sample, review works have a median cited_by_count of {review_median:.1f} "
    f"versus {article_median:.1f} for articles, so reviews {'do' if higher else 'do not'} have the higher median. "
    f"The bar chart comparison uses n={group_counts['review']} reviews and n={group_counts['article']} articles; this is a sample-only result."
)

checks = {
    "filtered_rows": int(len(sub)),
    "group_counts": {k: int(v) for k, v in group_counts.items()},
    "group_medians": {k: (None if pd.isna(v) else float(v)) for k, v in group_medians.items()},
    "numeric_cited_by_count": bool(pd.api.types.is_numeric_dtype(sub["cited_by_count"])),
    "both_groups_present": all(group_counts[t] > 0 for t in ["review", "article"]),
    "review_higher_than_article": bool(higher) if higher is not None else None,
}

out = {
    "summary": summary,
    "data": data,
    "checks": checks,
}

print(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
