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

  const decades = (data.scope && data.scope.decades) ? data.scope.decades.slice() : [];
  const rows = Array.isArray(data.rows) ? data.rows.slice() : [];
  const groups = Array.isArray(data.groups) ? data.groups.slice() : [];
  const nearestPairs = Array.isArray(data.nearest_pairs) ? data.nearest_pairs.slice() : [];

  const margin = { top: 24, right: 18, bottom: 28, left: 102 };
  const panelW = 250;
  const gap = 14;
  const chartW = Math.max(10, W - margin.left - margin.right - panelW - gap);
  const chartH = H - margin.top - margin.bottom;
  const chartX = margin.left;
  const chartY = margin.top;
  const panelX = chartX + chartW + gap;

  const rowBySize = new Map(rows.map(r => [r.team_size, r]));
  const orderedSizes = [];
  if (groups.length) {
    for (const g of groups) for (const ts of (g.team_sizes || [])) if (rowBySize.has(ts)) orderedSizes.push(ts);
  } else {
    orderedSizes.push(...rows.map(r => r.team_size));
  }
  const orderedRows = orderedSizes.map(ts => rowBySize.get(ts)).filter(Boolean);
  if (!orderedRows.length) orderedRows.push(...rows);

  const allMeans = orderedRows.flatMap(r => r.mean_profile || []);
  const minMean = d3.min(allMeans);
  const maxMean = d3.max(allMeans);

  const color = d3.scaleSequential().domain([maxMean, minMean]).interpolator(d3.interpolateViridis);
  const x = d3.scalePoint().domain(decades).range([0, chartW]).padding(0.55);
  const y = d3.scaleBand().domain(orderedRows.map(d => d.team_size)).range([0, chartH - 42]).paddingInner(0.12).paddingOuter(0.04);

  const fmtMean = d3.format(".6f");
  const fmtN = d3.format(",");
  const fmtDist = d3.format(".4f");
  const workIdOf = d => {
    const w = d && (d.work_id ?? d.work_ids);
    return (w === undefined || w === null) ? "" : String(w);
  };

  const groupBySize = new Map();
  groups.forEach(g => (g.team_sizes || []).forEach(ts => groupBySize.set(ts, g.group_id)));
  const nearestBySize = new Map();
  nearestPairs.forEach(p => nearestBySize.set(p.team_size, p));

  const defs = svg.append("defs");
  const grad = defs.append("linearGradient").attr("id", "legendGrad").attr("x1", "100%").attr("x2", "0%");
  d3.range(0, 1.0001, 0.1).forEach(t => {
    grad.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(minMean + t * (maxMean - minMean)));
  });

  const chart = svg.append("g").attr("transform", `translate(${chartX},${chartY + 12})`);
  const header = svg.append("g").attr("transform", `translate(${chartX},${chartY})`);
  const panel = svg.append("g").attr("transform", `translate(${panelX},${chartY})`);

  header.append("text")
    .attr("x", 0)
    .attr("y", 0)
    .attr("fill", "#111")
    .attr("font-size", 14)
    .attr("font-weight", 700)
    .text("Disruption means by decade");

  header.append("text")
    .attr("x", 0)
    .attr("y", 16)
    .attr("fill", "#555")
    .attr("font-size", 12)
    .text("Cell value = sum(sum_d) / sum(n), weighted equally within each team-size × decade cell");

  header.selectAll("text.decade")
    .data(decades)
    .join("text")
    .attr("class", "decade")
    .attr("x", d => x(d))
    .attr("y", 41)
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text(d => d);

  panel.append("text")
    .attr("x", 0)
    .attr("y", 12)
    .attr("fill", "#111")
    .attr("font-size", 13)
    .attr("font-weight", 700)
    .text("Color scale");

  panel.append("rect")
    .attr("x", 0)
    .attr("y", 20)
    .attr("width", panelW - 6)
    .attr("height", 11)
    .attr("fill", "url(#legendGrad)")
    .attr("stroke", "#999");

  panel.append("text")
    .attr("x", 0)
    .attr("y", 45)
    .attr("fill", "#444")
    .attr("font-size", 12)
    .text("Higher");

  panel.append("text")
    .attr("x", panelW - 6)
    .attr("y", 45)
    .attr("text-anchor", "end")
    .attr("fill", "#444")
    .attr("font-size", 12)
    .text("Lower");

  const details = panel.append("g").attr("transform", "translate(0,64)");
  details.append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", panelW - 6)
    .attr("height", H - 92)
    .attr("fill", "#fff")
    .attr("stroke", "#ddd");

  const detailText = details.append("text")
    .attr("x", 10)
    .attr("y", 18)
    .attr("fill", "#111")
    .attr("font-size", 12)
    .attr("xml:space", "preserve");

  const detailLines = [];
  function setDetail(row, decadeIndex, pinned = false) {
    if (!row || decadeIndex == null) return;
    const p = row.profile[decadeIndex];
    const grp = groupBySize.get(row.team_size);
    const nearest = nearestBySize.get(row.team_size);
    detailLines.length = 0;
    detailLines.push(`Team size ${row.team_size}`);
    detailLines.push(`Decade ${p.decade}`);
    detailLines.push(`Mean ${fmtMean(p.mean)}`);
    detailLines.push(`n ${fmtN(Math.round(p.n))}`);
    detailLines.push(`sum_d ${d3.format(".3f")(row.sum_d_profile[decadeIndex])}`);
    detailLines.push(`Source rows ${row.source_rows_profile[decadeIndex]}`);
    detailLines.push(`Adjacent Δ ${fmtMean(row.adjacent_mean_abs_change)}`);
    if (grp) detailLines.push(`Group ${grp}`);
    if (nearest) detailLines.push(`Nearest size ${nearest.nearest_team_size} (d=${fmtDist(nearest.euclidean_distance)})`);
    const profile = row.mean_profile.map(fmtMean).join("  ");
    detailLines.push(`Profile ${profile}`);

    detailText.selectAll("*").remove();
    const t = detailText.selectAll("tspan")
      .data(detailLines)
      .join("tspan")
      .attr("x", 10)
      .attr("dy", (d, i) => i === 0 ? 0 : 16)
      .attr("font-size", (d, i) => i === 0 ? 13 : 12)
      .attr("font-weight", (d, i) => i === 0 ? 700 : 400)
      .attr("fill", (d, i) => i === 0 ? "#111" : "#222")
      .text(d => d);

    // truncate the final profile line to fit inside panel
    const last = t.filter((d, i) => i === detailLines.length - 1);
    const maxW = panelW - 22;
    last.each(function() {
      let txt = this.textContent;
      while (this.getComputedTextLength && this.getComputedTextLength() > maxW && txt.length > 8) {
        txt = txt.slice(0, -2);
        this.textContent = txt + "…";
      }
    });
  }

  const rowH = y.bandwidth();
  const cellW = Math.min(88, chartW / decades.length * 0.88);
  const cellH = rowH * 0.86;

  const rowGs = chart.selectAll("g.row")
    .data(orderedRows)
    .join("g")
    .attr("class", "row")
    .attr("transform", d => `translate(0,${y(d.team_size)})`);

  rowGs.append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", chartW)
    .attr("height", rowH)
    .attr("fill", "none")
    .attr("stroke", "rgba(0,0,0,0.08)")
    .attr("pointer-events", "none");

  rowGs.append("text")
    .attr("x", -10)
    .attr("y", rowH / 2 + 4)
    .attr("text-anchor", "end")
    .attr("fill", "#111")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text(d => `Size ${d.team_size}`);

  let prevGroup = null;
  orderedRows.forEach(r => {
    const g = groupBySize.get(r.team_size) || null;
    if (prevGroup !== null && g !== prevGroup) {
      chart.append("line")
        .attr("x1", 0)
        .attr("x2", chartW)
        .attr("y1", y(r.team_size) - 5)
        .attr("y2", y(r.team_size) - 5)
        .attr("stroke", "#888")
        .attr("stroke-dasharray", "3,3")
        .attr("opacity", 0.45);
    }
    prevGroup = g;
  });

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
    .style("max-width", "220px")
    .style("padding", "8px 10px")
    .style("background", "rgba(255,255,255,0.97)")
    .style("border", "1px solid #bbb")
    .style("border-radius", "6px")
    .style("box-shadow", "0 2px 10px rgba(0,0,0,0.08)")
    .style("font", "12px system-ui, sans-serif")
    .style("color", "#111");

  function showTooltip(event, d) {
    const html = [
      `<div><b>Size ${d.row.team_size}</b> · ${d.decade}</div>`,
      `<div>mean: ${fmtMean(d.mean)}</div>`,
      `<div>n: ${fmtN(Math.round(d.n))}</div>`,
      `<div>sum_d: ${d3.format(".3f")(d.sum_d)}</div>`
    ].join("");
    tooltip.html(html).style("display", "block");
    const pad = 12;
    const node = tooltip.node();
    const rect = node.getBoundingClientRect();
    let xPos = event.pageX + 12;
    let yPos = event.pageY + 12;
    if (xPos + rect.width + pad > window.innerWidth) xPos = event.pageX - rect.width - 12;
    if (yPos + rect.height + pad > window.innerHeight) yPos = event.pageY - rect.height - 12;
    tooltip.style("left", `${Math.max(0, xPos)}px`).style("top", `${Math.max(0, yPos)}px`);
  }

  const cellSel = chart.selectAll("rect.cell")
    .data(cells)
    .join("rect")
    .attr("class", "cell")
    .attr("x", d => x(d.decade) - cellW / 2)
    .attr("y", d => y(d.row.team_size) + (rowH - cellH) / 2)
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
      setDetail(d.row, d.decadeIndex, false);
      showTooltip(event, d);
    })
    .on("pointermove", function(event, d) {
      showTooltip(event, d);
    })
    .on("pointerleave", function() {
      d3.select(this).attr("stroke", "#f7f7f7").attr("stroke-width", 0.7);
      tooltip.style("display", "none");
    })
    .on("click", function(event, d) {
      cellSel.attr("stroke", "#f7f7f7").attr("stroke-width", 0.7);
      d3.select(this).attr("stroke", "#111").attr("stroke-width", 1.4);
      setDetail(d.row, d.decadeIndex, true);
    });

  const line = d3.line()
    .x((v, i) => x(decades[i]))
    .y((v, i, arr) => {
      const t = (maxMean - minMean) ? (1 - (v - minMean) / (maxMean - minMean)) : 0.5;
      return y(arr.__row.team_size) + rowH * (0.18 + 0.58 * t);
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
      return y(d.row.team_size) + rowH * (0.18 + 0.58 * t);
    })
    .attr("r", 2.1)
    .attr("fill", "#111")
    .attr("opacity", 0.75)
    .attr("pointer-events", "none");

  if (orderedRows.length) setDetail(orderedRows[0], 0, false);

  svg.append("text")
    .attr("x", chartX)
    .attr("y", H - 8)
    .attr("fill", "#444")
    .attr("font-size", 12)
    .text("Hover for exact values; click to pin. Rows are grouped by similarity on the five decade means. Limitation: clustering uses raw decade means only.");

  return svg.node();
}
