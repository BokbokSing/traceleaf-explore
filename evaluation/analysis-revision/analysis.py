import pandas as pd
import numpy as np
import json

# Load data
works = pd.read_csv("works.csv", usecols=["work_id", "year"])
auth = pd.read_csv("authorship.csv", usecols=["work_id", "author_id"])

# Clean years
works["year"] = pd.to_numeric(works["year"], errors="coerce")
works = works.dropna(subset=["work_id", "year"]).copy()
works["year"] = works["year"].astype(int)

# Clean authorship, deduplicate distinct author IDs within each work
auth = auth.dropna(subset=["work_id", "author_id"]).copy()
auth_unique = auth.drop_duplicates(subset=["work_id", "author_id"]).copy()

# Count distinct authors per work
authors_per_work = (
    auth_unique.groupby("work_id", as_index=False)
    .agg(n_authors=("author_id", "nunique"))
)

# Join work metadata to author counts
work_counts = works.merge(authors_per_work, on="work_id", how="left")

# Explicit decision:
# Works with no authorship rows are kept in the yearly sample size (because the sample size
# is based on works.csv after joining), but they are treated as having 0 authors for the median.
work_counts["n_authors"] = work_counts["n_authors"].fillna(0).astype(int)

# Integrity and scope checks
checks = {}
checks["works_rows_loaded"] = int(len(works))
checks["authorship_rows_loaded"] = int(len(auth))
checks["authorship_rows_after_dedup"] = int(len(auth_unique))
checks["author_duplicates_removed"] = int(len(auth) - len(auth_unique))
checks["distinct_works_in_works"] = int(works["work_id"].nunique())
checks["distinct_works_in_authorship"] = int(auth["work_id"].nunique())
checks["works_with_authorship_rows"] = int(work_counts["work_id"].isin(auth_unique["work_id"]).sum())
checks["works_without_authorship_rows"] = int((~work_counts["work_id"].isin(auth_unique["work_id"])).sum())
checks["years_with_valid_works"] = int(work_counts["year"].nunique())
checks["works_with_zero_authors_after_join"] = int((work_counts["n_authors"] == 0).sum())

# Annual aggregation: sample size counts all works per year after joining;
# years must have at least 5 works total.
yearly = (
    work_counts.groupby("year", as_index=False)
    .agg(
        sample_size=("work_id", "size"),
        median_authors_per_work=("n_authors", "median"),
    )
    .query("sample_size >= 5")
    .sort_values("year")
    .reset_index(drop=True)
)

checks["years_retained"] = int(len(yearly))
checks["min_sample_size_retained"] = int(yearly["sample_size"].min()) if len(yearly) else 0
checks["max_sample_size_retained"] = int(yearly["sample_size"].max()) if len(yearly) else 0
checks["median_sample_size_retained"] = float(yearly["sample_size"].median()) if len(yearly) else 0.0

# Structured output for charting/hover
series = []
for _, row in yearly.iterrows():
    series.append({
        "year": int(row["year"]),
        "median_authors_per_work": float(row["median_authors_per_work"]),
        "sample_size": int(row["sample_size"]),
    })

data = {
    "series": series,
    "x": [r["year"] for r in series],
    "y": [r["median_authors_per_work"] for r in series],
    "hover_fields": ["year", "median_authors_per_work", "sample_size"],
}

summary = (
    f"Computed median authors per work for {checks['years_retained']} publication years with at least 5 works. "
    f"Sample sizes are based on all joined works per year, and works without authorship rows were treated as 0 authors."
)

output = {
    "summary": summary,
    "data": data,
    "checks": checks,
}

print(json.dumps(output, ensure_ascii=False, separators=(",", ":")))
