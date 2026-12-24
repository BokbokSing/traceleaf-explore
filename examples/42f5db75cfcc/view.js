const svg = d3.select(root)
  .append("svg")
  .attr("viewBox", `0 0 ${width} ${height}`)
  .attr("width", width)
  .attr("height", height)
  .attr("style", "max-width:100%;height:auto;display:block;background:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;");

const W = width, H = height;
const nodes = Array.isArray(data?.nodes) ? data.nodes.map(d => ({ ...d })) : [];
const edges = Array.isArray(data?.edges) ? data.edges.map(d => ({ ...d })) : [];
const fields = Array.isArray(data?.fields) ? data.fields.slice() : Array.from(new Set(nodes.map(d => d.field).filter(Boolean)));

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
const keyW = Math.max(180, Math.min(250, Math.round(W * 0.25)));
const gap = 18;
const graphW = W - margin.left - margin.right - keyW - gap;
const graphH = H - margin.top - margin.bottom;

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
const gg = g.append("g");
const kg = g.append("g").attr("transform", `translate(${graphW + gap},0)`);

const nodeById = new Map(nodes.map(d => [d.id, d]));
edges.forEach(e => {
  e.source = nodeById.get(e.source) || e.source;
  e.target = nodeById.get(e.target) || e.target;
});

const palette = d3.scaleOrdinal()
  .domain(fields)
  .range((d3.schemeTableau10 || []).concat(d3.schemeSet3 || []).slice(0, Math.max(fields.length, 3)));

const shortField = f => {
  if (!f) return "NA";
  const parts = String(f).split(/[\s,&/()-]+/).filter(Boolean);
  if (parts.length <= 1) return f;
  const cand = parts.map(p => p[0]).join("").toUpperCase();
  return cand.length <= 6 ? cand : f.replace(/[^A-Za-z]/g, "").slice(0, 6).toUpperCase();
};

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
  .style("line-height", "1.3")
  .style("max-width", "320px");

function textWidth(selection, text, size = 13) {
  const tmp = svg.append("text")
    .attr("x", -9999)
    .attr("y", -9999)
    .attr("font-size", size)
    .style("font-family", "system-ui,-apple-system,Segoe UI,Roboto,sans-serif")
    .text(text);
  const w = tmp.node().getComputedTextLength();
  tmp.remove();
  return w;
}

function truncate(text, maxPx, size = 13) {
  const s = text == null ? "" : String(text);
  if (textWidth(svg, s, size) <= maxPx) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const t = s.slice(0, mid) + "…";
    if (textWidth(svg, t, size) <= maxPx) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, Math.max(0, lo)) + "…";
}

gg.append("defs").append("marker")
  .attr("id", "arrowhead")
  .attr("viewBox", "0 -5 10 10")
  .attr("refX", 15)
  .attr("refY", 0)
  .attr("markerWidth", 5.5)
  .attr("markerHeight", 5.5)
  .attr("orient", "auto")
  .append("path")
  .attr("d", "M0,-5L10,0L0,5")
  .attr("fill", "#666")
  .attr("fill-opacity", 0.55);

const bg = gg.append("rect")
  .attr("x", 0).attr("y", 0)
  .attr("width", graphW).attr("height", graphH)
  .attr("fill", "#fff")
  .attr("pointer-events", "all");

const link = gg.append("g")
  .attr("fill", "none")
  .attr("stroke-linecap", "round")
  .selectAll("path")
  .data(edges)
  .join("path")
  .attr("stroke", "#8a8a8a")
  .attr("stroke-opacity", 0.16)
  .attr("stroke-width", 1.1)
  .attr("marker-end", "url(#arrowhead)");

const node = gg.append("g")
  .selectAll("circle")
  .data(nodes)
  .join("circle")
  .attr("r", d => 4.6 + Math.min(7.5, Math.sqrt((d.total_degree || 0) / 2.2)))
  .attr("fill", d => palette(d.field) || "#777")
  .attr("stroke", "#161616")
  .attr("stroke-width", 0.75)
  .style("cursor", "grab");

const simulation = d3.forceSimulation(nodes)
  .force("link", d3.forceLink(edges).id(d => d.id).distance(d => {
    const s = d.source?.total_degree || 0, t = d.target?.total_degree || 0;
    return 42 + Math.max(0, 36 - Math.min(36, (s + t) / 5));
  }).strength(0.08))
  .force("charge", d3.forceManyBody().strength(-48))
  .force("center", d3.forceCenter(graphW / 2, graphH / 2))
  .force("collide", d3.forceCollide().radius(d => 7 + Math.min(10, Math.sqrt((d.total_degree || 0) / 1.8))))
  .force("x", d3.forceX(graphW / 2).strength(0.02))
  .force("y", d3.forceY(graphH / 2).strength(0.02));

function connectedIds(d) {
  const s = new Set([d.id]);
  for (const e of edges) {
    const a = e.source.id || e.source, b = e.target.id || e.target;
    if (a === d.id) s.add(b);
    if (b === d.id) s.add(a);
  }
  return s;
}

function showTooltip(event, d) {
  tooltip
    .style("opacity", 1)
    .html(`
      <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${(d.title ?? "(untitled)")}</div>
      <div><b>Year:</b> ${d.year ?? "NA"} &nbsp; <b>Field:</b> ${d.field ?? "NA"}<br>
      <b>In:</b> ${d.in_degree ?? "NA"} &nbsp; <b>Out:</b> ${d.out_degree ?? "NA"}</div>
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
  const ids = connectedIds(d);
  node.attr("opacity", n => ids.has(n.id) ? 1 : 0.12)
      .attr("stroke-width", n => n.id === d.id ? 2.2 : 0.75);
  link.attr("stroke-opacity", l => {
    const s = l.source.id || l.source, t = l.target.id || l.target;
    return (s === d.id || t === d.id) ? 0.68 : 0.05;
  });
}

function clearFocus() {
  node.attr("opacity", 1).attr("stroke-width", 0.75);
  link.attr("stroke-opacity", 0.16);
}

node
  .on("pointerenter", function(event, d) {
    d3.select(this).attr("stroke-width", 2.2);
    showTooltip(event, d);
    focusNode(d);
  })
  .on("pointermove", function(event, d) {
    showTooltip(event, d);
  })
  .on("pointerleave", function() {
    hideTooltip();
    clearFocus();
  })
  .call(d3.drag()
    .on("start", (event, d) => {
      if (!event.active) simulation.alphaTarget(0.22).restart();
      d.fx = d.x; d.fy = d.y;
      d3.select(event.sourceEvent.target).style("cursor", "grabbing");
    })
    .on("drag", (event, d) => {
      d.fx = Math.max(0, Math.min(graphW, event.x));
      d.fy = Math.max(0, Math.min(graphH, event.y));
    })
    .on("end", (event, d) => {
      if (!event.active) simulation.alphaTarget(0);
      d.fx = null; d.fy = null;
      d3.select(event.sourceEvent.target).style("cursor", "grab");
    }));

simulation.on("tick", () => {
  link.attr("d", d => {
    const s = d.source, t = d.target;
    const dx = t.x - s.x, dy = t.y - s.y;
    const dr = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / dr, uy = dy / dr;
    const sr = 4.6 + Math.min(7.5, Math.sqrt((s.total_degree || 0) / 2.2));
    const tr = 4.6 + Math.min(7.5, Math.sqrt((t.total_degree || 0) / 2.2));
    const x1 = s.x + ux * (sr + 1.5), y1 = s.y + uy * (sr + 1.5);
    const x2 = t.x - ux * (tr + 4.5), y2 = t.y - uy * (tr + 4.5);
    return `M${x1},${y1}L${x2},${y2}`;
  });
  node.attr("cx", d => d.x).attr("cy", d => d.y);
});

// Right-side key, no border, abbreviated labels
const key = kg.append("g").attr("transform", "translate(0, 8)");
key.append("text")
  .attr("x", 0)
  .attr("y", 0)
  .attr("fill", "#111")
  .attr("font-size", 14)
  .attr("font-weight", 700)
  .text("Field key");

const keyItems = key.append("g").attr("transform", "translate(0, 20)");
const rowH = 22;
fields.forEach((f, i) => {
  const row = keyItems.append("g").attr("transform", `translate(0, ${i * rowH})`);
  row.append("circle")
    .attr("cx", 7)
    .attr("cy", 8)
    .attr("r", 5.2)
    .attr("fill", palette(f) || "#777")
    .attr("stroke", "#222")
    .attr("stroke-width", 0.5);
  row.append("text")
    .attr("x", 18)
    .attr("y", 12)
    .attr("fill", "#222")
    .attr("font-size", 13)
    .text(truncate(shortField(f), keyW - 24, 13));
});

const meta = data.meta || {};
const footer = kg.append("text")
  .attr("x", 0)
  .attr("y", Math.min(graphH - 6, 18 + fields.length * rowH + 28))
  .attr("fill", "#555")
  .attr("font-size", 12.5);

footer.append("tspan").text(`${meta.node_count ?? nodes.length} nodes`);
footer.append("tspan").attr("x", 0).attr("dy", 16).text(`${meta.edge_count ?? edges.length} directed links`);
footer.append("tspan").attr("x", 0).attr("dy", 16).text(`${meta.isolated_node_count ?? 0} isolated`);

svg.on("pointerdown", () => {
  hideTooltip();
  clearFocus();
});
