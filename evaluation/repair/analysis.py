import json
import pandas as pd
import numpy as np

works = pd.read_csv("works.csv", dtype=str)
cit = pd.read_csv("citations.csv", dtype=str)

# Normalize missing values to None-like handling later
for col in works.columns:
    works[col] = works[col].where(works[col].notna(), None)
for col in cit.columns:
    cit[col] = cit[col].where(cit[col].notna(), None)

# Keep only valid internal citation edges where both endpoints are in works.csv
works_ids = set(works["work_id"].dropna().tolist())
cit = cit.dropna(subset=["citing_id", "cited_id"]).copy()
cit = cit[cit["citing_id"].isin(works_ids) & cit["cited_id"].isin(works_ids)].copy()

# Internal degree counts: directed edges, citing_id -> cited_id
out_deg = cit.groupby("citing_id").size()
in_deg = cit.groupby("cited_id").size()

deg = pd.DataFrame({"work_id": works["work_id"].dropna().drop_duplicates().tolist()})
deg["in_degree"] = deg["work_id"].map(in_deg).fillna(0).astype(int)
deg["out_degree"] = deg["work_id"].map(out_deg).fillna(0).astype(int)
deg["total_degree"] = deg["in_degree"] + deg["out_degree"]

# Top 60 by total degree, deterministic tie-break by work_id
deg = deg.sort_values(["total_degree", "work_id"], ascending=[False, True], kind="mergesort").reset_index(drop=True)
top60 = deg.head(60).copy()
top_ids = top60["work_id"].tolist()
top_set = set(top_ids)

# Induced subgraph on retained nodes
edges = cit[cit["citing_id"].isin(top_set) & cit["cited_id"].isin(top_set)].copy()
edges = edges.drop_duplicates(subset=["citing_id", "cited_id"]).sort_values(["citing_id", "cited_id"], kind="mergesort").reset_index(drop=True)

# Join node attributes from works.csv
node_attrs = works[["work_id", "title", "year", "field", "subfield", "type", "cited_by_count", "team_size", "topic", "doi"]].drop_duplicates(subset=["work_id"], keep="first")
nodes = top60.merge(node_attrs, on="work_id", how="left", validate="one_to_one")
nodes = nodes.rename(columns={"work_id": "id"})

# Convert numeric-like fields and preserve missing as null
for col in ["year", "cited_by_count", "team_size", "in_degree", "out_degree", "total_degree"]:
    nodes[col] = pd.to_numeric(nodes[col], errors="coerce")

# Stable field and subfield groups for later comparisons
fields = sorted([x for x in nodes["field"].dropna().unique().tolist()])
subfields = sorted([x for x in nodes["subfield"].dropna().unique().tolist()])
field_index = {f: i for i, f in enumerate(fields)}
subfield_index = {s: i for i, s in enumerate(subfields)}
nodes["field_group"] = nodes["field"].map(field_index)
nodes["subfield_group"] = nodes["subfield"].map(subfield_index)

# Neighbor lists for hover
title_map = node_attrs.set_index("work_id")["title"].to_dict()
field_map = node_attrs.set_index("work_id")["field"].to_dict()
subfield_map = node_attrs.set_index("work_id")["subfield"].to_dict()
year_map = node_attrs.set_index("work_id")["year"].to_dict()

incoming_map = {wid: [] for wid in top_ids}
outgoing_map = {wid: [] for wid in top_ids}
for _, r in edges.iterrows():
    c = r["citing_id"]
    d = r["cited_id"]
    if c in outgoing_map:
        outgoing_map[c].append(d)
    if d in incoming_map:
        incoming_map[d].append(c)

def clean_value(v):
    if v is None:
        return None
    if isinstance(v, float) and np.isnan(v):
        return None
    if pd.isna(v):
        return None
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating,)):
        return None if np.isnan(v) else float(v)
    if isinstance(v, (np.bool_,)):
        return bool(v)
    return v

node_records = []
for _, r in nodes.iterrows():
    wid = r["id"]
    inc = incoming_map.get(wid, [])
    out = outgoing_map.get(wid, [])
    rec = {
        "id": clean_value(r["id"]),
        "title": clean_value(r["title"]),
        "year": clean_value(r["year"]),
        "field": clean_value(r["field"]),
        "subfield": clean_value(r["subfield"]),
        "type": clean_value(r["type"]),
        "cited_by_count": clean_value(r["cited_by_count"]),
        "team_size": clean_value(r["team_size"]),
        "topic": clean_value(r["topic"]),
        "doi": clean_value(r["doi"]),
        "in_degree": clean_value(r["in_degree"]),
        "out_degree": clean_value(r["out_degree"]),
        "total_degree": clean_value(r["total_degree"]),
        "field_group": clean_value(r["field_group"]),
        "subfield_group": clean_value(r["subfield_group"]),
        "neighbors": {
            "incoming_ids": inc,
            "outgoing_ids": out,
            "incoming_titles": [clean_value(title_map.get(x)) for x in inc],
            "outgoing_titles": [clean_value(title_map.get(x)) for x in out],
            "incoming_fields": [clean_value(field_map.get(x)) for x in inc],
            "outgoing_fields": [clean_value(field_map.get(x)) for x in out],
            "incoming_subfields": [clean_value(subfield_map.get(x)) for x in inc],
            "outgoing_subfields": [clean_value(subfield_map.get(x)) for x in out],
            "incoming_years": [clean_value(year_map.get(x)) for x in inc],
            "outgoing_years": [clean_value(year_map.get(x)) for x in out],
        },
    }
    node_records.append(rec)

edge_records = [{"source": r["citing_id"], "target": r["cited_id"]} for _, r in edges.iterrows()]

# Checks
isolated = nodes.loc[(nodes["in_degree"].fillna(0) + nodes["out_degree"].fillna(0)) == 0, "id"].tolist()
edge_endpoints_valid = bool(set(edges["citing_id"]).issubset(top_set) and set(edges["cited_id"]).issubset(top_set))
all_nodes_in_works = bool(set(nodes["id"]).issubset(works_ids))
unique_node_ids = int(nodes["id"].nunique())
unique_edge_pairs = int(edges[["citing_id", "cited_id"]].drop_duplicates().shape[0])
missing_join = int(nodes["title"].isna().sum())

summary = (
    f"Selected the top 60 works by internal total degree and retained {len(edge_records)} directed citations among them. "
    f"Field and subfield metadata are preserved for all retained nodes; {len(isolated)} nodes are isolated in the induced subgraph."
)

data = {
    "nodes": node_records,
    "edges": edge_records,
    "fields": fields,
    "subfields": subfields,
    "meta": {
        "node_count": int(len(nodes)),
        "edge_count": int(len(edge_records)),
        "isolated_node_count": int(len(isolated)),
        "isolated_nodes": isolated,
        "edge_direction": "citing_id -> cited_id",
        "selection": "top 60 works by internal total degree (in-degree + out-degree) within works.csv-induced citation network",
    },
}

checks = {
    "works_rows": int(works.shape[0]),
    "citations_rows_input": int(pd.read_csv("citations.csv", dtype=str).shape[0]),
    "internal_citations_retained": int(len(cit)),
    "top60_nodes": int(len(nodes)),
    "induced_edges": int(len(edge_records)),
    "all_nodes_in_works": all_nodes_in_works,
    "edge_endpoints_valid": edge_endpoints_valid,
    "unique_node_ids": unique_node_ids,
    "unique_edge_pairs": unique_edge_pairs,
    "missing_title_count": missing_join,
    "isolated_node_count": int(len(isolated)),
    "max_total_degree": int(top60["total_degree"].max()) if len(top60) else 0,
    "min_total_degree_in_top60": int(top60["total_degree"].min()) if len(top60) else 0,
}

out = {
    "summary": summary,
    "data": data,
    "checks": checks,
}

print(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
