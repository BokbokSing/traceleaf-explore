import pandas as pd
import numpy as np
import json

df = pd.read_csv("sensitivity.csv")

for col in ["pub_year", "team_size", "n", "sum_d", "sum_c"]:
    df[col] = pd.to_numeric(df[col], errors="coerce")

source_rows = int(df.shape[0])

# Keep only requested team sizes and years, then build decade bins.
filtered = df[
    (df["pub_year"] >= 1960) &
    (df["pub_year"] <= 2009) &
    (df["team_size"] >= 1) &
    (df["team_size"] <= 10)
].copy()

filtered["decade"] = (filtered["pub_year"] // 10) * 10

decades = [1960, 1970, 1980, 1990, 2000]
teams = list(range(1, 11))

# Check decade completeness using unique publication years.
decade_year_counts = filtered.groupby("decade")["pub_year"].nunique().to_dict()
complete_decades = [d for d in decades if int(decade_year_counts.get(d, 0)) == 10]

# Exclude incomplete decades.
complete_filtered = filtered[filtered["decade"].isin(complete_decades)].copy()

agg = (
    complete_filtered
    .groupby(["decade", "team_size"], as_index=False)
    .agg(total_papers=("n", "sum"), total_disruption=("sum_d", "sum"))
)
agg["mean_d"] = agg["total_disruption"] / agg["total_papers"]

grid = (
    pd.MultiIndex.from_product([decades, teams], names=["decade", "team_size"])
    .to_frame(index=False)
    .merge(agg, on=["decade", "team_size"], how="left")
    .sort_values(["team_size", "decade"])
    .reset_index(drop=True)
)

# Stable IDs and compact cell records for heatmap hover.
cells = []
for _, r in grid.iterrows():
    total_papers = None if pd.isna(r["total_papers"]) else int(r["total_papers"])
    total_disruption = None if pd.isna(r["total_disruption"]) else float(r["total_disruption"])
    mean_d = None if pd.isna(r["mean_d"]) else float(r["mean_d"])
    cells.append({
        "cell_id": f"{int(r['team_size'])}-{int(r['decade'])}",
        "team_size": int(r["team_size"]),
        "decade": int(r["decade"]),
        "decade_label": f"{int(r['decade'])}s",
        "total_papers": total_papers,
        "total_disruption": total_disruption,
        "mean_d": mean_d,
    })

# Matrix values for heatmap display.
matrix = []
for team in teams:
    row = grid[grid["team_size"] == team].sort_values("decade")
    matrix.append({
        "team_size": int(team),
        "values": [
            None if pd.isna(v) else float(v)
            for v in row["mean_d"].tolist()
        ],
    })

valid = grid["mean_d"].notna()
min_row = grid.loc[valid].sort_values(["mean_d", "decade", "team_size"]).iloc[0]
max_row = grid.loc[valid].sort_values(["mean_d", "decade", "team_size"], ascending=[False, True, True]).iloc[0]

total_papers_sum = int(complete_filtered["n"].sum())
total_disruption_sum = float(complete_filtered["sum_d"].sum())

summary = (
    f"Mean disruption is computed for 50 complete decade-team cells across 1960s-2000s and team sizes 1-10, "
    f"weighted by paper count; incomplete decades outside 1960-2009 are excluded. "
    f"Across the grid, mean disruption ranges from {float(min_row['mean_d']):.6f} at team size {int(min_row['team_size'])} in the {int(min_row['decade'])}s "
    f"to {float(max_row['mean_d']):.6f} at team size {int(max_row['team_size'])} in the {int(max_row['decade'])}s."
)

def clean_dict(d):
    out = {}
    for k, v in d.items():
        if isinstance(v, (np.integer, int)):
            out[k] = int(v)
        elif isinstance(v, (np.floating, float)):
            out[k] = float(v)
        elif isinstance(v, np.ndarray):
            out[k] = v.tolist()
        elif pd.isna(v):
            out[k] = None
        else:
            out[k] = v
    return out

output = {
    "summary": summary,
    "data": {
        "x": decades,
        "y": teams,
        "x_labels": [f"{d}s" for d in decades],
        "y_labels": [str(t) for t in teams],
        "measure": "mean_d",
        "weighting": "paper_count",
        "formula": "mean_d = total_disruption / total_papers",
        "cells": cells,
        "matrix_rows": matrix,
    },
    "checks": {
        "source_rows": source_rows,
        "filtered_rows_1960_2009_team1_10": int(filtered.shape[0]),
        "complete_decades": [int(d) for d in complete_decades],
        "decade_year_counts": {str(int(k)): int(v) for k, v in sorted(decade_year_counts.items())},
        "complete_filtered_rows": int(complete_filtered.shape[0]),
        "aggregated_cells_present": int(agg.shape[0]),
        "expected_cells": 50,
        "grid_cells": int(grid.shape[0]),
        "missing_cells": int(grid["mean_d"].isna().sum()),
        "zero_paper_cells": int((grid["total_papers"] == 0).sum()),
        "total_papers_sum": total_papers_sum,
        "total_disruption_sum": total_disruption_sum,
        "duplicate_source_keys_pub_year_team_size": int(df.duplicated(subset=["pub_year", "team_size"]).sum()),
        "duplicate_filtered_keys_pub_year_team_size": int(filtered.duplicated(subset=["pub_year", "team_size"]).sum()),
        "duplicate_complete_filtered_keys_pub_year_team_size": int(complete_filtered.duplicated(subset=["pub_year", "team_size"]).sum()),
        "min_mean_d": clean_dict({
            "cell_id": f"{int(min_row['team_size'])}-{int(min_row['decade'])}",
            "decade": int(min_row["decade"]),
            "team_size": int(min_row["team_size"]),
            "total_papers": int(min_row["total_papers"]),
            "mean_d": float(min_row["mean_d"]),
        }),
        "max_mean_d": clean_dict({
            "cell_id": f"{int(max_row['team_size'])}-{int(max_row['decade'])}",
            "decade": int(max_row["decade"]),
            "team_size": int(max_row["team_size"]),
            "total_papers": int(max_row["total_papers"]),
            "mean_d": float(max_row["mean_d"]),
        }),
        "all_complete_decades_have_10_years": bool(all(decade_year_counts.get(d, 0) == 10 for d in complete_decades)),
    },
}

print(json.dumps(output, ensure_ascii=False, separators=(",", ":")))
