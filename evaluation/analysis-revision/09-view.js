{
  const series = Array.isArray(data?.series) ? data.series
    .map(d => ({
      year: +d.year,
      median_authors_per_work: +d.median_authors_per_work,
      sample_size: +d.sample_size
    }))
    .filter(d => Number.isFinite(d.year) && Number.isFinite(d.median_authors_per_work) && Number.isFinite(d.sample_size))
    .sort((a, b) => d3.ascending(a.year, b.year))
    : [];

  root.innerHTML = "";

  const margin = { top: 34, right: 24, bottom: 58, left: 70 };
  const innerW = Math.max(1, width - margin.left - margin.right);
  const innerH = Math.max(1, height - margin.top - margin.bottom);

  const ink = "#1f1f1f";
  const muted = "#666";
  const grid = "#e9e9e9";
  const color = "#2457a6";
  const accent = "#b23a48";

  const svg = d3.select(root)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("role", "img")
    .attr("aria-label", "Median number of authors per work by publication year")
    .style("max-width", "100%")
    .style("height", "auto")
    .style("display", "block")
    .style("background", "#fff")
    .style("font-family", "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const xDomain = series.length ? d3.extent(series, d => d.year) : [0, 1];
  const yMax = series.length ? d3.max(series, d => d.median_authors_per_work) : 1;

  const x = d3.scaleLinear()
    .domain(xDomain)
    .nice()
    .range([0, innerW]);

  const y = d3.scaleLinear()
    .domain([0, (yMax ?? 1) * 1.15 || 1])
    .nice()
    .range([innerH, 0]);

  // Gridlines
  g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(""))
    .call(s => s.select(".domain").remove())
    .call(s => s.selectAll("line").attr("stroke", grid));

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(Math.min(8, Math.max(2, series.length))).tickFormat(d3.format("d")))
    .call(s => s.select(".domain").attr("stroke", "#444"))
    .call(s => s.selectAll("line").attr("stroke", "#444"))
    .call(s => s.selectAll("text").attr("font-size", 13).attr("fill", ink));

  g.append("g")
    .call(d3.axisLeft(y).ticks(5))
    .call(s => s.select(".domain").attr("stroke", "#444"))
    .call(s => s.selectAll("line").attr("stroke", "#444"))
    .call(s => s.selectAll("text").attr("font-size", 13).attr("fill", ink));

  // Axis labels
  g.append("text")
    .attr("x", innerW / 2)
    .attr("y", innerH + 44)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("fill", ink)
    .text("Publication year");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerH / 2)
    .attr("y", -52)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("fill", ink)
    .text("Median authors per work");

  const line = d3.line()
    .defined(d => Number.isFinite(d.year) && Number.isFinite(d.median_authors_per_work))
    .x(d => x(d.year))
    .y(d => y(d.median_authors_per_work))
    .curve(d3.curveMonotoneX);

  if (series.length) {
    g.append("path")
      .datum(series)
      .attr("fill", "none")
      .attr("stroke", color)
      .attr("stroke-width", 2.8)
      .attr("d", line);

    g.append("path")
      .datum(series)
      .attr("fill", "none")
      .attr("stroke", color)
      .attr("stroke-width", 8)
      .attr("stroke-opacity", 0)
      .attr("d", line);
  }

  const points = g.append("g")
    .selectAll("circle")
    .data(series)
    .join("circle")
    .attr("cx", d => x(d.year))
    .attr("cy", d => y(d.median_authors_per_work))
    .attr("r", 4.8)
    .attr("fill", color)
    .attr("stroke", "#fff")
    .attr("stroke-width", 1.6);

  points.append("title")
    .text(d => `Year: ${d.year}\nMedian authors per work: ${d3.format(".2f")(d.median_authors_per_work)}\nSample size: ${d3.format(",")(d.sample_size)} works`);

  const overlay = g.append("rect")
    .attr("width", innerW)
    .attr("height", innerH)
    .attr("fill", "transparent")
    .style("cursor", "crosshair");

  const focus = g.append("g")
    .style("display", "none")
    .attr("pointer-events", "none");

  focus.append("line")
    .attr("y1", 0)
    .attr("y2", innerH)
    .attr("stroke", muted)
    .attr("stroke-dasharray", "4,4")
    .attr("stroke-width", 1);

  focus.append("circle")
    .attr("r", 7)
    .attr("fill", "none")
    .attr("stroke", accent)
    .attr("stroke-width", 2);

  const tip = g.append("g")
    .style("display", "none")
    .attr("pointer-events", "none");

  const tipBg = tip.append("rect")
    .attr("rx", 6)
    .attr("ry", 6)
    .attr("fill", "rgba(255,255,255,0.97)")
    .attr("stroke", "#bdbdbd")
    .attr("stroke-width", 1);

  const tipText = tip.append("text")
    .attr("font-size", 13)
    .attr("fill", ink);

  function showTip(d) {
    tipText.selectAll("*").remove();
    const lines = [
      `Year: ${d.year}`,
      `Median authors/work: ${d3.format(".2f")(d.median_authors_per_work)}`,
      `Sample size: ${d3.format(",")(d.sample_size)} works`
    ];

    lines.forEach((lineText, i) => {
      tipText.append("tspan")
        .attr("x", 0)
        .attr("dy", i === 0 ? 0 : 18)
        .style("font-weight", i === 0 ? 700 : 400)
        .text(lineText);
    });

    const padX = 10, padY = 8;
    const bbox = tipText.node().getBBox();
    const boxW = bbox.width + padX * 2;
    const boxH = bbox.height + padY * 2;

    const px = x(d.year);
    const py = y(d.median_authors_per_work);

    let tx = px + 12;
    if (tx + boxW > innerW) tx = px - 12 - boxW;
    tx = Math.max(6, Math.min(innerW - boxW - 6, tx));

    let ty = py - 34;
    if (ty + boxH > innerH) ty = innerH - boxH - 6;
    ty = Math.max(6, ty);

    tip.attr("transform", `translate(${tx},${ty})`);
    tipBg.attr("x", bbox.x - padX).attr("y", bbox.y - padY).attr("width", boxW).attr("height", boxH);

    focus.attr("transform", `translate(${px},0)`);
    focus.select("circle").attr("cy", py);

    focus.style("display", null);
    tip.style("display", null);
  }

  const bisectYear = d3.bisector(d => d.year).center;

  overlay
    .on("mouseenter", function () {
      if (!series.length) return;
      focus.style("display", null);
      tip.style("display", null);
    })
    .on("mousemove", function (event) {
      if (!series.length) return;
      const [mx] = d3.pointer(event, this);
      const yr = x.invert(mx);
      const idx = bisectYear(series, yr);
      const d = series[Math.max(0, Math.min(series.length - 1, idx))];
      showTip(d);
    })
    .on("mouseleave", function () {
      focus.style("display", "none");
      tip.style("display", "none");
    });

  // Legend
  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top - 10})`);

  legend.append("line")
    .attr("x1", 0).attr("x2", 26)
    .attr("y1", 0).attr("y2", 0)
    .attr("stroke", color)
    .attr("stroke-width", 2.8);

  legend.append("circle")
    .attr("cx", 13)
    .attr("cy", 0)
    .attr("r", 4.8)
    .attr("fill", color)
    .attr("stroke", "#fff")
    .attr("stroke-width", 1.6);

  legend.append("text")
    .attr("x", 36)
    .attr("y", 4)
    .attr("font-size", 13)
    .attr("fill", ink)
    .text("Median authors per work");

  g.append("text")
    .attr("x", innerW)
    .attr("y", -8)
    .attr("text-anchor", "end")
    .attr("font-size", 12)
    .attr("fill", muted)
    .text("Hover points for annual sample size");

  if (!series.length) {
    g.append("text")
      .attr("x", innerW / 2)
      .attr("y", innerH / 2)
      .attr("text-anchor", "middle")
      .attr("font-size", 14)
      .attr("fill", muted)
      .text("No qualifying years to display");
  }

  return svg.node();
}
