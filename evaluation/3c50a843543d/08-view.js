{
  const container = d3.select(root);
  container.selectAll("*").remove();

  const W = width, H = height;
  const svg = container.append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", W)
    .attr("height", H)
    .style("display", "block")
    .style("background", "white")
    .style("font-family", "system-ui, -apple-system, Segoe UI, Roboto, sans-serif");

  const scope = data.scope || {};
  const decades = Array.isArray(scope.decades) ? scope.decades.slice() : [];
  const rows = Array.isArray(data.rows) ? data.rows.slice() : [];
  const groups = Array.isArray(data.groups) ? data.groups.slice() : [];
  const nearestPairs = Array.isArray(data.nearest_pairs) ? data.nearest_pairs.slice() : [];

  const rowBySize = new Map(rows.map(r => [r.team_size, r]));
  const orderedSizes = [];
  if (groups.length) {
    for (const g of groups) for (const ts of (g.team_sizes || [])) if (rowBySize.has(ts)) orderedSizes.push(ts);
  } else {
    orderedSizes.push(...rows.map(r => r.team_size));
  }
  const orderedRows = orderedSizes.map(ts => rowBySize.get(ts)).filter(Boolean);
  if (!orderedRows.length) orderedRows.push(...rows);

  const margins = { top: 34, right: 18, bottom: 22, left: 92 };
  const panelW = 230;
  const gap = 14;
  const chartW = Math.max(10, W - margins.left - margins.right - panelW - gap);
  const chartH = Math.max(10, H - margins.top - margins.bottom);

  const chartX = margins.left;
  const chartY = margins.top;
  const panelX = chartX + chartW + gap;

  const allMeans = orderedRows.flatMap(r => r.mean_profile || []);
  const minMean = d3.min(allMeans);
  const maxMean = d3.max(allMeans);
  const color = d3.scaleSequential().domain([maxMean, minMean]).interpolator(d3.interpolateViridis);

  const x = d3.scalePoint().domain(decades).range([0, chartW]).padding(0.55);
  const y = d3.scaleBand().domain(orderedRows.map(d => d.team_size)).range([0, chartH]).paddingInner(0.12).paddingOuter(0.08);

  const fmtMean = d3.format(".6f");
  const fmtN = d3.format(",");
  const fmtDist = d3.format(".4f");
  const fmtSum = d3.format(".3f");

  const groupBySize = new Map();
  groups.forEach(g => (g.team_sizes || []).forEach(ts => groupBySize.set(ts, g.group_id)));
  const nearestBySize = new Map(nearestPairs.map(p => [p.team_size, p]));

  const workIdOf = d => {
    const v = d && (d.work_id ?? d.work_ids);
    return v == null ? "" : String(v);
  };

  const defs = svg.append("defs");
  const grad = defs.append("linearGradient").attr("id", "legendGrad").attr("x1", "100%").attr("x2", "0%");
  d3.range(0, 1.0001, 0.1).forEach(t => {
    grad.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(minMean + t * (maxMean - minMean)));
  });

  const chart = svg.append("g").attr("transform", `translate(${chartX},${chartY})`);
  const panel = svg.append("g").attr("transform", `translate(${panelX},${chartY})`);

  chart.append("text")
    .attr("x", 0)
    .attr("y", -14)
    .attr("fill", "#111")
    .attr("font-size", 14)
    .attr("font-weight", 700)
    .text("Decade means by team size");

  chart.append("text")
    .attr("x", 0)
    .attr("y", -2)
    .attr("fill", "#555")
    .attr("font-size", 12)
    .text("Cell color = sum(sum_d) / sum(n); rows are ordered by similarity on the five decade means");

  chart.selectAll("text.decade")
    .data(decades)
    .join("text")
    .attr("class", "decade")
    .attr("x", d => x(d))
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text(d => d);

  const plotTop = 28;
  const plotH = chartH - plotTop;
  const rowH = y.bandwidth();
  const cellW = Math.min(86, chartW / Math.max(1, decades.length) * 0.86);
  const cellH = rowH * 0.86;

  const separators = new Set();
  let prevGroup = null;
  orderedRows.forEach((r, i) => {
    const g = groupBySize.get(r.team_size) || null;
    if (i > 0 && g !== prevGroup) separators.add(r.team_size);
    prevGroup = g;
  });
  separators.forEach(ts => {
    chart.append("line")
      .attr("x1", 0)
      .attr("x2", chartW)
      .attr("y1", plotTop + y(ts) - 5)
      .attr("y2", plotTop + y(ts) - 5)
      .attr("stroke", "#777")
      .attr("stroke-dasharray", "3,3")
      .attr("opacity", 0.45);
  });

  const rowLabels = chart.selectAll("text.rowlabel")
    .data(orderedRows)
    .join("text")
    .attr("class", "rowlabel")
    .attr("x", -10)
    .attr("y", d => plotTop + y(d.team_size) + rowH / 2 + 4)
    .attr("text-anchor", "end")
    .attr("fill", "#111")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text(d => `Size ${d.team_size}`);

  const cells = [];
  orderedRows.forEach(row => {
    decades.forEach((decade, i) => {
      cells.push({
        row,
        decade,
        decadeIndex: i,
        mean: row.mean_profile[i],
        n: row.paper_count_profile[i],
        sum_d: row.sum_d_profile[i],
        workId: workIdOf(row)
      });
    });
  });

  const tooltip = container.append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("z-index", 10)
    .style("display", "none")
    .style("max-width", "240px")
    .style("padding", "8px 10px")
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid #bbb")
    .style("border-radius", "6px")
    .style("box-shadow", "0 2px 10px rgba(0,0,0,0.08)")
    .style("font", "12px system-ui, sans-serif")
    .style("color", "#111");

  function moveTooltip(event) {
    const node = tooltip.node();
    const rect = node.getBoundingClientRect();
    let xPos = event.pageX + 12;
    let yPos = event.pageY + 12;
    if (xPos + rect.width + 8 > window.innerWidth) xPos = event.pageX - rect.width - 12;
    if (yPos + rect.height + 8 > window.innerHeight) yPos = event.pageY - rect.height - 12;
    tooltip.style("left", `${Math.max(0, xPos)}px`).style("top", `${Math.max(0, yPos)}px`);
  }

  function showTooltip(event, d) {
    tooltip
      .style("display", "block")
      .html(
        `<div><b>Size ${d.row.team_size}</b> · ${d.decade}</div>` +
        `<div>mean: ${fmtMean(d.mean)}</div>` +
        `<div>n: ${fmtN(Math.round(d.n))}</div>` +
        `<div>sum_d: ${fmtSum(d.sum_d)}</div>`
      );
    moveTooltip(event);
  }

  const panelBg = panel.append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", panelW)
    .attr("height", chartH)
    .attr("fill", "#fff")
    .attr("stroke", "#ddd");

  panel.append("text")
    .attr("x", 0)
    .attr("y", 14)
    .attr("fill", "#111")
    .attr("font-size", 13)
    .attr("font-weight", 700)
    .text("Details");

  panel.append("rect")
    .attr("x", 0)
    .attr("y", 22)
    .attr("width", panelW)
    .attr("height", 11)
    .attr("fill", "url(#legendGrad)")
    .attr("stroke", "#999");

  panel.append("text")
    .attr("x", 0)
    .attr("y", 46)
    .attr("fill", "#444")
    .attr("font-size", 12)
    .text("Higher");

  panel.append("text")
    .attr("x", panelW)
    .attr("y", 46)
    .attr("text-anchor", "end")
    .attr("fill", "#444")
    .attr("font-size", 12)
    .text("Lower");

  const detail = panel.append("g").attr("transform", "translate(0,60)");
  const detailLines = detail.append("text")
    .attr("x", 0)
    .attr("y", 0)
    .attr("fill", "#111")
    .attr("font-size", 12);

  function setDetail(row, decadeIndex) {
    if (!row || decadeIndex == null) return;
    const p = row.profile[decadeIndex];
    const grp = groupBySize.get(row.team_size);
    const nearest = nearestBySize.get(row.team_size);
    const lines = [
      `Team size ${row.team_size}`,
      `${p.decade}: mean ${fmtMean(p.mean)}, n ${fmtN(Math.round(p.n))}`,
      `sum_d ${fmtSum(row.sum_d_profile[decadeIndex])}`,
      `adjacent Δ ${fmtMean(row.adjacent_mean_abs_change)}`
    ];
    if (grp) lines.push(`Group ${grp}`);
    if (nearest) lines.push(`Nearest size ${nearest.nearest_team_size} (d=${fmtDist(nearest.euclidean_distance)})`);
    lines.push(`Profile ${row.mean_profile.map(fmtMean).join("  ")}`);

    detailLines.selectAll("tspan").remove();
    detailLines.selectAll("tspan")
      .data(lines)
      .join("tspan")
      .attr("x", 0)
      .attr("dy", (d, i) => i === 0 ? 0 : 16)
      .attr("font-weight", (d, i) => i === 0 ? 700 : 400)
      .text(d => d);

    // keep long profile line inside panel by truncating if needed
    const tspans = detailLines.selectAll("tspan");
    tspans.each(function() {
      const node = this;
      let txt = node.textContent;
      const maxW = panelW - 2;
      while (node.getComputedTextLength && node.getComputedTextLength() > maxW && txt.length > 12) {
        txt = txt.slice(0, -2);
        node.textContent = txt + "…";
      }
    });
  }

  const cellsSel = chart.selectAll("rect.cell")
    .data(cells)
    .join("rect")
    .attr("class", "cell")
    .attr("x", d => x(d.decade) - cellW / 2)
    .attr("y", d => plotTop + y(d.row.team_size) + (rowH - cellH) / 2)
    .attr("width", cellW)
    .attr("height", cellH)
    .attr("rx", 2)
    .attr("ry", 2)
    .attr("fill", d => color(d.mean))
    .attr("stroke", "#f7f7f7")
    .attr("stroke-width", 0.7)
    .attr("data-work-id", d => d.workId)
    .style("cursor", "pointer")
    .on("pointerenter", function(event, d) {
      d3.select(this).attr("stroke", "#111").attr("stroke-width", 1.2);
      setDetail(d.row, d.decadeIndex);
      showTooltip(event, d);
    })
    .on("pointermove", function(event, d) {
      moveTooltip(event);
    })
    .on("pointerleave", function() {
      d3.select(this).attr("stroke", "#f7f7f7").attr("stroke-width", 0.7);
      tooltip.style("display", "none");
    })
    .on("click", function(event, d) {
      cellsSel.attr("stroke", "#f7f7f7").attr("stroke-width", 0.7);
      d3.select(this).attr("stroke", "#111").attr("stroke-width", 1.4);
      setDetail(d.row, d.decadeIndex);
      event.stopPropagation();
    });

  const line = d3.line()
    .x((v, i) => x(decades[i]))
    .y((v, i, arr) => {
      const t = (maxMean - minMean) ? (1 - (v - minMean) / (maxMean - minMean)) : 0.5;
      return plotTop + y(arr.__row.team_size) + rowH * (0.18 + 0.58 * t);
    })
    .curve(d3.curveMonotoneX);

  chart.selectAll("path.spark")
    .data(orderedRows)
    .join("path")
    .attr("class", "spark")
    .attr("d", d => {
      const vals = d.mean_profile.slice();
      vals.__row = d;
      return line(vals);
    })
    .attr("fill", "none")
    .attr("stroke", "#111")
    .attr("stroke-width", 1.4)
    .attr("opacity", 0.88)
    .attr("pointer-events", "none");

  chart.selectAll("circle.spark-dot")
    .data(orderedRows.flatMap(row => decades.map((decade, i) => ({ row, decade, i, v: row.mean_profile[i] }))))
    .join("circle")
    .attr("class", "spark-dot")
    .attr("cx", d => x(d.decade))
    .attr("cy", d => {
      const t = (maxMean - minMean) ? (1 - (d.v - minMean) / (maxMean - minMean)) : 0.5;
      return plotTop + y(d.row.team_size) + rowH * (0.18 + 0.58 * t);
    })
    .attr("r", 2.1)
    .attr("fill", "#111")
    .attr("opacity", 0.72)
    .attr("pointer-events", "none");

  if (orderedRows.length) setDetail(orderedRows[0], 0);

  svg.append("text")
    .attr("x", 8)
    .attr("y", H - 8)
    .attr("fill", "#444")
    .attr("font-size", 12)
    .text("Hover/click cells for exact values. Clustering uses raw decade means only; small counts can shift near ties.");

  return svg.node();
}
