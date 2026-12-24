const svg = d3.select(root)
  .append("svg")
  .attr("viewBox", `0 0 ${width} ${height}`)
  .attr("width", width)
  .attr("height", height)
  .attr("style", "max-width:100%;height:auto;display:block;background:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;");

const W = width, H = height;
const nodes = Array.isArray(data?.nodes) ? data.nodes.map(d => ({ ...d })) : [];
const edges = Array.isArray(data?.edges) ? data.edges.map(d => ({ ...d })) : [];
const meta = data?.meta || {};

if (!nodes.length || !edges.length) {
  svg.append("text")
    .attr("x", W / 2)
    .attr("y", H / 2)
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .style("font-size", "15px")
    .text("No network data available.");
  return;
}

const margin = { top: 16, right: 18, bottom: 16, left: 16 };
const keyW = Math.max(180, Math.min(240, Math.round(W * 0.24)));
const gap = 18;
const plotW = W - margin.left - margin.right - keyW - gap;
const plotH = H - margin.top - margin.bottom;

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
const graph = g.append("g");
const keyG = g.append("g").attr("transform", `translate(${plotW + gap},0)`);

const tooltip = d3.select(root)
  .append("div")
  .style("position", "absolute")
  .style("pointer-events", "none")
  .style("opacity", 0)
  .style("background", "rgba(255,255,255,0.98)")
  .style("box-shadow", "0 6px 18px rgba(0,0,0,0.14)")
  .style("border-radius", "8px")
  .style("padding", "8px 10px")
  .style("color", "#111")
  .style("font-size", "13px")
  .style("line-height", "1.35")
  .style("max-width", "320px");

function textWidth(text, size = 13) {
  const t = svg.append("text")
    .attr("x", -9999)
    .attr("y", -9999)
    .attr("font-size", size)
    .style("font-family", "system-ui,-apple-system,Segoe UI,Roboto,sans-serif")
    .text(text);
  const w = t.node().getComputedTextLength();
  t.remove();
  return w;
}
function truncate(text, maxPx, size = 13) {
  const s = text == null ? "" : String(text);
  if (textWidth(s, size) <= maxPx) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const cand = s.slice(0, mid) + "…";
    if (textWidth(cand, size) <= maxPx) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, Math.max(0, lo)) + "…";
}
function shortField(f) {
  if (!f) return "NA";
  const map = {
    "Arts and Humanities": "Arts",
    "Business, Management and Accounting": "Business",
    "Physics and Astronomy": "Physics",
    "Social Sciences": "Social",
    "Library and Information Sciences": "Lib & Info",
    "History and Philosophy of Science": "Hist/Phil Sci",
    "Demography": "Demography"
  };
  return map[f] || (String(f).length > 18 ? String(f).replace(/\b(\w)\w+/g, "$1.").replace(/,\s*/g, ", ") : String(f));
}

const nodeById = new Map(nodes.map(d => [d.id, d]));
const validEdges = edges
  .map(e => ({ ...e, source: nodeById.get(e.source), target: nodeById.get(e.target) }))
  .filter(e => e.source && e.target);

const fields = Array.isArray(data?.fields) && data.fields.length
  ? data.fields.slice()
  : Array.from(new Set(nodes.map(d => d.field).filter(Boolean)));

const color = d3.scaleOrdinal()
  .domain(fields)
  .range((d3.schemeTableau10 || []).concat(d3.schemeSet3 || []).slice(0, Math.max(3, fields.length)));

const sortedNodes = nodes.slice().sort((a, b) =>
  d3.ascending(String(a.field || ""), String(b.field || "")) ||
  d3.ascending(String(a.subfield || ""), String(b.subfield || "")) ||
  d3.descending((a.total_degree || 0), (b.total_degree || 0)) ||
  d3.ascending(String(a.id), String(b.id))
);

const groups = d3.group(sortedNodes, d => d.field, d => d.subfield);
const hierarchyData = {
  name: "root",
  children: Array.from(groups, ([field, subMap]) => ({
    name: field,
    children: Array.from(subMap, ([subfield, arr]) => ({
      name: subfield,
      children: arr.map(d => ({ ...d, name: d.title || d.id }))
    }))
  }))
};

const rootH = d3.hierarchy(hierarchyData);
const radius = Math.min(plotW, plotH) * 0.42;
const cluster = d3.cluster().size([2 * Math.PI, radius]);
cluster(rootH);

const leaves = rootH.leaves();
const leafById = new Map(leaves.map(l => [l.data.id, l]));

const cx = plotW / 2;
const cy = plotH / 2 + 4;

const lineRadial = d3.lineRadial()
  .curve(d3.curveBundle.beta(0.88))
  .radius(d => d.y)
  .angle(d => d.x);

function linkPath(a, b) {
  return lineRadial(a.path(b));
}

const incomingColor = "#1aa6a6";
const outgoingColor = "#e67e22";
const neutralColor = "#8a8a8a";

const plot = graph.append("g").attr("transform", `translate(${cx},${cy})`);

plot.append("circle")
  .attr("r", radius)
  .attr("fill", "none")
  .attr("stroke", "#e1e1e1")
  .attr("stroke-width", 0.8);

const links = plot.append("g")
  .attr("fill", "none")
  .attr("stroke-linecap", "round")
  .selectAll("path")
  .data(validEdges)
  .join("path")
  .attr("d", d => linkPath(leafById.get(d.source.id), leafById.get(d.target.id)))
  .attr("stroke", neutralColor)
  .attr("stroke-opacity", 0.15)
  .attr("stroke-width", 1.05);

const nodeG = plot.append("g");

const leafNodes = nodeG.selectAll("circle")
  .data(leaves)
  .join("circle")
  .attr("r", 3.7)
  .attr("fill", d => color(d.data.field) || "#777")
  .attr("stroke", "#111")
  .attr("stroke-width", 0.8)
  .attr("transform", d => `rotate(${(d.x * 180 / Math.PI) - 90}) translate(${d.y},0)`)
  .style("cursor", "default");

function showTooltip(event, d) {
  tooltip
    .style("opacity", 1)
    .html(`
      <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${(d.data.title ?? "(untitled)")}</div>
      <div><b>Year:</b> ${d.data.year ?? "NA"}</div>
    `);

  const [mx, my] = d3.pointer(event, root);
  const box = tooltip.node().getBoundingClientRect();
  const pad = 10;
  tooltip
    .style("left", `${Math.min(W - box.width - pad, Math.max(pad, mx + 14))}px`)
    .style("top", `${Math.min(H - box.height - pad, Math.max(pad, my + 14))}px`);
}

function hideTooltip() {
  tooltip.style("opacity", 0);
}

function focusNode(d) {
  const id = d.data.id;

  leafNodes
    .attr("opacity", n => n.data.id === id ? 1 : 0.18)
    .attr("stroke-width", n => n.data.id === id ? 2.2 : 0.8);

  links
    .attr("stroke", e => {
      if (e.target.id === id) return incomingColor;
      if (e.source.id === id) return outgoingColor;
      return neutralColor;
    })
    .attr("stroke-opacity", e => (e.source.id === id || e.target.id === id) ? 0.72 : 0.04)
    .attr("stroke-width", e => (e.source.id === id || e.target.id === id) ? 1.7 : 1.0);
}

function clearFocus() {
  leafNodes.attr("opacity", 1).attr("stroke-width", 0.8);
  links.attr("stroke", neutralColor).attr("stroke-opacity", 0.15).attr("stroke-width", 1.05);
}

leafNodes
  .on("pointerenter", function(event, d) {
    showTooltip(event, d);
    focusNode(d);
    d3.select(this).attr("stroke-width", 2.2);
  })
  .on("pointermove", function(event, d) {
    showTooltip(event, d);
  })
  .on("pointerleave", function() {
    hideTooltip();
    clearFocus();
  });

const fieldKey = keyG.append("g").attr("transform", "translate(0, 8)");
fieldKey.append("text")
  .attr("x", 0)
  .attr("y", 0)
  .attr("fill", "#111")
  .attr("font-size", 14)
  .attr("font-weight", 700)
  .text("Field key");

const rowH = 22;
const rows = fieldKey.append("g").attr("transform", "translate(0, 18)");
fields.forEach((f, i) => {
  const row = rows.append("g").attr("transform", `translate(0, ${i * rowH})`);
  row.append("circle")
    .attr("cx", 7)
    .attr("cy", 8)
    .attr("r", 5.2)
    .attr("fill", color(f) || "#777")
    .attr("stroke", "#222")
    .attr("stroke-width", 0.5);
  row.append("text")
    .attr("x", 18)
    .attr("y", 12)
    .attr("fill", "#222")
    .attr("font-size", 13)
    .text(truncate(shortField(f), keyW - 24, 13));
});

const footerY = Math.min(plotH - 6, 18 + fields.length * rowH + 28);
const footer = keyG.append("text")
  .attr("x", 0)
  .attr("y", footerY)
  .attr("fill", "#555")
  .attr("font-size", 12.5);

footer.append("tspan").text(`${meta.node_count ?? nodes.length} nodes`);
footer.append("tspan").attr("x", 0).attr("dy", 16).text(`${meta.edge_count ?? validEdges.length} directed links`);
footer.append("tspan").attr("x", 0).attr("dy", 16).text(`${meta.isolated_node_count ?? 0} isolated`);

const bg = svg.append("rect")
  .attr("x", 0)
  .attr("y", 0)
  .attr("width", W)
  .attr("height", H)
  .attr("fill", "transparent")
  .attr("pointer-events", "all");

bg.on("pointerdown", () => {
  hideTooltip();
  clearFocus();
});

if (meta.edge_count != null && validEdges.length !== meta.edge_count) {
  console.warn(`Edge count mismatch: expected ${meta.edge_count}, rendered ${validEdges.length}.`);
}
if (meta.node_count != null && nodes.length !== meta.node_count) {
  console.warn(`Node count mismatch: expected ${meta.node_count}, found ${nodes.length}.`);
}
if ((meta.isolated_node_count ?? 0) !== 0) {
  console.warn(`Unexpected isolated nodes: ${meta.isolated_node_count}.`);
}
