const svg = d3.select(root)
  .append("svg")
  .attr("viewBox", [0, 0, width, height])
  .attr("width", width)
  .attr("height", height)
  .attr("style", "max-width:100%;height:auto;display:block;background:#fff;font-family:sans-serif;");

const W = width, H = height;
const margin = {top: 18, right: 18, bottom: 18, left: 18};
const innerW = W - margin.left - margin.right;
const innerH = H - margin.top - margin.bottom;

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

const nodes = Array.isArray(data?.nodes) ? data.nodes.map(d => ({...d})) : [];
const edges = Array.isArray(data?.edges) ? data.edges.map(d => ({...d})) : [];
if (!nodes.length || !edges.length) {
  g.append("text")
    .attr("x", innerW / 2)
    .attr("y", innerH / 2)
    .attr("text-anchor", "middle")
    .attr("fill", "#333")
    .style("font-size", "15px")
    .text("No network data available.");
  return;
}

const nodeById = new Map(nodes.map(d => [d.id, d]));
edges.forEach(e => {
  e.source = nodeById.get(e.source) || e.source;
  e.target = nodeById.get(e.target) || e.target;
});

const fields = Array.from(new Set(data.fields || nodes.map(d => d.field).filter(Boolean)));
const fieldColor = d3.scaleOrdinal()
  .domain(fields)
  .range(d3.schemeTableau10.concat(d3.schemeSet3 || []));

const tooltip = d3.select(root)
  .append("div")
  .style("position", "absolute")
  .style("pointer-events", "none")
  .style("opacity", 0)
  .style("background", "rgba(255,255,255,0.98)")
  .style("border", "1px solid #cfcfcf")
  .style("border-radius", "8px")
  .style("box-shadow", "0 4px 16px rgba(0,0,0,0.12)")
  .style("padding", "10px 12px")
  .style("max-width", "320px")
  .style("color", "#111")
  .style("font-size", "13px")
  .style("line-height", "1.35");

g.append("defs").append("marker")
  .attr("id", "arrow")
  .attr("viewBox", "0 -5 10 10")
  .attr("refX", 16)
  .attr("refY", 0)
  .attr("markerWidth", 5)
  .attr("markerHeight", 5)
  .attr("orient", "auto")
  .append("path")
  .attr("d", "M0,-5L10,0L0,5")
  .attr("fill", "#777")
  .attr("fill-opacity", 0.55);

const link = g.append("g")
  .attr("fill", "none")
  .attr("stroke-linecap", "round")
  .selectAll("path")
  .data(edges)
  .join("path")
  .attr("stroke", "#8a8a8a")
  .attr("stroke-opacity", 0.18)
  .attr("stroke-width", 1.15)
  .attr("marker-end", "url(#arrow)");

const node = g.append("g")
  .selectAll("circle")
  .data(nodes)
  .join("circle")
  .attr("r", d => 4.5 + Math.min(6, Math.sqrt((d.total_degree || 0) / 3)))
  .attr("fill", d => fieldColor(d.field) || "#777")
  .attr("stroke", "#1a1a1a")
  .attr("stroke-width", 0.7)
  .style("cursor", "grab");

const label = g.append("g")
  .selectAll("text")
  .data(nodes)
  .join("text")
  .attr("font-size", 11.5)
  .attr("fill", "#111")
  .attr("paint-order", "stroke")
  .attr("stroke", "#fff")
  .attr("stroke-width", 3)
  .attr("stroke-linejoin", "round")
  .attr("opacity", 0)
  .text(d => d.title);

const bg = g.append("rect")
  .attr("x", 0).attr("y", 0)
  .attr("width", innerW).attr("height", innerH)
  .attr("fill", "none")
  .attr("pointer-events", "all");

const simulation = d3.forceSimulation(nodes)
  .force("link", d3.forceLink(edges).id(d => d.id).distance(d => {
    const s = d.source?.total_degree || 0, t = d.target?.total_degree || 0;
    return 45 + Math.max(0, 40 - Math.min(40, (s + t) / 4));
  }).strength(0.08))
  .force("charge", d3.forceManyBody().strength(-42))
  .force("center", d3.forceCenter(innerW / 2, innerH / 2))
  .force("collide", d3.forceCollide().radius(d => 7 + Math.min(8, Math.sqrt((d.total_degree || 0) / 2))))
  .force("x", d3.forceX(innerW / 2).strength(0.02))
  .force("y", d3.forceY(innerH / 2).strength(0.02));

function connectedIds(d) {
  const ids = new Set([d.id]);
  for (const e of edges) {
    const s = e.source.id || e.source, t = e.target.id || e.target;
    if (s === d.id) ids.add(t);
    if (t === d.id) ids.add(s);
  }
  return ids;
}

function showTooltip(event, d) {
  const inIds = d.neighbors?.incoming_ids || [];
  const outIds = d.neighbors?.outgoing_ids || [];
  const inTitles = d.neighbors?.incoming_titles || [];
  const outTitles = d.neighbors?.outgoing_titles || [];
  const inFields = d.neighbors?.incoming_fields || [];
  const outFields = d.neighbors?.outgoing_fields || [];
  const inSub = d.neighbors?.incoming_subfields || [];
  const outSub = d.neighbors?.outgoing_subfields || [];
  const inYears = d.neighbors?.incoming_years || [];
  const outYears = d.neighbors?.outgoing_years || [];

  const mkList = (titles, ids, fieldsArr, subArr, yearsArr) => {
    if (!titles.length) return "None";
    return titles.slice(0, 5).map((t, i) => {
      const meta = [yearsArr[i], fieldsArr[i], subArr[i]].filter(Boolean).join(" · ");
      return `${t}${meta ? ` (${meta})` : ""}`;
    }).join("<br>");
  };

  tooltip
    .style("opacity", 1)
    .html(`
      <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${d.title ?? "(untitled)"}</div>
      <div><b>Year:</b> ${d.year ?? "NA"} &nbsp; <b>Field:</b> ${d.field ?? "NA"}<br>
      <b>Subfield:</b> ${d.subfield ?? "NA"}<br>
      <b>Total degree:</b> ${d.total_degree ?? "NA"} (in ${d.in_degree ?? "NA"}, out ${d.out_degree ?? "NA"})</div>
      <div style="margin-top:7px;"><b>Incoming neighbors</b><br>${mkList(inTitles, inIds, inFields, inSub, inYears)}</div>
      <div style="margin-top:7px;"><b>Outgoing neighbors</b><br>${mkList(outTitles, outIds, outFields, outSub, outYears)}</div>
    `);

  const [mx, my] = d3.pointer(event, root);
  const pad = 12;
  const box = tooltip.node().getBoundingClientRect();
  const left = Math.min(W - box.width - pad, Math.max(pad, mx + 14));
  const top = Math.min(H - box.height - pad, Math.max(pad, my + 14));
  tooltip.style("left", `${left}px`).style("top", `${top}px`);
}

function hideTooltip() {
  tooltip.style("opacity", 0);
}

function updateFocus(d) {
  const ids = connectedIds(d);
  node.attr("opacity", n => ids.has(n.id) ? 1 : 0.12)
      .attr("stroke-width", n => n.id === d.id ? 2.2 : 0.7);
  link.attr("stroke-opacity", l => {
    const s = l.source.id || l.source, t = l.target.id || l.target;
    return (s === d.id || t === d.id) ? 0.65 : 0.05;
  });
  label.attr("opacity", n => n.id === d.id ? 1 : 0);
}

function clearFocus() {
  node.attr("opacity", 1).attr("stroke-width", 0.7);
  link.attr("stroke-opacity", 0.18);
  label.attr("opacity", 0);
}

node
  .on("pointerenter", function(event, d) {
    d3.select(this).attr("stroke-width", 2.2);
    showTooltip(event, d);
    updateFocus(d);
  })
  .on("pointermove", function(event, d) {
    showTooltip(event, d);
  })
  .on("pointerleave", function(event, d) {
    d3.select(this).attr("stroke-width", 0.7);
    hideTooltip();
    clearFocus();
  })
  .call(d3.drag()
    .on("start", (event, d) => {
      if (!event.active) simulation.alphaTarget(0.25).restart();
      d.fx = d.x; d.fy = d.y;
      d3.select(event.sourceEvent.target).style("cursor", "grabbing");
    })
    .on("drag", (event, d) => {
      d.fx = Math.max(0, Math.min(innerW, event.x));
      d.fy = Math.max(0, Math.min(innerH, event.y));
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
    const sr = (s.r || (4.5 + Math.min(6, Math.sqrt((s.total_degree || 0) / 3))));
    const tr = (t.r || (4.5 + Math.min(6, Math.sqrt((t.total_degree || 0) / 3))));
    const x1 = s.x + ux * (sr + 1.5), y1 = s.y + uy * (sr + 1.5);
    const x2 = t.x - ux * (tr + 4.5), y2 = t.y - uy * (tr + 4.5);
    return `M${x1},${y1}L${x2},${y2}`;
  });
  node.attr("cx", d => d.x).attr("cy", d => d.y);
  label
    .attr("x", d => d.x + 8)
    .attr("y", d => d.y - 8);
});

// Legend
const legend = g.append("g").attr("transform", `translate(10,10)`);
legend.append("rect")
  .attr("x", 0).attr("y", 0)
  .attr("width", 220)
  .attr("height", Math.min(18 + fields.length * 18, innerH - 20))
  .attr("rx", 10)
  .attr("fill", "rgba(255,255,255,0.92)")
  .attr("stroke", "#d7d7d7");

legend.append("text")
  .attr("x", 12)
  .attr("y", 18)
  .attr("fill", "#111")
  .attr("font-size", 13)
  .attr("font-weight", 700)
  .text("Field");

const leg = legend.append("g").attr("transform", "translate(12, 30)");
fields.slice(0, 10).forEach((f, i) => {
  const row = leg.append("g").attr("transform", `translate(0, ${i * 18})`);
  row.append("circle").attr("r", 5).attr("cx", 6).attr("cy", 6).attr("fill", fieldColor(f));
  row.append("text")
    .attr("x", 16).attr("y", 10)
    .attr("font-size", 12.5)
    .attr("fill", "#222")
    .text(f);
});

// Footer note
g.append("text")
  .attr("x", innerW - 8)
  .attr("y", innerH - 8)
  .attr("text-anchor", "end")
  .attr("fill", "#555")
  .attr("font-size", 12)
  .text(`Top-60 internal citation network · ${data.meta?.edge_count ?? edges.length} directed links`);

svg.on("pointerdown", () => {
  hideTooltip();
  clearFocus();
});
