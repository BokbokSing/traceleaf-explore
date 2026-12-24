import json
import math
import numpy as np
import pandas as pd
from scipy.cluster.hierarchy import linkage, leaves_list
from scipy.spatial.distance import pdist

df = pd.read_csv("sensitivity.csv")
df["pub_year"] = pd.to_numeric(df["pub_year"], errors="coerce").astype("Int64")
df["team_size"] = pd.to_numeric(df["team_size"], errors="coerce").astype("Int64")
for col in ["n", "sum_d", "sum_c"]:
    df[col] = pd.to_numeric(df[col], errors="coerce")

# Requested scope: 1960 through 2009 inclusive, five complete decades.
decades = {
    "1960s": (1960, 1969),
    "1970s": (1970, 1979),
    "1980s": (1980, 1989),
    "1990s": (1990, 1999),
    "2000s": (2000, 2009),
}

scope = df[(df["pub_year"] >= 1960) & (df["pub_year"] <= 2009)].copy()
scope["decade"] = pd.cut(
    scope["pub_year"],
    bins=[1959, 1969, 1979, 1989, 1999, 2009],
    labels=["1960s", "1970s", "1980s", "1990s", "2000s"],
    right=True,
    include_lowest=True,
)

# Integrity checks
checks = {}
checks["rows_in_source"] = int(len(df))
checks["rows_in_scope"] = int(len(scope))
checks["rows_with_missing_key_fields"] = int(scope[["pub_year", "team_size", "n", "sum_d"]].isna().any(axis=1).sum())

# Aggregate by team_size x decade, weighting papers equally via sum(sum_d)/sum(n)
agg = (
    scope.groupby(["team_size", "decade"], observed=True, as_index=False)
    .agg(
        paper_count=("n", "sum"),
        sum_d=("sum_d", "sum"),
        sum_c=("sum_c", "sum"),
        source_rows=("n", "size"),
    )
)
agg["disruption_mean"] = agg["sum_d"] / agg["paper_count"]

# Pivot and keep only complete team sizes
pivot = agg.pivot(index="team_size", columns="decade", values="disruption_mean").reindex(columns=list(decades.keys()))
counts = agg.pivot(index="team_size", columns="decade", values="paper_count").reindex(columns=list(decades.keys()))
sumd = agg.pivot(index="team_size", columns="decade", values="sum_d").reindex(columns=list(decades.keys()))
srcc = agg.pivot(index="team_size", columns="decade", values="source_rows").reindex(columns=list(decades.keys()))

complete_mask = pivot.notna().all(axis=1) & counts.notna().all(axis=1)
complete_sizes = pivot.index[complete_mask].tolist()

checks["team_sizes_in_scope"] = int(pivot.shape[0])
checks["complete_team_sizes"] = int(len(complete_sizes))
checks["incomplete_team_sizes"] = int((~complete_mask).sum())

# Distance and clustering on raw decade means
X = pivot.loc[complete_sizes].to_numpy(dtype=float)
if len(complete_sizes) >= 2:
    Z = linkage(X, method="ward", metric="euclidean")
    order_idx = leaves_list(Z).tolist()
    ordered_sizes = [int(complete_sizes[i]) for i in order_idx]
else:
    ordered_sizes = [int(x) for x in complete_sizes]

# Pairwise distances for closeness explanation
if len(complete_sizes) >= 2:
    dist_mat = pd.DataFrame(
        np.sqrt(((X[:, None, :] - X[None, :, :]) ** 2).sum(axis=2)),
        index=complete_sizes,
        columns=complete_sizes,
    )
else:
    dist_mat = pd.DataFrame(index=complete_sizes, columns=complete_sizes)

# Additional ranking: mean absolute adjacent decade change
adjacent_change = {}
for ts in complete_sizes:
    vals = pivot.loc[ts].to_numpy(dtype=float)
    adjacent_change[int(ts)] = float(np.mean(np.abs(np.diff(vals))))

# Build output records in cluster order
records = []
for ts in ordered_sizes:
    row = {
        "team_size": int(ts),
        "profile": [],
        "mean_profile": [],
        "paper_count_profile": [],
        "sum_d_profile": [],
        "source_rows_profile": [],
        "adjacent_mean_abs_change": adjacent_change[int(ts)],
    }
    for dec in list(decades.keys()):
        mean_val = pivot.loc[ts, dec]
        pc = counts.loc[ts, dec]
        sd = sumd.loc[ts, dec]
        rs = srcc.loc[ts, dec]
        row["profile"].append({"decade": dec, "mean": float(mean_val), "n": float(pc)})
        row["mean_profile"].append(float(mean_val))
        row["paper_count_profile"].append(int(pc))
        row["sum_d_profile"].append(float(sd))
        row["source_rows_profile"].append(int(rs))
    records.append(row)

# Close-pair explanation: nearest neighbor by Euclidean distance
nearest = []
for ts in complete_sizes:
    others = [o for o in complete_sizes if o != ts]
    if others:
        dists = [(other, float(dist_mat.loc[ts, other])) for other in others]
        other, d = min(dists, key=lambda x: x[1])
        nearest.append({"team_size": int(ts), "nearest_team_size": int(other), "euclidean_distance": d})

nearest_sorted = sorted(nearest, key=lambda x: (x["euclidean_distance"], x["team_size"]))

# Compact grouped view: cluster blocks by order, with simple gap detection
# Use 2-cluster split only if enough sizes, for inspectable grouping.
groups = []
if len(complete_sizes) >= 2:
    # derive contiguous groups from dendrogram order using a heuristic threshold at median linkage distance
    threshold = float(np.median(Z[:, 2])) if Z.size else 0.0
    # Build simple groups by joining adjacent ordered sizes if pair distance <= threshold
    current = [ordered_sizes[0]]
    for prev, cur in zip(ordered_sizes[:-1], ordered_sizes[1:]):
        d = float(dist_mat.loc[prev, cur])
        if d <= threshold:
            current.append(cur)
        else:
            groups.append(current)
            current = [cur]
    groups.append(current)
else:
    groups = [ordered_sizes]

grouped_sizes = []
for gi, grp in enumerate(groups, start=1):
    grouped_sizes.append({
        "group_id": f"g{gi}",
        "team_sizes": [int(x) for x in grp],
    })

# Sanity checks
check_rows = agg.copy()
check_rows["mean_reconstructed"] = check_rows["sum_d"] / check_rows["paper_count"]
checks["all_means_finite"] = bool(np.isfinite(agg["disruption_mean"]).all())
checks["all_paper_counts_positive"] = bool((agg["paper_count"] > 0).all())
checks["max_abs_reconstruction_error"] = float(
    np.max(np.abs(check_rows["mean_reconstructed"] - check_rows["disruption_mean"]))
) if len(check_rows) else 0.0
checks["team_sizes_with_all_5_decades"] = [int(x) for x in complete_sizes]
checks["ordered_complete_team_sizes"] = [int(x) for x in ordered_sizes]
checks["cluster_group_count"] = int(len(groups))
checks["nearest_neighbors"] = nearest_sorted[: min(10, len(nearest_sorted))]

# Determine whether any decade/size cells are missing among complete sizes
missing_cells = []
for ts in complete_sizes:
    for dec in list(decades.keys()):
        if pd.isna(pivot.loc[ts, dec]) or pd.isna(counts.loc[ts, dec]):
            missing_cells.append({"team_size": int(ts), "decade": dec})
checks["missing_cells_in_complete_sizes"] = missing_cells

# Build a compact but inspectable dataset
data = {
    "scope": {
        "year_start": 1960,
        "year_end": 2009,
        "decades": list(decades.keys()),
        "distance_metric": "ward on Euclidean distance over 5 decade means",
        "mean_definition": "sum(sum_d) / sum(n) within each team_size x decade cell",
    },
    "rows": records,
    "groups": grouped_sizes,
    "nearest_pairs": nearest_sorted[: min(25, len(nearest_sorted))],
    "available_libraries": {
        "python": ["numpy", "pandas", "scipy", "stdlib"],
        "javascript_exports_lookup": {"d3": 578, "Plot": 167},
    },
}

summary = (
    f"{len(complete_sizes)} team sizes have complete 1960s-2000s profiles, "
    f"and the largest within-scope cell set has {int(agg['paper_count'].max())} papers. "
    f"Similarity is based on raw decade means only, so small-count cells and near ties can shift cluster boundaries."
)

out = {
    "summary": summary,
    "data": data,
    "checks": checks,
}

def convert(obj):
    if isinstance(obj, dict):
        return {str(k): convert(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [convert(v) for v in obj]
    if isinstance(obj, tuple):
        return [convert(v) for v in obj]
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, (np.floating,)):
        x = float(obj)
        if math.isnan(x) or math.isinf(x):
            return None
        return x
    if isinstance(obj, (pd.Timestamp,)):
        return obj.isoformat()
    if pd.isna(obj):
        return None
    return obj

print(json.dumps(convert(out), ensure_ascii=False, separators=(",", ":")))
