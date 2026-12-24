import pandas as pd
import numpy as np
import json

# Load data
works = pd.read_csv("works.csv", usecols=["work_id", "year"])
auth = pd.read_csv("authorship.csv", usecols=["work_id", "author_id"])

# Clean and validate years
works["year"] = pd.to_numeric(works["year"], errors="coerce")
works["year"] = works["year"].where(works["year"].notna(), np.nan)

# Clean authorship and deduplicate author IDs within each work
auth = auth.dropna(subset=["work_id", "author_id"]).copy()
auth_unique = auth.drop_duplicates(subset=["work_id", "author_id"]).copy()

# Count distinct authors per work
authors_per_work = (
    auth_unique.groupby("work_id", as_index=False)
    .agg(n_authors=("author_id", "nunique"))
)

# Join year to work-level author counts
work_counts = works.merge(authors_per_work, on="work_id", how="left")

# Integrity checks
checks = {}
checks["works_total"] = int(len(works))
checks["authorship_rows_total"] = int(len(auth))
checks["authorship_rows_after_dedup"] = int(len(auth_unique))
checks["author_duplicates_removed"] = int(len(auth) - len(auth_unique))
checks["distinct_work_ids_in_works"] = int(works["work_id"].nunique())
checks["distinct_work_ids_in_authorship"] = int(auth["work_id"].nunique())
checks["works_with_author_counts"] = int(work_counts["n_authors"].notna().sum())
checks["works_without_author_counts"] = int(work_counts["n_authors"].isna().sum())
checks["invalid_or_missing_year_works"] = int(work_counts["year"].isna().sum())

# Keep valid year and author count records only
valid = work_counts.dropna(subset=["year", "n_authors"]).copy()
valid["year"] = valid["year"].astype(int)
valid["n_authors"] = valid["n_authors"].astype(int)

# Annual aggregates: only years with at least 5 works
yearly = (
    valid.groupby("year", as_index=False)
    .agg(
        sample_size=("work_id", "size"),
        median_authors_per_work=("n_authors", "median"),
    )
)
yearly = yearly[yearly["sample_size"] >= 5].copy()
yearly = yearly.sort_values("year").reset_index(drop=True)

checks["years_retained"] = int(len(yearly))
checks["min_sample_size_retained"] = int(yearly["sample_size"].min()) if len(yearly) else 0
checks["max_sample_size_retained"] = int(yearly["sample_size"].max()) if len(yearly) else 0
checks["median_of_year_medians"] = float(yearly["median_authors_per_work"].median()) if len(yearly) else None

# Structured output suitable for charting with hover sample size
records = []
for y, m, n in zip(yearly["year"].tolist(), yearly["median_authors_per_work"].tolist(), yearly["sample_size"].tolist()):
    records.append({
        "year": int(y),
        "median_authors_per_work": float(m),
        "sample_size": int(n),
    })

data = {
    "series": records,
    "x": [r["year"] for r in records],
    "y": [r["median_authors_per_work"] for r in records],
    "hover": [
        {
            "year": r["year"],
            "median_authors_per_work": r["median_authors_per_work"],
            "sample_size": r["sample_size"],
        }
        for r in records
    ],
}

summary = (
    f"Computed median authors per work for {checks['years_retained']} publication years with at least 5 works. "
    f"Retained years have sample sizes from {checks['min_sample_size_retained']} to {checks['max_sample_size_retained']} works, after excluding works with missing year or missing authorship."
)

output = {
    "summary": summary,
    "data": data,
    "checks": checks,
}

print(json.dumps(output, ensure_ascii=False, separators=(",", ":")))
