import pandas as pd
import numpy as np
import json

works = pd.read_csv("works.csv")
auth = pd.read_csv("authorship.csv")

# Clean and validate
works = works[["work_id", "year"]].copy()
works["year"] = pd.to_numeric(works["year"], errors="coerce").astype("Int64")

auth = auth[["work_id", "author_id"]].copy()
auth = auth.dropna(subset=["work_id", "author_id"])

# Deduplicate authors within work
auth_unique = auth.drop_duplicates(subset=["work_id", "author_id"])

# Count authors per work
authors_per_work = (
    auth_unique.groupby("work_id", as_index=False)["author_id"]
    .nunique()
    .rename(columns={"author_id": "n_authors"})
)

# Attach year
work_counts = works.merge(authors_per_work, on="work_id", how="left")

checks = {}
checks["works_total"] = int(len(works))
checks["authorship_rows_total"] = int(len(auth))
checks["distinct_work_ids_in_works"] = int(works["work_id"].nunique())
checks["distinct_work_ids_in_authorship"] = int(auth["work_id"].nunique())
checks["works_with_author_counts"] = int(work_counts["n_authors"].notna().sum())
checks["works_without_author_counts"] = int(work_counts["n_authors"].isna().sum())
checks["invalid_or_missing_year_works"] = int(work_counts["year"].isna().sum())
checks["author_duplicates_removed"] = int(len(auth) - len(auth_unique))

# Keep valid years and works with author counts
valid = work_counts.dropna(subset=["year", "n_authors"]).copy()
valid["year"] = valid["year"].astype(int)
valid["n_authors"] = valid["n_authors"].astype(int)

yearly = (
    valid.groupby("year")
    .agg(
        sample_size=("work_id", "size"),
        median_authors_per_work=("n_authors", "median"),
    )
    .reset_index()
)

yearly = yearly[yearly["sample_size"] >= 5].copy()
yearly["median_authors_per_work"] = yearly["median_authors_per_work"].astype(float)

checks["years_retained"] = int(len(yearly))
checks["min_sample_size_retained"] = int(yearly["sample_size"].min()) if len(yearly) else 0
checks["max_sample_size_retained"] = int(yearly["sample_size"].max()) if len(yearly) else 0

# Structured output for charting
data = {
    "x": yearly["year"].tolist(),
    "y": yearly["median_authors_per_work"].round(6).tolist(),
    "hover": [
        {
            "year": int(y),
            "median_authors_per_work": float(m),
            "sample_size": int(n),
        }
        for y, m, n in zip(
            yearly["year"].tolist(),
            yearly["median_authors_per_work"].tolist(),
            yearly["sample_size"].tolist(),
        )
    ],
    "records": [
        {
            "year": int(y),
            "median_authors_per_work": float(m),
            "sample_size": int(n),
        }
        for y, m, n in zip(
            yearly["year"].tolist(),
            yearly["median_authors_per_work"].tolist(),
            yearly["sample_size"].tolist(),
        )
    ],
}

summary = [
    f"Computed annual medians for {int(len(yearly))} publication years with at least 5 works.",
    f"Across retained years, sample sizes range from {checks['min_sample_size_retained']} to {checks['max_sample_size_retained']} works; works with missing year or author counts were excluded.",
]

output = {
    "summary": summary,
    "data": data,
    "checks": checks,
}

print(json.dumps(output, ensure_ascii=False, separators=(",", ":")))
