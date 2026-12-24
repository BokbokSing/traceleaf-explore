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

const margin = { top: 18, right: 18, bottom: 18, left: 18 };
const keyW = Math.max(160, Math.min(220, Math.round(W * 0.22)));
const gap = 16;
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
    "Library and Information Sciences": "Library & Info",
    "History and Philosophy of Science": "Hist/Phil Sci",
    "Demography": "Demography"
  };
  return map[f] || (String(f).length > 18 ? String(f).replace(/\b(\w)\w+/g, "$1.").replace(/,\s*/g, ", ") : String(f));
}

const nodeById = new Map(nodes.map(d => [d.id, d]));
const validEdges = edges
  .map(e => ({ ...e, source: nodeById.get(e.source), target: nodeById.get(e.target) }))
  .filter(e => e.source && e.target);

const nodeIds = new Set(nodes.map(d => d.id));
const badEdges = validEdges.some(e => !nodeIds.has(e.source.id) || !nodeIds.has(e.target.id));
const isolatedCount = meta.isolated_node_count ?? nodes.filter(d => !(d.in_degree || 0) && !(d.out_degree || 0)).length;

const fields = Array.isArray(data?.fields) && data.fields.length ? data.fields.slice() : Array.from(new Set(nodes.map(d => d.field).filter(Boolean)));
const fieldIndex = new Map(fields.map((f, i) => [f, i]));
const sortedNodes = nodes.slice().sort((a, b) => {
  const fa = fieldIndex.has(a.field) ? fieldIndex.get(a.field) : 1e9;
  const fb = fieldIndex.has(b.field) ? fieldIndex.get(b.field) : 1e9;
  return d3.ascending(fa, fb) || d3.descending((a.subfield_group ?? 0), (b.subfield_group ?? 0)) ||
    d3.descending((a.total_degree ?? 0), (b.total_degree ?? 0)) ||
    d3.ascending(String(a.id), String(b.id));
});

const color = d3.scaleOrdinal()
  .domain(fields)
  .range((d3.schemeTableau10 || []).concat(d3.schemeSet3 || []).slice(0, Math.max(3, fields.length)));

const hierarchyData = {
  name: "root",
  children: d3.group(sortedNodes, d => d.field, d => d.subfield).map(([field, subMap]) => ({
    name: field,
    children: Array.from(subMap, ([subfield, arr]) => ({
      name: subfield,
      children: arr.map(d => ({ ...d, name: d.title || d.id }))
    }))
  }))
};

const rootH = d3.hierarchy(hierarchyData);
const cluster = d3.cluster().size([2 * Math.PI, Math.min(plotW, plotH) * 0.42]);
const tree = cluster(rootH);

const leaves = tree.leaves();
const leafById = new Map(leaves.map(l => [l.data.id, l]));

const radius = Math.min(plotW, plotH) * 0.42;
const cx = plotW / 2, cy = plotH / 2 + 4;
const innerRadius = radius - 18;

const linkPath = d3.lineRadial()
  .curve(d3.curveBundle.beta(0.86))
  .radius(d => d.y)
  .angle(d => d.x);

function radialPoint(x, y) {
  return [Math.cos(x - Math.PI / 2) * y, Math.sin(x - Math.PI / 2) * y];
}

function pathToLink(sourceNode, targetNode) {
  const sp = sourceNode.path(targetNode);
  return linkPath(sp);
}

const allLinkG = graph.append("g").attr("transform", `translate(${cx},${cy})`);
const allLinks = allLinkG.append("g")
  .attr("fill", "none")
  .attr("stroke-linecap", "round")
  .attr("stroke-opacity", 0.16)
  .selectAll("path")
  .data(validEdges)
  .join("path")
  .attr("d", d => pathToLink(leafById.get(d.source.id), leafById.get(d.target.id)))
  .attr("stroke", "#8a8a8a")
  .attr("stroke-width", 1.05);

const nodeG = allLinkG.append("g");

const leafNodes = nodeG.selectAll("circle")
  .data(leaves)
  .join("circle")
  .attr("r", 3.8)
  .attr("fill", d => color(d.data.field) || "#777")
  .attr("stroke", "#111")
  .attr("stroke-width", 0.8)
  .attr("transform", d => `rotate(${(d.x * 180 / Math.PI) - 90}) translate(${d.y},0)`)
  .style("cursor", "default");

const ring = allLinkG.append("circle")
  .attr("r", innerRadius)
  .attr("fill", "none")
  .attr("stroke", "#ddd")
  .attr("stroke-width", 0.7)
  .attr("pointer-events", "none");

const labelG = allLinkG.append("g").attr("pointer-events", "none");

function isRightSide(d) {
  return d.x < Math.PI;
}
function labelAnchor(d) {
  return isRightSide(d) ? "start" : "end";
}
function labelDx(d) {
  return isRightSide(d) ? 8 : -8;
}
function labelRotation(d) {
  const a = (d.x * 180 / Math.PI) - 90;
  return isRightSide(d) ? a : a + 180;
}

const fieldSet = new Set();
labelG.selectAll("text")
  .data(tree.descendants().filter(d => d.depth > 0 && d.depth < 3))
  .join("text")
  .attr("transform", d => {
    const p = radialPoint(d.x, d.y);
    return `translate(${p[0]},${p[1]}) rotate(${labelRotation(d)})`;
  })
  .attr("dx", d => labelDx(d))
  .attr("dy", "0.32em")
  .attr("text-anchor", d => labelAnchor(d))
  .attr("fill", d => d.depth === 1 ? "#1a1a1a" : "#444")
  .attr("font-size", d => d.depth === 1 ? 13.5 : 12.5)
  .attr("font-weight", d => d.depth === 1 ? 700 : 500)
  .text(d => {
    if (d.depth === 1) {
      fieldSet.add(d.data.name);
      return truncate(shortField(d.data.name), 90, 13.5);
    }
    return truncate(shortField(d.data.name), 88, 12.5);
  });

const hiddenLabels = allLinkG.append("g").attr("pointer-events", "none");
hiddenLabels.selectAll("text")
  .data(leaves)
  .join("text")
  .attr("transform", d => `rotate(${(d.x * 180 / Math.PI) - 90}) translate(${d.y + 10},0) ${d.x < Math.PI ? "" : "rotate(180)"}`)
  .attr("dy", "0.32em")
  .attr("text-anchor", d => d.x < Math.PI ? "start" : "end")
  .attr("fill", "#222")
  .attr("font-size", 11.5)
  .text("");

const incomingColor = "#1aa6a6";
const outgoingColor = "#e67e22";

const incomingByTarget = d3.group(validEdges, d => d.target.id);
const outgoingBySource = d3.group(validEdges, d => d.source.id);

function setFocus(d) {
  const inIds = new Set((incomingByTarget.get(d.data.id) || []).map(e => `${e.source.id}→${e.target.id}`));
  const outIds = new Set((outgoingBySource.get(d.data.id) || []).map(e => `${e.source.id}→${e.target.id}`));

  leafNodes.attr("opacity", n => n.data.id === d.data.id ? 1 : ((inIds.size || outIds.size) && (n.data.id === d.data.id) ? 1 : 0.18))
    .attr("stroke-width", n => n.data.id === d.data.id ? 2 : 0.8);

  allLinks
    .attr("stroke-opacity", e => {
      const id = `${e.source.id}→${e.target.id}`;
      return (id === `${d.data.id}→${d.data.id}`) ? 0.9 : (e.source.id === d.data.id || e.target.id === d.data.id ? 0.72 : 0.04);
    })
    .attr("stroke", e => {
      if (e.target.id === d.data.id) return incomingColor;
      if (e.source.id === d.data.id) return outgoingColor;
      return "#9b9b9b";
    })
    .attr("stroke-width", e => (e.target.id === d.data.id || e.source.id === d.data.id) ? 1.7 : 1.0);
}

function clearFocus() {
  leafNodes.attr("opacity", 1).attr("stroke-width", 0.8);
  allLinks.attr("stroke", "#8a8a8a").attr("stroke-opacity", 0.16).attr("stroke-width", 1.05);
}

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

leafNodes
  .on("pointerenter", function(event, d) {
    showTooltip(event, d);
    setFocus(d);
    d3.select(this).attr("stroke-width", 2.2);
  })
  .on("pointermove", function(event, d) {
    showTooltip(event, d);
  })
  .on("pointerleave", function() {
    hideTooltip();
    clearFocus();
  });

const centerLabel = allLinkG.append("text")
  .attr("text-anchor", "middle")
  .attr("y", 4)
  .attr("fill", "#444")
  .attr("font-size", 12.5)
  .text("");

if (badEdges) {
  console.warn("Some edges reference nodes outside the retained set.");
}
if (meta.edge_count != null && validEdges.length !== meta.edge_count) {
  console.warn(`Edge count mismatch: expected ${meta.edge_count}, rendered ${validEdges.length}.`);
}
if (meta.node_count != null && nodes.length !== meta.node_count) {
  console.warn(`Node count mismatch: expected ${meta.node_count}, found ${nodes.length}.`);
}
if (isolatedCount !== 0) {
  console.warn(`Unexpected isolated nodes: ${isolatedCount}.`);
}

const key = keyG.append("g").attr("transform", "translate(0, 8)");
key.append("text")
  .attr("x", 0)
  .attr("y", 0)
  .attr("fill", "#111")
  .attr("font-size", 14)
  .attr("font-weight", 700)
  .text("Field key");

const rowH = 22;
const keyRows = key.append("g").attr("transform", "translate(0, 18)");
fields.forEach((f, i) => {
  const row = keyRows.append("g").attr("transform", `translate(0, ${i * rowH})`);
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
const footer = key.append("text")
  .attr("x", 0)
  .attr("y", footerY)
  .attr("fill", "#555")
  .attr("font-size", 12.5);

footer.append("tspan").text(`${meta.node_count ?? nodes.length} nodes`);
footer.append("tspan").attr("x", 0).attr("dy", 16).text(`${meta.edge_count ?? validEdges.length} directed links`);
footer.append("tspan").attr("x", 0).attr("dy", 16).text(`${meta.isolated_node_count ?? isolatedCount} isolated`);

svg.on("pointerdown", () => {
  hideTooltip();
  clearFocus();
});
