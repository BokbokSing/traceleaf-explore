{
  root.innerHTML = "";
  const W = width, H = height;
  const records = Array.isArray(data?.records) ? data.records.slice() : [];
  const assoc = data?.association || {};
  const exceptions = data?.exceptions || {};
  const tieGroups = data?.tie_groups || {};
  const n = records.length;

  const svg = d3.select(root).append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", W)
    .attr("height", H)
    .attr("style", "max-width:100%;height:auto;display:block;background:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;");

  const margin = { top: 18, right: 20, bottom: 88, left: 58 };
  const plotW = 570;
  const plotH = 340;
  const plot = { x: margin.left, y: margin.top, w: plotW, h: plotH };
  const side = { x: 650, y: 18, w: 230, h: 340 };
  const footer = { x: 58, y: 370, w: 822, h: 132 };

  const xKey = "team_size", yKey = "category_count";
  const xVals = records.map(d => +d[xKey]).filter(Number.isFinite);
  const yVals = records.map(d => +d[yKey]).filter(Number.isFinite);
  const xMin = d3.min(xVals) ?? 0, xMax = d3.max(xVals) ?? 1;
  const yMin = d3.min(yVals) ?? 0, yMax = d3.max(yVals) ?? 1;

  const x = d3.scaleLinear()
    .domain([Math.max(0, xMin - 0.5), xMax + 0.5]).nice()
    .range([plot.x, plot.x + plot.w]);
  const y = d3.scaleLinear()
    .domain([Math.max(0, yMin - 0.5), Math.max(yMax + 0.5, 5)]).nice()
    .range([plot.y + plot.h, plot.y]);

  const cats = [...new Set(yVals)].sort((a, b) => a - b);
  const color = d3.scaleOrdinal(cats, ["#4E79A7", "#59A14F", "#F28E2B", "#E15759", "#B07AA1", "#76B7B2"]);

  const defs = svg.append("defs");
  defs.append("clipPath").attr("id", "clip-plot")
    .append("rect").attr("x", plot.x).attr("y", plot.y).attr("width", plot.w).attr("height", plot.h);

  defs.append("filter").attr("id", "softShadow").attr("x", "-20%").attr("y", "-20%").attr("width", "140%").attr("height", "140%")
    .append("feDropShadow").attr("dx", 0).attr("dy", 1).attr("stdDeviation", 0.9).attr("flood-color", "#000").attr("flood-opacity", 0.12);

  const g = svg.append("g");

  // Background frame
  g.append("rect")
    .attr("x", plot.x).attr("y", plot.y)
    .attr("width", plot.w).attr("height", plot.h)
    .attr("fill", "#fff").attr("stroke", "#e5e7eb");

  // Axes
  const gx = g.append("g").attr("transform", `translate(0,${plot.y + plot.h})`);
  gx.call(d3.axisBottom(x).ticks(6).tickSizeOuter(0))
    .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", "#222"))
    .call(sel => sel.selectAll("line").attr("stroke", "#ddd"))
    .call(sel => sel.selectAll("path").attr("stroke", "#888"));

  const gy = g.append("g").attr("transform", `translate(${plot.x},0)`);
  gy.call(d3.axisLeft(y).ticks(6).tickSize(-plot.w).tickSizeOuter(0))
    .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", "#222"))
    .call(sel => sel.selectAll("line").attr("stroke", "#efefef"))
    .call(sel => sel.selectAll("path").attr("stroke", "#888"));

  g.append("text")
    .attr("x", plot.x + plot.w / 2).attr("y", H - 18)
    .attr("text-anchor", "middle")
    .attr("font-size", 14).attr("fill", "#222")
    .text("Team size (authors)");

  g.append("text")
    .attr("transform", `translate(18,${plot.y + plot.h / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", 14).attr("fill", "#222")
    .text("Subject categories");

  // Trend line guide
  const valid = records.filter(d => Number.isFinite(+d[xKey]) && Number.isFinite(+d[yKey]));
  if (valid.length > 1) {
    const mx = d3.mean(valid, d => +d[xKey]);
    const my = d3.mean(valid, d => +d[yKey]);
    const cov = d3.sum(valid, d => (+d[xKey] - mx) * (+d[yKey] - my));
    const varx = d3.sum(valid, d => (+d[xKey] - mx) ** 2) || 1;
    const b = cov / varx;
    const a = my - b * mx;
    const trend = [x.domain()[0], x.domain()[1]].map(xx => ({ x: xx, y: a + b * xx }));
    g.append("path")
      .datum(trend)
      .attr("clip-path", "url(#clip-plot)")
      .attr("fill", "none")
      .attr("stroke", "#8b8b8b")
      .attr("stroke-width", 1.5)
      .attr("stroke-dasharray", "4 3")
      .attr("d", d3.line().x(d => x(d.x)).y(d => y(d.y)));
  }

  // Deterministic micro-jitter to separate repeated values
  function jitter(v, key, magnitude) {
    const arr = key === "x" ? xVals : yVals;
    const count = arr.filter(d => d === v).length;
    if (count <= 1) return 0;
    const idx = records.findIndex(d => +d[key === "x" ? xKey : yKey] === v);
    const step = (idx % count) - (count - 1) / 2;
    return step * magnitude;
  }

  const xj = d => (d.team_size_j ?? (+d[xKey] + jitter(+d[xKey], "x", 0.08)));
  const yj = d => (d.category_count_j ?? (+d[yKey] + jitter(+d[yKey], "y", 0.08)));

  const tooltip = d3.select(root).append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid #cfd6df")
    .style("border-radius", "8px")
    .style("padding", "8px 10px")
    .style("box-shadow", "0 2px 12px rgba(0,0,0,0.12)")
    .style("font", "13px system-ui, sans-serif")
    .style("color", "#111")
    .style("max-width", "290px");

  let pinned = null;
  const pointsG = g.append("g").attr("clip-path", "url(#clip-plot)");

  const points = pointsG.selectAll("circle")
    .data(records)
    .join("circle")
    .attr("cx", d => x(xj(d)))
    .attr("cy", d => y(yj(d)))
    .attr("r", 6.2)
    .attr("fill", d => color(+d.category_count))
    .attr("stroke", "#243042")
    .attr("stroke-width", 0.9)
    .attr("fill-opacity", 0.9)
    .attr("filter", "url(#softShadow)")
    .attr("data-work-id", d => d.work_id || "")
    .style("cursor", "pointer")
    .on("pointerenter", function(event, d) { highlight(d); showTip(event, d); })
    .on("pointermove", function(event) { moveTip(event); })
    .on("pointerleave", function() { if (!pinned) clearHighlight(); if (!pinned) tooltip.style("opacity", 0); })
    .on("click", function(event, d) {
      event.stopPropagation();
      pinned = pinned && pinned.work_id === d.work_id ? null : d;
      if (pinned) { highlight(pinned); showTip(event, pinned); } else { clearHighlight(); tooltip.style("opacity", 0); }
    });

  svg.on("click", () => { pinned = null; clearHighlight(); tooltip.style("opacity", 0); });

  function highlight(d) {
    const id = d?.work_id;
    points
      .attr("opacity", p => !id || p.work_id === id ? 1 : 0.18)
      .attr("stroke-width", p => id && p.work_id === id ? 2.2 : 0.9)
      .attr("stroke", p => id && p.work_id === id ? "#111" : "#243042");
  }
  function clearHighlight() {
    points.attr("opacity", 1).attr("stroke-width", 0.9).attr("stroke", "#243042");
  }

  function showTip(event, d) {
    const html = [
      `<div style="font-weight:700;margin-bottom:4px;">${esc(d.title || d.work_id || "")}</div>`,
      `<div><b>ID:</b> ${esc(d.work_id || "")}</div>`,
      `<div><b>Year:</b> ${esc(d.year ?? "")}</div>`,
      `<div><b>Authors:</b> ${esc(d.authors || "")}</div>`,
      `<div><b>Team size:</b> ${esc(d.team_size ?? "")}</div>`,
      `<div><b>Categories:</b> ${esc(d.category_count ?? "")}</div>`,
      d.url ? `<div style="margin-top:4px;color:#355;">${esc(d.url)}</div>` : ""
    ].join("");
    tooltip.html(html).style("opacity", 1);
    moveTip(event);
  }

  function moveTip(event) {
    const [mx, my] = d3.pointer(event, root);
    const node = tooltip.node();
    const tw = node ? node.offsetWidth : 240;
    const th = node ? node.offsetHeight : 110;
    let left = mx + 14, top = my + 14;
    if (left + tw + 8 > W) left = mx - tw - 14;
    if (top + th + 8 > H) top = my - th - 14;
    tooltip.style("left", `${Math.max(8, left)}px`).style("top", `${Math.max(8, top)}px`);
  }

  // Right-side compact summary
  const info = g.append("g").attr("transform", `translate(${side.x},${side.y})`);
  info.append("rect")
    .attr("x", 0).attr("y", 0).attr("width", side.w).attr("height", side.h)
    .attr("fill", "#fff").attr("stroke", "#e5e7eb");

  info.append("text")
    .attr("x", 10).attr("y", 20)
    .attr("font-size", 14).attr("font-weight", 700)
    .attr("fill", "#111")
    .text("Inspection notes");

  const noteLines = [
    `n = ${n}`,
    `Pearson r = ${fmt(assoc.pearson_r)}`,
    `Spearman ρ = ${fmt(assoc.spearman_rho)}`,
    `Max team = ${exceptions.max_team_size ?? "—"}`,
    `Max cats = ${exceptions.max_category_count ?? "—"}`
  ];
  info.selectAll("text.note")
    .data(noteLines)
    .join("text")
    .attr("class", "note")
    .attr("x", 10)
    .attr("y", (d, i) => 44 + i * 18)
    .attr("font-size", 13)
    .attr("fill", "#333")
    .text(d => d);

  const exA = (exceptions.largest_team_not_largest_category || []).slice(0, 3).join(", ") || "none";
  const exB = (exceptions.largest_category_not_largest_team || []).slice(0, 3).join(", ") || "none";
  const tiesTeam = (tieGroups?.team_size || []).map(t => `${t.value}×${t.count}`).join(", ") || "none";
  const tiesCat = (tieGroups?.category_count || []).map(t => `${t.value}×${t.count}`).join(", ") || "none";

  info.append("text").attr("x", 10).attr("y", 144).attr("font-size", 13).attr("font-weight", 600).attr("fill", "#111").text("Exceptions");
  info.append("text").attr("x", 10).attr("y", 164).attr("font-size", 12.5).attr("fill", "#333").text(trunc("Largest team not largest categories: " + exA, 210, 12.5));
  info.append("text").attr("x", 10).attr("y", 182).attr("font-size", 12.5).attr("fill", "#333").text(trunc("Largest categories not largest team: " + exB, 210, 12.5));

  info.append("text").attr("x", 10).attr("y", 210).attr("font-size", 13).attr("font-weight", 600).attr("fill", "#111").text("Repeated values");
  info.append("text").attr("x", 10).attr("y", 230).attr("font-size", 12.5).attr("fill", "#333").text(trunc("team_size ties: " + tiesTeam, 210, 12.5));
  info.append("text").attr("x", 10).attr("y", 248).attr("font-size", 12.5).attr("fill", "#333").text(trunc("category_count ties: " + tiesCat, 210, 12.5));

  // Bottom compact limitations panel
  const foot = g.append("g").attr("transform", `translate(${footer.x},${footer.y})`);
  foot.append("rect")
    .attr("x", 0).attr("y", 0).attr("width", footer.w).attr("height", footer.h)
    .attr("fill", "#fff").attr("stroke", "#e5e7eb");

  foot.append("text")
    .attr("x", 10).attr("y", 18)
    .attr("font-size", 14).attr("font-weight", 700)
    .attr("fill", "#111")
    .text("Descriptive limitations");

  const limitText = [
    "Small relevance-ranked sample; association is descriptive only.",
    "Records are arXiv search results, not a census.",
    "category_count is the number of subject codes on the record.",
    "Hover or click a point to inspect individual papers and exceptions."
  ];
  foot.selectAll("text.limit")
    .data(limitText)
    .join("text")
    .attr("class", "limit")
    .attr("x", 10)
    .attr("y", (d, i) => 40 + i * 20)
    .attr("font-size", 13)
    .attr("fill", "#333")
    .text(d => d);

  if (!records.length) {
    g.append("text")
      .attr("x", W / 2)
      .attr("y", H / 2)
      .attr("text-anchor", "middle")
      .attr("font-size", 15)
      .attr("fill", "#333")
      .text("No records available.");
  }

  function fmt(v) {
    return Number.isFinite(+v) ? (+v).toFixed(2) : "NA";
  }

  function trunc(s, maxW, fontSize) {
    s = String(s ?? "");
    if (!s) return "";
    const c = trunc._c || (trunc._c = document.createElement("canvas"));
    const ctx = c.getContext("2d");
    ctx.font = `${fontSize}px system-ui, sans-serif`;
    if (ctx.measureText(s).width <= maxW) return s;
    const ell = "…";
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(s.slice(0, mid) + ell).width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return s.slice(0, lo) + ell;
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
}
