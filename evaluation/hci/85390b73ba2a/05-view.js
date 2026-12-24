{
  root.innerHTML = "";
  const W = width, H = height;
  const margin = { top: 18, right: 22, bottom: 162, left: 58 };
  const gap = 12;
  const plotW = W - margin.left - margin.right;
  const plotH = 258;

  const records = Array.isArray(data?.records) ? data.records.slice() : [];
  const assoc = data?.association || {};
  const exceptions = data?.exceptions || {};
  const tieGroups = data?.tie_groups || {};
  const n = records.length;

  const xKey = "team_size";
  const yKey = "category_count";

  const xVals = records.map(d => +d[xKey]).filter(Number.isFinite);
  const yVals = records.map(d => +d[yKey]).filter(Number.isFinite);
  const xDomain = d3.extent(xVals);
  const yMax = d3.max(yVals) ?? 1;

  const svg = d3.select(root)
    .append("svg")
    .attr("viewBox", [0, 0, W, H])
    .attr("width", W)
    .attr("height", H)
    .attr("style", "max-width:100%;height:auto;display:block;background:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;");

  const defs = svg.append("defs");
  const filter = defs.append("filter").attr("id", "shadow").attr("x", "-20%").attr("y", "-20%").attr("width", "140%").attr("height", "140%");
  filter.append("feDropShadow").attr("dx", 0).attr("dy", 1).attr("stdDeviation", 1.1).attr("flood-color", "#000").attr("flood-opacity", 0.12);

  const colors = d3.scaleOrdinal()
    .domain([...new Set(yVals)].sort((a,b)=>a-b))
    .range(["#8da0cb", "#fc8d62", "#66c2a5", "#e78ac3", "#a6d854", "#ffd92f"]);

  const x = d3.scaleLinear()
    .domain([Math.max(0, xDomain[0] - 0.5), xDomain[1] + 0.5]).nice()
    .range([margin.left, W - margin.right]);

  const y = d3.scaleLinear()
    .domain([0, Math.max(5, yMax + 0.5)]).nice()
    .range([margin.top + plotH, margin.top]);

  const jitterX = d => (d.team_size_j != null ? d.team_size_j : (+d[xKey] + 0.08 * ((d.tie_team_rank || 1) - 1) - 0.08 * ((d.team_tie_size || 1) - 1) / 2));
  const jitterY = d => (d.category_count_j != null ? d.category_count_j : (+d[yKey] + 0.08 * ((d.tie_cat_rank || 1) - 1) - 0.08 * ((d.cat_tie_size || 1) - 1) / 2));

  const clipId = "clipPlot";
  defs.append("clipPath").attr("id", clipId)
    .append("rect")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", plotW).attr("height", plotH);

  const g = svg.append("g");

  // background panel
  g.append("rect")
    .attr("x", margin.left)
    .attr("y", margin.top)
    .attr("width", plotW)
    .attr("height", plotH)
    .attr("fill", "#fff")
    .attr("stroke", "#e6e6e6");

  // axes and grid
  const xAxis = d3.axisBottom(x).ticks(Math.min(7, Math.max(3, xDomain[1] - xDomain[0] + 1))).tickSizeOuter(0);
  const yAxis = d3.axisLeft(y).ticks(6).tickSize(-plotW).tickSizeOuter(0);

  g.append("g")
    .attr("transform", `translate(0,${margin.top + plotH})`)
    .call(xAxis)
    .call(sel => sel.selectAll("text").attr("fill", "#333").attr("font-size", 13))
    .call(sel => sel.selectAll("line").attr("stroke", "#d9d9d9"))
    .call(sel => sel.selectAll("path").attr("stroke", "#888"));

  g.append("g")
    .attr("transform", `translate(${margin.left},0)`)
    .call(yAxis)
    .call(sel => sel.selectAll("text").attr("fill", "#333").attr("font-size", 13))
    .call(sel => sel.selectAll("line").attr("stroke", "#efefef"))
    .call(sel => sel.selectAll("path").attr("stroke", "#888"));

  g.append("text")
    .attr("x", margin.left + plotW / 2)
    .attr("y", H - 126)
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .attr("font-size", 14)
    .text("Team size");

  g.append("text")
    .attr("transform", `translate(18,${margin.top + plotH / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .attr("font-size", 14)
    .text("Subject categories");

  // trend line using visible data only, no extra stats displayed
  const lineData = records
    .filter(d => Number.isFinite(+d[xKey]) && Number.isFinite(+d[yKey]))
    .map(d => ({ x: +d[xKey], y: +d[yKey] }))
    .sort((a, b) => a.x - b.x);
  if (lineData.length > 1) {
    const reg = d3.regressionLinear ? d3.regressionLinear().x(d => d.x).y(d => d.y)(lineData) : null;
    const trend = reg ? reg.map(([xx, yy]) => ({ x: xx, y: yy })) : null;
    if (trend) {
      g.append("path")
        .datum(trend)
        .attr("fill", "none")
        .attr("stroke", "#7f7f7f")
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", "4 3")
        .attr("clip-path", `url(#${clipId})`)
        .attr("d", d3.line().x(d => x(d.x)).y(d => y(d.y)));
    }
  }

  const pointsG = g.append("g").attr("clip-path", `url(#${clipId})`);

  const tooltip = d3.select(root)
    .append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid #bbb")
    .style("box-shadow", "0 2px 12px rgba(0,0,0,0.12)")
    .style("border-radius", "8px")
    .style("padding", "8px 10px")
    .style("font", "13px system-ui, sans-serif")
    .style("color", "#111")
    .style("max-width", "320px");

  let pinned = null;
  let hovered = null;

  function showTooltip(event, d) {
    const html = [
      `<div style="font-weight:600; margin-bottom:4px;">${escapeHtml(d.title || d.work_id || "")}</div>`,
      `<div><b>work_id:</b> ${escapeHtml(d.work_id || "")}</div>`,
      `<div><b>year:</b> ${escapeHtml(String(d.year ?? ""))}</div>`,
      `<div><b>authors:</b> ${escapeHtml(d.authors || "")}</div>`,
      `<div><b>team_size:</b> ${escapeHtml(String(d.team_size ?? ""))}</div>`,
      `<div><b>category_count:</b> ${escapeHtml(String(d.category_count ?? ""))}</div>`,
      d.url ? `<div style="margin-top:4px;color:#355;">${escapeHtml(d.url)}</div>` : ""
    ].join("");
    tooltip.html(html)
      .style("opacity", 1);
    moveTooltip(event);
  }
  function moveTooltip(event) {
    const pad = 14;
    const [mx, my] = d3.pointer(event, root);
    const node = tooltip.node();
    const tw = node ? node.offsetWidth : 220;
    const th = node ? node.offsetHeight : 120;
    let left = mx + 14, top = my + 14;
    if (left + tw + pad > W) left = mx - tw - 14;
    if (top + th + pad > H) top = my - th - 14;
    tooltip.style("left", `${Math.max(8, left)}px`).style("top", `${Math.max(8, top)}px`);
  }
  function hideTooltip() {
    if (!pinned) tooltip.style("opacity", 0);
  }

  const point = pointsG.selectAll("circle")
    .data(records)
    .join("circle")
    .attr("cx", d => x(jitterX(d)))
    .attr("cy", d => y(jitterY(d)))
    .attr("r", 6.2)
    .attr("fill", d => colors(d.category_count))
    .attr("fill-opacity", 0.88)
    .attr("stroke", "#1f2937")
    .attr("stroke-width", 0.9)
    .attr("filter", "url(#shadow)")
    .attr("data-work-id", d => d.work_id || "")
    .style("cursor", "pointer")
    .on("pointerenter", function(event, d) {
      hovered = d;
      d3.select(this).attr("r", 8.5).attr("stroke-width", 1.4);
      showTooltip(event, d);
      highlight(d);
    })
    .on("pointermove", function(event, d) {
      moveTooltip(event);
    })
    .on("pointerleave", function() {
      d3.select(this).attr("r", 6.2).attr("stroke-width", 0.9);
      hovered = null;
      if (!pinned) clearHighlight();
      hideTooltip();
    })
    .on("click", function(event, d) {
      event.stopPropagation();
      pinned = pinned && pinned.work_id === d.work_id ? null : d;
      if (pinned) {
        showTooltip(event, pinned);
        highlight(pinned);
      } else {
        hideTooltip();
        if (hovered) highlight(hovered); else clearHighlight();
      }
    });

  pointsG.selectAll("circle.outline")
    .data(records)
    .join("circle")
    .attr("class", "outline")
    .attr("cx", d => x(jitterX(d)))
    .attr("cy", d => y(jitterY(d)))
    .attr("r", 11)
    .attr("fill", "none")
    .attr("stroke", "transparent")
    .attr("pointer-events", "none");

  function highlight(d) {
    const id = d?.work_id;
    point.attr("opacity", p => (id && p.work_id !== id ? 0.18 : 1))
      .attr("stroke", p => (id && p.work_id === id ? "#111" : "#1f2937"))
      .attr("stroke-width", p => (id && p.work_id === id ? 2.2 : 0.9));
    rowSel.attr("fill", p => (id && p.work_id === id ? "#fff9db" : "transparent"))
      .attr("stroke", p => (id && p.work_id === id ? "#f0c674" : "transparent"));
  }
  function clearHighlight() {
    point.attr("opacity", 1).attr("stroke", "#1f2937").attr("stroke-width", 0.9);
    rowSel.attr("fill", "transparent").attr("stroke", "transparent");
  }

  svg.on("click", () => {
    pinned = null;
    clearHighlight();
    hideTooltip();
  });

  // summary block
  const summary = svg.append("g").attr("transform", `translate(${margin.left},${margin.top + plotH + 28})`);
  summary.append("text")
    .attr("x", 0).attr("y", 0)
    .attr("fill", "#111")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .text(`Sample size: n=${n}.`);
  summary.append("text")
    .attr("x", 0).attr("y", 20)
    .attr("fill", "#333")
    .attr("font-size", 13)
    .text(`Descriptive association is weak: Pearson r=${fmt(assoc.pearson_r)}, Spearman ρ=${fmt(assoc.spearman_rho)}.`);
  summary.append("text")
    .attr("x", 0).attr("y", 40)
    .attr("fill", "#333")
    .attr("font-size", 13)
    .text(`Largest team size: ${exceptions.max_team_size ?? "—"}; largest category count: ${exceptions.max_category_count ?? "—"}.`);
  summary.append("text")
    .attr("x", 0).attr("y", 60)
    .attr("fill", "#555")
    .attr("font-size", 12.5)
    .text("Click a point to pin details; hover repeated values to compare tied records.");

  // exception callouts
  const exText = [
    `Largest-team exceptions: ${(exceptions.largest_team_not_largest_category || []).length ? exceptions.largest_team_not_largest_category.join(", ") : "none"}.`,
    `Largest-category exceptions: ${(exceptions.largest_category_not_largest_team || []).length ? exceptions.largest_category_not_largest_team.join(", ") : "none"}.`
  ];
  summary.append("text").attr("x", 0).attr("y", 80).attr("fill", "#555").attr("font-size", 12.5).text(exText[0]);
  summary.append("text").attr("x", 0).attr("y", 98).attr("fill", "#555").attr("font-size", 12.5).text(exText[1]);

  // legend
  const legend = svg.append("g").attr("transform", `translate(${W - margin.right - 170},${margin.top + 8})`);
  legend.append("text").attr("x", 0).attr("y", 0).attr("fill", "#111").attr("font-size", 13).attr("font-weight", 600).text("Category count");
  const catVals = [...new Set(yVals)].sort((a,b)=>a-b);
  legend.selectAll("g.item")
    .data(catVals)
    .join("g")
    .attr("class", "item")
    .attr("transform", (d, i) => `translate(0,${18 + i * 18})`)
    .each(function(d) {
      const g = d3.select(this);
      g.append("circle").attr("cx", 7).attr("cy", 0).attr("r", 5.5).attr("fill", colors(d)).attr("stroke", "#1f2937").attr("stroke-width", 0.8);
      g.append("text").attr("x", 18).attr("y", 4).attr("fill", "#333").attr("font-size", 12.5).text(String(d));
    });

  // table of records
  const tableTop = margin.top + plotH + 124;
  const table = svg.append("g").attr("transform", `translate(${margin.left},${tableTop})`);
  table.append("text")
    .attr("x", 0).attr("y", -6)
    .attr("fill", "#111")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text("Records ranked by team size (ties kept visible)");

  const cols = [
    { key: "work_id", label: "ID", w: 96 },
    { key: "year", label: "Year", w: 48 },
    { key: "team_size", label: "Team", w: 52 },
    { key: "category_count", label: "Cats", w: 52 },
    { key: "title", label: "Title", w: Math.max(220, W - margin.left - margin.right - 350) },
    { key: "authors", label: "Authors", w: Math.max(180, W - margin.left - margin.right - 350) }
  ];
  const rowH = 20;

  const header = table.append("g");
  let cx = 0;
  for (const c of cols) {
    header.append("text")
      .attr("x", cx)
      .attr("y", 14)
      .attr("fill", "#111")
      .attr("font-size", 12.5)
      .attr("font-weight", 600)
      .text(c.label);
    cx += c.w;
  }
  header.append("line").attr("x1", 0).attr("x2", Math.min(plotW, cols.reduce((a, c) => a + c.w, 0))).attr("y1", 20).attr("y2", 20).attr("stroke", "#d9d9d9");

  const ranked = records.slice().sort((a, b) => d3.descending(+a.team_size, +b.team_size) || d3.descending(+a.category_count, +b.category_count) || d3.ascending(+a.year, +b.year));
  const rows = table.append("g").attr("transform", "translate(0,28)");
  const rowSel = rows.selectAll("g.row")
    .data(ranked)
    .join("g")
    .attr("class", "row")
    .attr("transform", (d, i) => `translate(0,${i * rowH})`)
    .style("cursor", "pointer")
    .on("pointerenter", function(event, d) {
      highlight(d);
      showTooltip(event, d);
      hovered = d;
    })
    .on("pointermove", function(event) { moveTooltip(event); })
    .on("pointerleave", function() {
      hovered = null;
      if (!pinned) clearHighlight();
      hideTooltip();
    })
    .on("click", function(event, d) {
      event.stopPropagation();
      pinned = pinned && pinned.work_id === d.work_id ? null : d;
      if (pinned) {
        highlight(d);
        showTooltip(event, d);
      } else {
        clearHighlight();
        hideTooltip();
      }
    });

  rowSel.append("rect")
    .attr("x", 0).attr("y", -12)
    .attr("width", Math.min(plotW, cols.reduce((a, c) => a + c.w, 0)))
    .attr("height", rowH - 2)
    .attr("fill", "transparent")
    .attr("stroke", "transparent");

  rowSel.each(function(d) {
    const g = d3.select(this);
    let x0 = 0;
    const vals = [
      d.work_id,
      d.year,
      d.team_size,
      d.category_count,
      d.title,
      d.authors
    ];
    vals.forEach((v, i) => {
      const txt = g.append("text")
        .attr("x", x0)
        .attr("y", 2)
        .attr("fill", i === 0 ? "#111" : "#333")
        .attr("font-size", 12.3)
        .attr("data-work-id", d.work_id || "");
      const col = cols[i];
      const s = String(v ?? "");
      txt.text(truncate(s, col.w - 8, i === 4 || i === 5 ? 12.3 : 12.3));
      if (i === 2 || i === 3) txt.attr("font-variant-numeric", "tabular-nums").attr("text-anchor", "end").attr("x", x0 + col.w - 2);
      x0 += col.w;
    });
  });

  rowSel.append("title").text(d => `${d.title}\n${d.work_id}`);

  // tie group cues
  const tieInfo = svg.append("g").attr("transform", `translate(${W - margin.right - 190},${tableTop + 10})`);
  tieInfo.append("text").attr("x", 0).attr("y", 0).attr("fill", "#111").attr("font-size", 12.5).attr("font-weight", 600).text("Repeated values");
  const tieText = [
    `team_size ties: ${tieGroups?.team_size?.length ? tieGroups.team_size.map(t => `${t.value}×${t.count}`).join(", ") : "none"}`,
    `category_count ties: ${tieGroups?.category_count?.length ? tieGroups.category_count.map(t => `${t.value}×${t.count}`).join(", ") : "none"}`
  ];
  tieInfo.append("text").attr("x", 0).attr("y", 18).attr("fill", "#555").attr("font-size", 12).text(tieText[0]);
  tieInfo.append("text").attr("x", 0).attr("y", 34).attr("fill", "#555").attr("font-size", 12).text(tieText[1]);

  function fmt(v) {
    return Number.isFinite(+v) ? (+v).toFixed(2) : "NA";
  }
  function truncate(s, maxW, fontSize = 12.3) {
    if (!s) return "";
    const canvas = truncate.canvas || (truncate.canvas = document.createElement("canvas"));
    const ctx = canvas.getContext("2d");
    ctx.font = `${fontSize}px system-ui, sans-serif`;
    if (ctx.measureText(s).width <= maxW) return s;
    const ell = "…";
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const t = s.slice(0, mid) + ell;
      if (ctx.measureText(t).width <= maxW) lo = mid + 1;
      else hi = mid;
    }
    return s.slice(0, Math.max(0, lo - 1)) + ell;
  }
  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, m => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[m]));
  }

  if (!records.length) {
    svg.append("text")
      .attr("x", W / 2)
      .attr("y", H / 2)
      .attr("text-anchor", "middle")
      .attr("fill", "#444")
      .attr("font-size", 15)
      .text("No records available.");
  }
}
