{
  const d3 = Plot.d3 || window.d3;

  root.innerHTML = "";
  root.style.position = "relative";
  root.style.background = "white";
  root.style.fontFamily = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";

  const margin = { top: 28, right: 24, bottom: 52, left: 58 };
  const innerWidth = Math.max(10, width - margin.left - margin.right);
  const innerHeight = Math.max(10, height - margin.top - margin.bottom);

  const svg = d3
    .create("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("role", "img")
    .attr("aria-label", "Median team size by publication year with hover details");

  svg.append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", width)
    .attr("height", height)
    .attr("fill", "white");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const rows = Array.isArray(data) ? data.filter(d => d && Number.isFinite(+d.year) && Number.isFinite(+d.median_team_size)) : [];
  if (!rows.length) {
    svg.append("text")
      .attr("x", width / 2)
      .attr("y", height / 2)
      .attr("text-anchor", "middle")
      .attr("fill", "#444")
      .style("font-size", "15px")
      .text("No data available.");
    root.appendChild(svg.node());
    return;
  }

  rows.sort((a, b) => +a.year - +b.year);

  const x = d3.scaleLinear()
    .domain(d3.extent(rows, d => +d.year))
    .nice()
    .range([0, innerWidth]);

  const yMax = d3.max(rows, d => +d.median_team_size);
  const y = d3.scaleLinear()
    .domain([0, Math.max(4, yMax)])
    .nice()
    .range([innerHeight, 0]);

  const xAxis = d3.axisBottom(x)
    .ticks(Math.min(rows.length, 8))
    .tickFormat(d3.format("d"));

  const yAxis = d3.axisLeft(y)
    .ticks(5)
    .tickFormat(d3.format("~f"));

  g.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(xAxis)
    .call(g => g.select(".domain").attr("stroke", "#222"))
    .call(g => g.selectAll("line").attr("stroke", "#bbb"))
    .call(g => g.selectAll("text").attr("fill", "#222").style("font-size", "13px"));

  g.append("g")
    .call(yAxis)
    .call(g => g.select(".domain").attr("stroke", "#222"))
    .call(g => g.selectAll("line").attr("stroke", "#bbb"))
    .call(g => g.selectAll("text").attr("fill", "#222").style("font-size", "13px"));

  g.append("text")
    .attr("x", innerWidth / 2)
    .attr("y", innerHeight + 42)
    .attr("text-anchor", "middle")
    .attr("fill", "#111")
    .style("font-size", "14px")
    .style("font-weight", 600)
    .text("Publication year");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", -42)
    .attr("text-anchor", "middle")
    .attr("fill", "#111")
    .style("font-size", "14px")
    .style("font-weight", 600)
    .text("Median team size");

  g.append("g")
    .attr("fill", "none")
    .attr("stroke", "#1f5aa6")
    .attr("stroke-width", 2.5)
    .attr("stroke-linejoin", "round")
    .attr("stroke-linecap", "round")
    .append("path")
    .attr("d", d3.line()
      .x(d => x(+d.year))
      .y(d => y(+d.median_team_size))(rows));

  const points = g.append("g")
    .selectAll("circle")
    .data(rows)
    .join("circle")
    .attr("cx", d => x(+d.year))
    .attr("cy", d => y(+d.median_team_size))
    .attr("r", 4.8)
    .attr("fill", "#f28e2b")
    .attr("stroke", "white")
    .attr("stroke-width", 1.5);

  const hoverLine = g.append("line")
    .attr("y1", 0)
    .attr("y2", innerHeight)
    .attr("stroke", "#999")
    .attr("stroke-dasharray", "3,4")
    .attr("opacity", 0)
    .attr("pointer-events", "none");

  const hoverDot = g.append("circle")
    .attr("r", 7)
    .attr("fill", "none")
    .attr("stroke", "#111")
    .attr("stroke-width", 1.5)
    .attr("opacity", 0)
    .attr("pointer-events", "none");

  const tooltip = d3.select(root)
    .append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.97)")
    .style("border", "1px solid #c8c8c8")
    .style("border-radius", "6px")
    .style("box-shadow", "0 2px 10px rgba(0,0,0,0.10)")
    .style("padding", "8px 10px")
    .style("color", "#111")
    .style("font-size", "13px")
    .style("line-height", "1.25");

  const bisect = d3.bisector(d => +d.year).center;

  function showTooltip(event, d) {
    const [mx, my] = d3.pointer(event, svg.node());
    hoverLine
      .attr("x1", x(+d.year))
      .attr("x2", x(+d.year))
      .attr("opacity", 1);
    hoverDot
      .attr("cx", x(+d.year))
      .attr("cy", y(+d.median_team_size))
      .attr("opacity", 1);

    tooltip
      .style("opacity", 1)
      .html(
        `<div style="font-weight:700; margin-bottom:4px;">Year ${d.year}</div>
         <div>Median team size: <b>${d.median_team_size}</b></div>
         <div>Sample size: <b>${d.sample_size}</b></div>
         <div>Missing count: <b>${d.missing_count}</b></div>`
      );

    const pad = 12;
    const box = tooltip.node().getBoundingClientRect();
    let left = margin.left + x(+d.year) + 14;
    let top = margin.top + y(+d.median_team_size) - box.height - 10;

    if (left + box.width + pad > width) left = margin.left + x(+d.year) - box.width - 14;
    if (top < pad) top = margin.top + y(+d.median_team_size) + 14;
    left = Math.max(pad, Math.min(left, width - box.width - pad));
    top = Math.max(pad, Math.min(top, height - box.height - pad));

    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  }

  function hideTooltip() {
    hoverLine.attr("opacity", 0);
    hoverDot.attr("opacity", 0);
    tooltip.style("opacity", 0);
  }

  const overlay = g.append("rect")
    .attr("width", innerWidth)
    .attr("height", innerHeight)
    .attr("fill", "transparent")
    .style("cursor", "crosshair")
    .on("pointermove", function(event) {
      const [mx] = d3.pointer(event, this);
      const year = x.invert(mx);
      const i = bisect(rows, year);
      const d0 = rows[Math.max(0, Math.min(rows.length - 1, i))];
      const d1 = rows[Math.max(0, Math.min(rows.length - 1, i + 1))];
      const d = d1 && Math.abs(+d1.year - year) < Math.abs(+d0.year - year) ? d1 : d0;
      showTooltip(event, d);
    })
    .on("pointerleave", hideTooltip);

  points
    .on("pointerenter", function(event, d) { showTooltip(event, d); })
    .on("pointermove", function(event, d) { showTooltip(event, d); })
    .on("pointerleave", hideTooltip);

  const legend = g.append("g").attr("transform", `translate(${Math.max(0, innerWidth - 182)}, 8)`);
  legend.append("rect")
    .attr("width", 176)
    .attr("height", 36)
    .attr("rx", 6)
    .attr("fill", "#fff")
    .attr("stroke", "#ddd");
  legend.append("line")
    .attr("x1", 12).attr("x2", 40).attr("y1", 18).attr("y2", 18)
    .attr("stroke", "#1f5aa6").attr("stroke-width", 2.5);
  legend.append("circle")
    .attr("cx", 26).attr("cy", 18).attr("r", 4.8)
    .attr("fill", "#f28e2b").attr("stroke", "white").attr("stroke-width", 1.5);
  legend.append("text")
    .attr("x", 48).attr("y", 22)
    .attr("fill", "#111")
    .style("font-size", "13px")
    .text("Median team size");

  root.appendChild(svg.node());
}
