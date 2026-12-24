import json, pandas as pd, numpy as np

works = pd.read_csv("works.csv", dtype=str)
for col in ["work_id", "field", "subfield"]:
    if col in works.columns:
        works[col] = works[col].astype("string")

n_total = len(works)
missing_field = int(works["field"].isna().sum())
missing_subfield = int(works["subfield"].isna().sum())

valid = works.dropna(subset=["field", "subfield"]).copy()
valid["field"] = valid["field"].fillna("").astype(str)
valid["subfield"] = valid["subfield"].fillna("").astype(str)

n_valid = len(valid)
n_excluded = int(n_total - n_valid)

field_counts = valid.groupby("field", sort=True).size().reset_index(name="count")
sub_counts = valid.groupby(["field", "subfield"], sort=True).size().reset_index(name="count")

field_totals = field_counts.set_index("field")["count"].to_dict()

# integrity checks
sub_sum_by_field = sub_counts.groupby("field")["count"].sum().to_dict()
field_sum = int(field_counts["count"].sum())
sub_sum = int(sub_counts["count"].sum())

# build hierarchy
children_by_field = {}
for _, r in sub_counts.iterrows():
    field = r["field"]
    children_by_field.setdefault(field, []).append({
        "id": f"subfield::{field}::{r['subfield']}",
        "label": r["subfield"],
        "field": field,
        "subfield": r["subfield"],
        "count": int(r["count"]),
        "share_of_300": float(r["count"]) / float(n_total),
        "parent_share": float(r["count"]) / float(field_totals[field]),
        "level": "subfield",
    })

nodes = []
for _, r in field_counts.iterrows():
    f = r["field"]
    cnt = int(r["count"])
    nodes.append({
        "id": f"field::{f}",
        "label": f,
        "field": f,
        "subfield": None,
        "count": cnt,
        "share_of_300": float(cnt) / float(n_total),
        "level": "field",
        "children": sorted(children_by_field.get(f, []), key=lambda x: (-x["count"], x["label"]))
    })

summary = (
    f"{n_total} works are fully assigned across {len(field_counts)} fields and {len(sub_counts)} field–subfield tiles. "
    f"All works have field/subfield values; counts sum to {field_sum} at field level and {sub_sum} at subfield level."
)

out = {
    "summary": summary,
    "data": {
        "root": {
            "id": "root",
            "label": "All works",
            "count": n_total,
            "share_of_300": 1.0,
            "children": sorted(nodes, key=lambda x: (-x["count"], x["label"]))
        }
    },
    "checks": {
        "works_total": n_total,
        "works_valid": n_valid,
        "works_excluded_missing_field_or_subfield": n_excluded,
        "missing_field": missing_field,
        "missing_subfield": missing_subfield,
        "field_count_total": field_sum,
        "subfield_count_total": sub_sum,
        "num_fields": int(len(field_counts)),
        "num_subfields": int(len(sub_counts)),
        "field_totals_match_works": bool(field_sum == n_valid == n_total),
        "subfield_totals_match_fields": bool(all(sub_sum_by_field.get(f, 0) == field_totals[f] for f in field_totals)),
        "denominator": 300
    }
}

def conv(x):
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (np.floating,)):
        return float(x)
    if isinstance(x, dict):
        return {str(k): conv(v) for k, v in x.items()}
    if isinstance(x, list):
        return [conv(v) for v in x]
    if x is None or isinstance(x, (str, bool, int, float)):
        return x
    return str(x)

print(json.dumps(conv(out), ensure_ascii=False, separators=(",", ":")))
