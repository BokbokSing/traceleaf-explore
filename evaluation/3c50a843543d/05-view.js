{
  const container = d3.select(root);
  container.selectAll("*").remove();

  const W = width, H = height;
  const margin = { top: 18, right: 18, bottom: 30, left: 120 };
  const headerH = 30;
  const detailW = 250;
  const chartX = margin.left;
  const chartY = 16;
  const chartW = W - margin.left - margin.right - detailW - 14;
  const chartH = H - chartY - margin.bottom - 6;

  const decades = data.scope.decades.slice();
  const rows = data.rows.slice();
  const groups = data.groups || [];
  const nearestPairs = data.nearest_pairs || [];

  // Order by provided groups, preserving team_size within each group.
  const groupMap = new Map(groups.map(g => [g.group_id, g.team_sizes.slice()]));
  const orderedTeamSizes = [];
  for (const g of groups) for (const ts of g.team_sizes) orderedTeamSizes.push(ts);
  const rowBySize = new Map(rows.map(r => [r.team_size, r]));
  const orderedRows = orderedTeamSizes.map(ts => rowBySize.get(ts)).filter(Boolean);

  const allMeans = orderedRows.flatMap(r => r.mean_profile);
  const minMean = d3.min(allMeans);
  const maxMean = d3.max(allMeans);
  const color = d3.scaleSequential()
    .domain([maxMean, minMean])
    .interpolator(d3.interpolateViridis);

  const svg = container.append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", W)
    .attr("height", H)
    .style("display", "block")
    .style("background", "white")
    .style("font-family", "system-ui, -apple-system, Segoe UI, Roboto, sans-serif");

  const defs = svg.append("defs");
  const tooltip = container.append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid #bbb")
    .style("border-radius", "6px")
    .style("padding", "8px 10px")
    .style("font-size", "13px")
    .style("line-height", "1.25")
    .style("color", "#111")
    .style("box-shadow", "0 2px 10px rgba(0,0,0,0.10)");

  const g = svg.append("g").attr("transform", `translate(${chartX},${chartY + headerH})`);
  const innerW = chartW;
  const innerH = chartH - headerH - 18;
  const rowH = innerH / orderedRows.length;
  const colW = innerW / decades.length;

  // Axes labels
  svg.append("text")
    .attr("x", chartX)
    .attr("y", chartY + 14)
    .attr("fill", "#111")
    .attr("font-size", 14)
    .attr("font-weight", 600)
    .text("Mean disruption by decade");

  // Decade headers
  svg.append("g")
    .attr("transform", `translate(${chartX},${chartY + headerH - 2})`)
    .selectAll("text")
    .data(decades)
    .join("text")
    .attr("x", (d, i) => i * colW + colW * 0.5)
    .attr("y", 0)
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text(d => d);

  // Compact color scale legend
  const legendX = chartX + innerW + 12;
  const legendY = chartY + 34;
  const legendW = Math.max(120, W - legendX - margin.right - 12);
  const legendH = 10;
  const gradId = "legend-grad";
  const lg = defs.append("linearGradient").attr("id", gradId).attr("x1", "100%").attr("x2", "0%");
  d3.range(0, 1.001, 0.1).forEach(t => {
    lg.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(minMean + t * (maxMean - minMean)));
  });
  svg.append("rect")
    .attr("x", legendX)
    .attr("y", legendY)
    .attr("width", legendW)
    .attr("height", legendH)
    .attr("fill", `url(#${gradId})`)
    .attr("stroke", "#999");
  svg.append("text")
    .attr("x", legendX)
    .attr("y", legendY - 4)
    .attr("fill", "#333")
    .attr("font-size", 12)
    .text("Higher");
  svg.append("text")
    .attr("x", legendX + legendW)
    .attr("y", legendY - 4)
    .attr("text-anchor", "end")
    .attr("fill", "#333")
    .attr("font-size", 12)
    .text("Lower");

  const xScale = d3.scalePoint().domain(decades).range([0, innerW]).padding(0.5);
  const yScale = d3.scaleBand().domain(orderedRows.map(d => d.team_size)).range([0, innerH]).paddingInner(0.08).paddingOuter(0.02);

  // Group separators
  const groupByTeam = new Map();
  groups.forEach(gd => gd.team_sizes.forEach(ts => groupByTeam.set(ts, gd.group_id)));
  let lastGroup = null;
  orderedRows.forEach((r, i) => {
    const gid = groupByTeam.get(r.team_size);
    if (lastGroup !== null && gid !== lastGroup) {
      g.append("line")
        .attr("x1", 0)
        .attr("x2", innerW)
        .attr("y1", yScale(r.team_size) - 4)
        .attr("y2", yScale(r.team_size) - 4)
        .attr("stroke", "#888")
        .attr("stroke-dasharray", "3,3")
        .attr("opacity", 0.55);
    }
    lastGroup = gid;
  });

  const detail = container.append("div")
    .style("position", "absolute")
    .style("left", `${Math.max(0, W - detailW - 8)}px`)
    .style("top", `${chartY + 10}px`)
    .style("width", `${detailW}px`)
    .style("height", `${H - 20}px`)
    .style("padding", "8px 10px")
    .style("box-sizing", "border-box")
    .style("border-left", "1px solid #ddd")
    .style("background", "white")
    .style("overflow", "hidden");

  detail.append("div")
    .style("font-size", "13px")
    .style("color", "#222")
    .style("font-weight", 600)
    .style("margin-bottom", "6px")
    .text("Hover a cell for exact values");

  const detailBody = detail.append("div")
    .style("font-size", "13px")
    .style("line-height", "1.35")
    .style("color", "#111");

  let pinned = null;

  function renderDetail(row, decadeIndex, event) {
    const p = row.profile[decadeIndex];
    const grp = groups.find(gd => gd.team_sizes.includes(row.team_size));
    const related = nearestPairs.find(n => n.team_size === row.team_size);
    const html = [
      `<div><b>Team size ${row.team_size}</b></div>`,
      `<div style="margin-top:4px">Decade: <b>${p.decade}</b></div>`,
      `<div>Mean disruption: <b>${d3.format(".6f")(p.mean)}</b></div>`,
      `<div>Paper count n: <b>${d3.format(",")(Math.round(p.n))}</b></div>`,
      `<div>sum_d: <b>${d3.format(".3f")(row.sum_d_profile[decadeIndex])}</b></div>`,
      `<div>Source rows: <b>${row.source_rows_profile[decadeIndex]}</b></div>`,
      `<div>Adjacent mean change: <b>${d3.format(".6f")(row.adjacent_mean_abs_change)}</b></div>`,
      `<div style="margin-top:6px;color:#444">Profile: ${row.mean_profile.map(v => d3.format(".5f")(v)).join("  ·  ")}</div>`,
      grp ? `<div style="margin-top:6px;color:#444">Group: <b>${grp.group_id}</b> (${grp.team_sizes.join(", ")})</div>` : "",
      related ? `<div style="margin-top:6px;color:#444">Nearest neighbor: <b>${related.nearest_team_size}</b> (distance ${d3.format(".4f")(related.euclidean_distance)})</div>` : ""
    ].join("");
    detailBody.html(html);
    if (event) {
      tooltip
        .style("opacity", 1)
        .style("left", `${event.pageX + 14}px`)
        .style("top", `${event.pageY + 14}px`)
        .html(html);
    }
  }

  function clearHover() {
    if (!pinned) {
      tooltip.style("opacity", 0);
    }
  }

  // Row labels
  g.selectAll("text.row-label")
    .data(orderedRows)
    .join("text")
    .attr("class", "row-label")
    .attr("x", -10)
    .attr("y", d => yScale(d.team_size) + yScale.bandwidth() / 2 + 4)
    .attr("text-anchor", "end")
    .attr("fill", "#111")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text(d => `Size ${d.team_size}`);

  // Heatmap cells
  const cells = [];
  orderedRows.forEach((row, ri) => {
    decades.forEach((decade, ci) => {
      cells.push({
        row,
        decade,
        decadeIndex: ci,
        mean: row.mean_profile[ci],
        n: row.paper_count_profile[ci],
        sum_d: row.sum_d_profile[ci]
      });
    });
  });

  g.selectAll("rect.cell")
    .data(cells)
    .join("rect")
    .attr("class", "cell")
    .attr("x", d => xScale(d.decade) - colW * 0.43)
    .attr("y", d => yScale(d.row.team_size) + yScale.bandwidth() * 0.06)
    .attr("width", colW * 0.86)
    .attr("height", yScale.bandwidth() * 0.88)
    .attr("rx", 2)
    .attr("ry", 2)
    .attr("fill", d => color(d.mean))
    .attr("stroke", "#f5f5f5")
    .attr("stroke-width", 0.6)
    .attr("data-work-id", d => d.row.work_id || d.row.work_ids || "")
    .style("cursor", "pointer")
    .on("pointerenter", function(event, d) {
      if (pinned) return;
      d3.select(this).attr("stroke", "#111").attr("stroke-width", 1.2);
      renderDetail(d.row, d.decadeIndex, event);
    })
    .on("pointermove", function(event, d) {
      if (pinned) return;
      tooltip
        .style("left", `${event.pageX + 14}px`)
        .style("top", `${event.pageY + 14}px`);
    })
    .on("pointerleave", function() {
      if (pinned) return;
      d3.select(this).attr("stroke", "#f5f5f5").attr("stroke-width", 0.6);
      clearHover();
    })
    .on("click", function(event, d) {
      pinned = d;
      detail.selectAll("*").remove();
      detail.append("div")
        .style("font-size", "13px")
        .style("color", "#222")
        .style("font-weight", 600)
        .style("margin-bottom", "6px")
        .text("Pinned selection");
      detailBody.html("");
      renderDetail(d.row, d.decadeIndex, event);
      tooltip.style("opacity", 1);
      g.selectAll("rect.cell").attr("stroke-width", 0.6).attr("stroke", "#f5f5f5");
      d3.select(this).attr("stroke", "#111").attr("stroke-width", 1.4);
    });

  // Mini-sparklines on top of heatmap rows
  const line = d3.line()
    .x((d, i) => xScale(decades[i]))
    .y(d => yScale(d.team_size) + yScale.bandwidth() * (0.22 + (1 - (d - minMean) / (maxMean - minMean || 1)) * 0.56))
    .curve(d3.curveMonotoneX);

  g.selectAll("path.spark")
    .data(orderedRows)
    .join("path")
    .attr("class", "spark")
    .attr("d", d => line(d.mean_profile.map(v => v)))
    .attr("fill", "none")
    .attr("stroke", "#111")
    .attr("stroke-width", 1.6)
    .attr("opacity", 0.9)
    .attr("pointer-events", "none");

  g.selectAll("circle.spark-dot")
    .data(orderedRows.flatMap(row => decades.map((decade, i) => ({ row, decade, i, v: row.mean_profile[i] }))))
    .join("circle")
    .attr("class", "spark-dot")
    .attr("cx", d => xScale(d.decade))
    .attr("cy", d => yScale(d.row.team_size) + yScale.bandwidth() * (0.22 + (1 - (d.v - minMean) / (maxMean - minMean || 1)) * 0.56))
    .attr("r", 2.1)
    .attr("fill", "#111")
    .attr("opacity", 0.7)
    .attr("pointer-events", "none");

  // Fine outlines around rows
  g.selectAll("rect.row-frame")
    .data(orderedRows)
    .join("rect")
    .attr("class", "row-frame")
    .attr("x", 0)
    .attr("y", d => yScale(d.team_size))
    .attr("width", innerW)
    .attr("height", yScale.bandwidth())
    .attr("fill", "none")
    .attr("stroke", "rgba(0,0,0,0.08)")
    .attr("pointer-events", "none");

  // Footer notes
  svg.append("text")
    .attr("x", chartX)
    .attr("y", H - 10)
    .attr("fill", "#444")
    .attr("font-size", 12)
    .text("Cells show mean disruption = sum(sum_d) / sum(n); hover for exact means and counts.");

  // If there are no rows, show a compact message.
  if (!orderedRows.length) {
    svg.append("text")
      .attr("x", W / 2)
      .attr("y", H / 2)
      .attr("text-anchor", "middle")
      .attr("fill", "#333")
      .attr("font-size", 15)
      .text("No complete team-size profiles found for 1960–2009.");
  }
}
