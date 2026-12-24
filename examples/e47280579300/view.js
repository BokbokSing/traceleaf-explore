{
  const container = d3.select(root);
  container.selectAll("*").remove();

  const W = width, H = height;
  const margin = { top: 10, right: 10, bottom: 10, left: 10 };
  const innerW = W - margin.left - margin.right;
  const innerH = H - margin.top - margin.bottom;

  const svg = container.append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", W)
    .attr("height", H)
    .style("display", "block")
    .style("background", "white")
    .style("font-family", "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const tooltip = container.append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("z-index", 10)
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid rgba(0,0,0,0.18)")
    .style("border-radius", "6px")
    .style("padding", "8px 10px")
    .style("font-size", "13px")
    .style("line-height", "1.35")
    .style("color", "#111")
    .style("box-shadow", "0 2px 10px rgba(0,0,0,0.10)");

  const fmtInt = d3.format(",");
  const fmtPct = d3.format(".1%");

  if (!data || !data.root || !Array.isArray(data.root.children)) {
    g.append("text")
      .attr("x", innerW / 2)
      .attr("y", innerH / 2)
      .attr("text-anchor", "middle")
      .attr("fill", "#444")
      .style("font-size", "15px")
      .text("No hierarchy data available.");
    return svg.node();
  }

  const rootData = data.root;

  // Use only leaf counts for layout, while preserving the field -> subfield hierarchy.
  const hierarchy = d3.hierarchy(rootData)
    .sum(d => (d && !d.children && typeof d.count === "number") ? d.count : 0)
    .sort((a, b) => b.value - a.value);

  d3.treemap()
    .size([innerW, innerH])
    .tile(d3.treemapSquarify)
    .paddingOuter(2)
    .paddingInner(2)
    .paddingTop(d => d.depth === 1 ? 18 : 3)
    .round(true)(hierarchy);

  const fieldNames = (hierarchy.children || []).map(d => d.data.field || d.data.label || "");
  const palette = [
    "#4e79a7", "#f28e2b", "#59a14f", "#e15759", "#76b7b2",
    "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ab",
    "#1f77b4", "#2ca02c", "#d62728", "#9467bd", "#17becf"
  ];
  const color = d3.scaleOrdinal(fieldNames, palette);

  const mix = (a, b, t) => d3.interpolateRgb(a, b)(t);
  function fillFor(d) {
    const field = d.depth === 1 ? d.data.field : d.parent?.data.field;
    const base = d3.color(color(field) || "#4e79a7");
    const hex = base ? base.formatHex() : "#4e79a7";
    return d.depth === 1 ? mix("#ffffff", hex, 0.82) : mix("#ffffff", hex, 0.64);
  }
  function strokeFor(d) {
    const field = d.depth === 1 ? d.data.field : d.parent?.data.field;
    const base = d3.color(color(field) || "#4e79a7");
    return base ? base.darker(0.35).formatHex() : "#355c8a";
  }

  function fits(textSel, txt, maxWidth) {
    textSel.text(txt);
    const node = textSel.node();
    return node && node.getComputedTextLength() <= maxWidth;
  }

  function truncateToFit(textSel, txt, maxWidth) {
    const node = textSel.node();
    if (!node) return;
    textSel.text(txt);
    if (node.getComputedTextLength() <= maxWidth) return;
    let s = String(txt);
    while (s.length > 1) {
      s = s.slice(0, -1);
      textSel.text(s + "…");
      if (node.getComputedTextLength() <= maxWidth) return;
    }
    textSel.text("…");
  }

  const nodes = hierarchy.descendants().filter(d => d.depth > 0);

  const cell = g.append("g");

  const node = cell.selectAll("g.node")
    .data(nodes)
    .join("g")
    .attr("class", "node")
    .attr("transform", d => `translate(${d.x0},${d.y0})`);

  node.append("rect")
    .attr("width", d => Math.max(0, d.x1 - d.x0))
    .attr("height", d => Math.max(0, d.y1 - d.y0))
    .attr("fill", d => fillFor(d))
    .attr("stroke", d => strokeFor(d))
    .attr("stroke-width", d => d.depth === 1 ? 1.1 : 0.8)
    .attr("vector-effect", "non-scaling-stroke");

  // Label only rectangles that have enough room.
  node.each(function(d) {
    const w = d.x1 - d.x0, h = d.y1 - d.y0;
    const area = w * h;
    const text = d3.select(this).append("text")
      .attr("x", 5)
      .attr("y", 14)
      .attr("fill", "#111")
      .style("font-size", "13px")
      .style("font-weight", d.depth === 1 ? 600 : 500)
      .style("paint-order", "stroke")
      .style("stroke", "rgba(255,255,255,0.75)")
      .style("stroke-width", "3px")
      .style("stroke-linejoin", "round");

    if (d.depth === 1) {
      if (w < 45 || h < 18) { text.remove(); return; }
      truncateToFit(text, d.data.label || d.data.field || "", Math.max(0, w - 10));
    } else {
      if (w < 54 || h < 18 || area < 1500) { text.remove(); return; }
      truncateToFit(text, d.data.label || d.data.subfield || "", Math.max(0, w - 10));
    }
  });

  function tooltipHTML(d) {
    const field = d.depth === 1 ? (d.data.field || d.data.label || "—") : (d.parent?.data.field || d.parent?.data.label || "—");
    const subfield = d.depth === 1 ? "All subfields" : (d.data.subfield || d.data.label || "—");
    const count = d.depth === 1 ? (d.value || 0) : (d.data.count || d.value || 0);
    const share300 = d.data.share_of_300 != null ? d.data.share_of_300 : (count / 300);
    const parentShare = d.depth === 2 && d.data.parent_share != null ? d.data.parent_share : null;

    return `
      <div style="font-weight:600; margin-bottom:4px;">${String(field)}</div>
      <div><span style="color:#555;">Subfield:</span> ${String(subfield)}</div>
      <div><span style="color:#555;">Count:</span> ${fmtInt(count)}</div>
      <div><span style="color:#555;">Share of 300:</span> ${fmtPct(share300)}</div>
      ${parentShare != null ? `<div><span style="color:#555;">Share of field:</span> ${fmtPct(parentShare)}</div>` : ""}
    `;
  }

  function moveTooltip(event) {
    const [mx, my] = d3.pointer(event, root);
    const tt = tooltip.node().getBoundingClientRect();
    const left = Math.min(W - tt.width - 8, Math.max(8, mx + 14));
    const top = Math.min(H - tt.height - 8, Math.max(8, my + 14));
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  }

  function showTooltip(event, d) {
    tooltip.html(tooltipHTML(d)).style("opacity", 1);
    moveTooltip(event);
  }

  function hideTooltip() {
    tooltip.style("opacity", 0);
  }

  node.style("cursor", "default")
    .on("pointerenter", function(event, d) {
      d3.select(this).select("rect")
        .attr("stroke", "#111")
        .attr("stroke-width", 1.8);
      showTooltip(event, d);
    })
    .on("pointermove", function(event, d) {
      showTooltip(event, d);
    })
    .on("pointerleave", function(event, d) {
      d3.select(this).select("rect")
        .attr("stroke", strokeFor(d))
        .attr("stroke-width", d.depth === 1 ? 1.1 : 0.8);
      hideTooltip();
    });

  // Boundary of the full plotting region.
  g.append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", innerW)
    .attr("height", innerH)
    .attr("fill", "none")
    .attr("stroke", "rgba(0,0,0,0.18)")
    .attr("stroke-width", 1);

  return svg.node();
}
