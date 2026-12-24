{
  const series = (data && data.series) ? data.series.slice() : [];
  const margin = { top: 24, right: 24, bottom: 52, left: 62 };
  const innerW = Math.max(1, width - margin.left - margin.right);
  const innerH = Math.max(1, height - margin.top - margin.bottom);

  root.innerHTML = "";

  const svg = d3.select(root)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("style", "max-width:100%; height:auto; display:block; background:#fff; font-family:sans-serif; overflow:visible;");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const parseYear = d => +d.year;
  const parseValue = d => +d.median_authors_per_work;
  const parseSample = d => +d.sample_size;

  const years = series.map(parseYear).filter(Number.isFinite);
  const vals = series.map(parseValue).filter(Number.isFinite);

  const x = d3.scaleLinear()
    .domain(d3.extent(years))
    .nice()
    .range([0, innerW]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(vals) ?? 1])
    .nice()
    .range([innerH, 0]);

  const line = d3.line()
    .defined(d => Number.isFinite(parseYear(d)) && Number.isFinite(parseValue(d)))
    .x(d => x(parseYear(d)))
    .y(d => y(parseValue(d)))
    .curve(d3.curveMonotoneX);

  // Gridlines
  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(""))
    .call(sel => sel.selectAll(".domain").remove())
    .call(sel => sel.selectAll("line").attr("stroke", "#e8e8e8"));

  g.append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(Math.min(8, series.length)).tickFormat(d3.format("d")))
    .call(sel => sel.selectAll(".domain").attr("stroke", "#444"))
    .call(sel => sel.selectAll("line").attr("stroke", "#444"))
    .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", "#222"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(5))
    .call(sel => sel.selectAll(".domain").attr("stroke", "#444"))
    .call(sel => sel.selectAll("line").attr("stroke", "#444"))
    .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", "#222"));

  // Axis labels
  g.append("text")
    .attr("x", innerW / 2)
    .attr("y", innerH + 40)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("fill", "#222")
    .text("Publication year");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerH / 2)
    .attr("y", -44)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("fill", "#222")
    .text("Median authors per work");

  const color = "#1f4e79";
  const accent = "#b23a48";

  // Line
  g.append("path")
    .datum(series)
    .attr("fill", "none")
    .attr("stroke", color)
    .attr("stroke-width", 2.5)
    .attr("d", line);

  // Points
  const points = g.append("g")
    .selectAll("circle")
    .data(series.filter(d => Number.isFinite(parseYear(d)) && Number.isFinite(parseValue(d))))
    .join("circle")
    .attr("cx", d => x(parseYear(d)))
    .attr("cy", d => y(parseValue(d)))
    .attr("r", 4.5)
    .attr("fill", color)
    .attr("stroke", "#fff")
    .attr("stroke-width", 1.5);

  // Hover layer
  const overlay = g.append("rect")
    .attr("width", innerW)
    .attr("height", innerH)
    .attr("fill", "transparent")
    .style("cursor", "crosshair");

  const focus = g.append("g").style("display", "none");
  focus.append("line")
    .attr("y1", 0)
    .attr("y2", innerH)
    .attr("stroke", "#666")
    .attr("stroke-dasharray", "4,4")
    .attr("stroke-width", 1);

  focus.append("circle")
    .attr("r", 6.5)
    .attr("fill", "none")
    .attr("stroke", accent)
    .attr("stroke-width", 2);

  const tooltip = d3.select(root)
    .append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.96)")
    .style("border", "1px solid #bbb")
    .style("border-radius", "6px")
    .style("padding", "8px 10px")
    .style("color", "#111")
    .style("font-size", "13px")
    .style("line-height", "1.35")
    .style("box-shadow", "0 2px 10px rgba(0,0,0,0.08)");

  const bisectYear = d3.bisector(d => parseYear(d)).center;

  function showTooltip(event, d) {
    const [mx] = d3.pointer(event, overlay.node());
    const cy = y(parseValue(d));
    focus.style("display", null);
    focus.attr("transform", `translate(${x(parseYear(d))},0)`);
    focus.select("circle").attr("cy", cy);

    tooltip
      .style("opacity", 1)
      .html(
        `<div><strong>Year:</strong> ${parseYear(d)}</div>
         <div><strong>Median authors/work:</strong> ${d3.format(".2f")(parseValue(d))}</div>
         <div><strong>Sample size:</strong> ${d3.format(",")(parseSample(d))} works</div>`
      );

    const [px, py] = d3.pointer(event, root);
    const ttNode = tooltip.node();
    const ttW = ttNode ? ttNode.offsetWidth : 0;
    const ttH = ttNode ? ttNode.offsetHeight : 0;
    const left = Math.min(width - ttW - 8, Math.max(8, px + 14));
    const top = Math.min(height - ttH - 8, Math.max(8, py + 14));
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  }

  overlay
    .on("mousemove", function(event) {
      if (!series.length) return;
      const [mx] = d3.pointer(event, this);
      const year = x.invert(mx);
      const i = bisectYear(series, year);
      const d0 = series[Math.max(0, Math.min(series.length - 1, i))];
      showTooltip(event, d0);
    })
    .on("mouseenter", function(event) {
      if (!series.length) return;
      focus.style("display", null);
      tooltip.style("opacity", 1);
    })
    .on("mouseleave", function() {
      focus.style("display", "none");
      tooltip.style("opacity", 0);
    });

  // Small legend
  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + 6},${margin.top - 8})`);

  legend.append("line")
    .attr("x1", 0).attr("x2", 26).attr("y1", 0).attr("y2", 0)
    .attr("stroke", color).attr("stroke-width", 2.5);

  legend.append("circle")
    .attr("cx", 13).attr("cy", 0).attr("r", 4.5)
    .attr("fill", color).attr("stroke", "#fff").attr("stroke-width", 1.5);

  legend.append("text")
    .attr("x", 34)
    .attr("y", 4)
    .attr("font-size", 13)
    .attr("fill", "#222")
    .text("Median authors per work");

  // Subtle caption inside chart area for sample sizes on hover
  g.append("text")
    .attr("x", innerW)
    .attr("y", -6)
    .attr("text-anchor", "end")
    .attr("font-size", 12)
    .attr("fill", "#555")
    .text("Hover points for annual sample size");

  return svg.node();
}
