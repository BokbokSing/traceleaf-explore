import json
import pandas as pd
import numpy as np

works = pd.read_csv("works.csv", dtype={"work_id": str, "year": str, "team_size": str})

# Parse year and team_size
works["year_num"] = pd.to_numeric(works["year"], errors="coerce")
works["team_size_num"] = pd.to_numeric(works["team_size"], errors="coerce")

# Integrity checks
total_rows = int(len(works))
valid_year_rows = works["year_num"].notna().sum()
valid_team_rows = works["team_size_num"].notna().sum()
invalid_team_rows = int(total_rows - valid_team_rows)

# Keep only rows with known numeric team_size and valid year
known = works.loc[works["year_num"].notna() & works["team_size_num"].notna(), ["work_id", "year_num", "team_size_num"]].copy()
known["year_num"] = known["year_num"].astype(int)

# Sample size and median by year
grp = known.groupby("year_num")["team_size_num"]
summary = grp.agg(sample_size="size", median_team_size="median").reset_index()

# Total works by year for missing count denominator
year_total = works.loc[works["year_num"].notna()].copy()
year_total["year_num"] = year_total["year_num"].astype(int)
total_by_year = year_total.groupby("year_num").size().reset_index(name="total_works")

out = summary.merge(total_by_year, on="year_num", how="left")
out["missing_count"] = out["total_works"] - out["sample_size"]

# Filter years with at least five known works
out = out.loc[out["sample_size"] >= 5].copy()
out = out.sort_values("year_num", kind="mergesort")

# Convert to Python-native types and structure for plotting/hover
data = []
for _, r in out.iterrows():
    data.append({
        "year": int(r["year_num"]),
        "median_team_size": float(r["median_team_size"]),
        "sample_size": int(r["sample_size"]),
        "missing_count": int(r["missing_count"]),
    })

years_kept = len(data)
years_total = int(summary.shape[0])
years_excluded_low_sample = int((summary["sample_size"] < 5).sum())

result = {
    "summary": (
        f"Computed median team size for {years_kept} publication years with at least five works having known team sizes. "
        f"The dataset has {total_rows} works total; {valid_team_rows} rows had numeric team_size and {invalid_team_rows} were missing or non-numeric."
    ),
    "data": data,
    "checks": {
        "total_rows": total_rows,
        "valid_year_rows": int(valid_year_rows),
        "valid_team_rows": int(valid_team_rows),
        "invalid_team_rows": int(invalid_team_rows),
        "years_with_known_team_size": years_total,
        "years_kept": years_kept,
        "years_excluded_low_sample": years_excluded_low_sample,
        "min_sample_size_kept": int(out["sample_size"].min()) if years_kept else 0,
        "max_sample_size_kept": int(out["sample_size"].max()) if years_kept else 0,
        "min_year_kept": int(out["year_num"].min()) if years_kept else None,
        "max_year_kept": int(out["year_num"].max()) if years_kept else None,
    }
}

print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
