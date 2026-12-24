{
  root.innerHTML = "";
  const W = width, H = height;
  const margin = { top: 22, right: 22, bottom: 72, left: 74 };
  const innerW = Math.max(10, W - margin.left - margin.right);
  const innerH = Math.max(10, H - margin.top - margin.bottom);

  const svg = d3.select(root)
    .append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", W)
    .attr("height", H)
    .style("display", "block")
    .style("background", "white")
    .style("overflow", "visible");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const tooltip = d3.select(root)
    .append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid #bbb")
    .style("border-radius", "6px")
    .style("box-shadow", "0 2px 10px rgba(0,0,0,0.08)")
    .style("padding", "8px 10px")
    .style("font", "13px sans-serif")
    .style("color", "#111");

  const series = Array.isArray(data) ? data.filter(d => d && (d.type === "review" || d.type === "article") && Number.isFinite(+d.n) && Number.isFinite(+d.median_cited_by_count)) : [];
  if (!series.length) {
    svg.append("text")
      .attr("x", W / 2)
      .attr("y", H / 2)
      .attr("text-anchor", "middle")
      .attr("fill", "#444")
      .attr("font-size", 15)
      .text("No review/article summary data available.");
    return;
  }

  const rows = [...series].sort((a, b) => d3.descending(+a.median_cited_by_count, +b.median_cited_by_count));
  const maxY = d3.max(rows, d => +d.median_cited_by_count) || 0;
  const yMax = maxY > 0 ? maxY * 1.12 : 1;

  const x = d3.scaleBand()
    .domain(rows.map(d => d.type))
    .range([0, innerW])
    .paddingInner(0.34)
    .paddingOuter(0.18);

  const y = d3.scaleLinear()
    .domain([0, yMax])
    .nice()
    .range([innerH, 0]);

  const color = d3.scaleOrdinal()
    .domain(["review", "article"])
    .range(["#1f5b99", "#6b7785"]);

  const fmt = d3.format(",.1f");
  const fmtInt = d3.format(",");

  // Background grid
  g.append("g")
    .attr("fill", "none")
    .attr("stroke", "#e5e7eb")
    .attr("stroke-width", 1)
    .selectAll("line")
    .data(y.ticks(5))
    .join("line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", d => y(d))
    .attr("y2", d => y(d));

  // Axes
  g.append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).tickSizeOuter(0))
    .call(axis => axis.selectAll("text")
      .attr("font-size", 13)
      .attr("fill", "#222"))
    .call(axis => axis.selectAll("path,line").attr("stroke", "#6b7280"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(5).tickFormat(d => fmtInt(d)))
    .call(axis => axis.selectAll("text")
      .attr("font-size", 13)
      .attr("fill", "#222"))
    .call(axis => axis.selectAll("path,line").attr("stroke", "#6b7280"));

  // Axis labels
  g.append("text")
    .attr("x", -innerH / 2)
    .attr("y", -52)
    .attr("transform", "rotate(-90)")
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .attr("font-size", 14)
    .text("Median cited_by_count");

  g.append("text")
    .attr("x", innerW / 2)
    .attr("y", innerH + 54)
    .attr("text-anchor", "middle")
    .attr("fill", "#222")
    .attr("font-size", 14)
    .text("Work type");

  const barGroup = g.append("g").attr("class", "bars");

  const bars = barGroup.selectAll("rect")
    .data(rows)
    .join("rect")
    .attr("x", d => x(d.type))
    .attr("y", d => y(+d.median_cited_by_count))
    .attr("width", x.bandwidth())
    .attr("height", d => innerH - y(+d.median_cited_by_count))
    .attr("rx", 4)
    .attr("fill", d => color(d.type))
    .attr("stroke", "none")
    .style("cursor", "default");

  // Value labels above bars when there is space
  g.append("g")
    .selectAll("text")
    .data(rows)
    .join("text")
    .attr("x", d => x(d.type) + x.bandwidth() / 2)
    .attr("y", d => Math.max(14, y(+d.median_cited_by_count) - 8))
    .attr("text-anchor", "middle")
    .attr("fill", "#111")
    .attr("font-size", 13)
    .attr("font-weight", 600)
    .text(d => fmt(+d.median_cited_by_count));

  // Interaction
  const bisectLabel = d => d.type;

  bars
    .on("pointerenter", function (event, d) {
      d3.select(this).attr("opacity", 0.85);
      tooltip
        .style("opacity", 1)
        .html(
          `<div style="font-weight:600; margin-bottom:4px; color:#111">${d.type}</div>` +
          `<div>n: ${fmtInt(+d.n)}</div>` +
          `<div>median cited_by_count: ${fmt(+d.median_cited_by_count)}</div>`
        );
    })
    .on("pointermove", function (event, d) {
      const [mx, my] = d3.pointer(event, root);
      const ttNode = tooltip.node();
      const ttW = ttNode ? ttNode.offsetWidth : 0;
      const ttH = ttNode ? ttNode.offsetHeight : 0;
      const xPos = Math.min(W - ttW - 8, Math.max(8, mx + 14));
      const yPos = Math.min(H - ttH - 8, Math.max(8, my + 14));
      tooltip.style("left", `${xPos}px`).style("top", `${yPos}px`);
    })
    .on("pointerleave", function () {
      d3.select(this).attr("opacity", 1);
      tooltip.style("opacity", 0);
    });

  // Small note inside plot area, unobtrusive
  g.append("text")
    .attr("x", innerW)
    .attr("y", -4)
    .attr("text-anchor", "end")
    .attr("fill", "#4b5563")
    .attr("font-size", 12)
    .text("Hover bars for counts and medians");
}
