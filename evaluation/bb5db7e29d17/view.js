const container = d3.select(root);
container.selectAll("*").remove();
container.style("position", "relative").style("font-family", "system-ui, -apple-system, Segoe UI, Roboto, sans-serif");

const cells = Array.isArray(data && data.cells) ? data.cells : [];
if (!cells.length) {
  container.append("div")
    .style("padding", "12px")
    .style("color", "#333")
    .style("font-size", "14px")
    .text("No data available.");
  return;
}

const xLabels = Array.isArray(data.x_labels) && data.x_labels.length ? data.x_labels.slice() : [];
const yLabels = Array.isArray(data.y_labels) && data.y_labels.length ? data.y_labels.slice() : [];

const decadeLabels = xLabels.length
  ? xLabels
  : [...new Set(cells.map(d => d.decade_label))].sort((a, b) => d3.ascending(+a.replace(/\D/g, ""), +b.replace(/\D/g, "")));

const teamSizes = yLabels.length
  ? yLabels.map(d => +d)
  : [...new Set(cells.map(d => d.team_size))].sort((a, b) => d3.ascending(a, b));

const cellMap = new Map(cells.map(d => [`${d.team_size}|${d.decade_label}`, d]));
const validCells = cells.filter(d => d && isFinite(d.mean_d));

const margin = { top: 18, right: 88, bottom: 62, left: 78 };
const innerW = Math.max(10, width - margin.left - margin.right);
const innerH = Math.max(10, height - margin.top - margin.bottom);

const svg = container.append("svg")
  .attr("width", width)
  .attr("height", height)
  .attr("viewBox", `0 0 ${width} ${height}`)
  .attr("role", "img")
  .attr("aria-label", "Heatmap of weighted mean disruption by team size and decade")
  .style("display", "block")
  .style("background", "white");

const rootG = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleBand()
  .domain(decadeLabels)
  .range([0, innerW])
  .paddingInner(0.08)
  .paddingOuter(0.02);

const y = d3.scaleBand()
  .domain(teamSizes)
  .range([0, innerH])
  .paddingInner(0.08)
  .paddingOuter(0.02);

const extent = d3.extent(validCells, d => d.mean_d);
const color = d3.scaleSequential(extent[0] === extent[1] ? [extent[0] - 1e-6, extent[1] + 1e-6] : extent, d3.interpolateYlOrRd);

function fmt(n, digits = 6) {
  return d3.format(`.${digits}f`)(n);
}
function fmtInt(n) {
  return d3.format(",")(n);
}
function ellipsize(text, maxWidth, font = "13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif") {
  const canvas = ellipsize._c || (ellipsize._c = document.createElement("canvas"));
  const ctx = canvas.getContext("2d");
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ell = "…";
  let lo = 0, hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const t = text.slice(0, mid) + ell;
    if (ctx.measureText(t).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + ell;
}

const xAxis = d3.axisBottom(x).tickSizeOuter(0);
const yAxis = d3.axisLeft(y).tickSizeOuter(0);

rootG.append("g")
  .attr("transform", `translate(0,${innerH})`)
  .call(xAxis)
  .call(sel => sel.selectAll("text")
    .style("font-size", "13px")
    .style("fill", "#111"))
  .call(sel => sel.selectAll("path,line").attr("stroke", "#999"));

rootG.append("g")
  .call(yAxis)
  .call(sel => sel.selectAll("text")
    .style("font-size", "13px")
    .style("fill", "#111"))
  .call(sel => sel.selectAll("path,line").attr("stroke", "#999"));

rootG.append("text")
  .attr("x", innerW / 2)
  .attr("y", innerH + 48)
  .attr("text-anchor", "middle")
  .style("font-size", "14px")
  .style("fill", "#111")
  .text("Decade");

rootG.append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -innerH / 2)
  .attr("y", -56)
  .attr("text-anchor", "middle")
  .style("font-size", "14px")
  .style("fill", "#111")
  .text("Team size");

const grid = rootG.append("g");
const tooltip = container.append("div")
  .style("position", "absolute")
  .style("pointer-events", "none")
  .style("opacity", 0)
  .style("background", "rgba(255,255,255,0.98)")
  .style("border", "1px solid #bbb")
  .style("border-radius", "6px")
  .style("box-shadow", "0 4px 16px rgba(0,0,0,0.12)")
  .style("padding", "8px 10px")
  .style("font-size", "13px")
  .style("line-height", "1.35")
  .style("color", "#111");

const cellsData = teamSizes.flatMap(ts => decadeLabels.map(dl => {
  const d = cellMap.get(`${ts}|${dl}`);
  return {
    team_size: ts,
    decade_label: dl,
    exists: !!d,
    total_papers: d ? d.total_papers : null,
    total_disruption: d ? d.total_disruption : null,
    mean_d: d ? d.mean_d : null
  };
}));

grid.selectAll("rect")
  .data(cellsData)
  .join("rect")
  .attr("x", d => x(d.decade_label))
  .attr("y", d => y(d.team_size))
  .attr("width", x.bandwidth())
  .attr("height", y.bandwidth())
  .attr("rx", 2)
  .attr("ry", 2)
  .attr("fill", d => d.exists ? color(d.mean_d) : "#f3f3f3")
  .attr("stroke", d => d.exists ? "rgba(0,0,0,0.16)" : "#ddd")
  .attr("stroke-width", 1)
  .style("cursor", d => d.exists ? "crosshair" : "default")
  .on("pointerenter", function(event, d) {
    if (!d.exists) return;
    d3.select(this).attr("stroke", "#111").attr("stroke-width", 1.6);
    tooltip.style("opacity", 1).html("");
    const lines = [
      `Team size ${d.team_size}, ${d.decade_label}`,
      `Papers: ${fmtInt(d.total_papers)}`,
      `Total disruption: ${fmt(d.total_disruption, 3)}`,
      `Mean disruption: ${fmt(d.mean_d, 6)}`
    ];
    lines.forEach((t, i) => tooltip.append("div").style(i === 0 ? "font-weight" : "font-weight", i === 0 ? "600" : "400").text(t));
  })
  .on("pointermove", function(event, d) {
    if (!d.exists) return;
    const [px, py] = d3.pointer(event, root);
    const tw = 190, th = 90;
    const xPos = Math.min(width - tw - 8, Math.max(8, px + 14));
    const yPos = Math.min(height - th - 8, Math.max(8, py + 14));
    tooltip.style("left", `${xPos}px`).style("top", `${yPos}px`);
  })
  .on("pointerleave", function(event, d) {
    d3.select(this).attr("stroke", d.exists ? "rgba(0,0,0,0.16)" : "#ddd").attr("stroke-width", 1);
    tooltip.style("opacity", 0);
  });

const legendW = 16;
const legendH = Math.min(186, innerH - 8);
const legendX = margin.left + innerW + 24;
const legendY = margin.top + 22;

const defs = svg.append("defs");
const gradId = "mean-disruption-gradient";
const gradient = defs.append("linearGradient")
  .attr("id", gradId)
  .attr("x1", "0%").attr("x2", "0%")
  .attr("y1", "100%").attr("y2", "0%");

for (let i = 0; i <= 1.00001; i += 0.1) {
  gradient.append("stop")
    .attr("offset", `${i * 100}%`)
    .attr("stop-color", color(extent[0] + i * (extent[1] - extent[0])));
}

const legend = svg.append("g").attr("transform", `translate(${legendX},${legendY})`);
legend.append("rect")
  .attr("width", legendW)
  .attr("height", legendH)
  .attr("fill", `url(#${gradId})`)
  .attr("stroke", "#999");

const legendScale = d3.scaleLinear().domain(extent).range([legendH, 0]);
const legendAxis = d3.axisRight(legendScale)
  .ticks(5)
  .tickFormat(d => fmt(d, 4))
  .tickSize(4);

legend.append("g")
  .attr("transform", `translate(${legendW},0)`)
  .call(legendAxis)
  .call(sel => sel.selectAll("text").style("font-size", "12px").style("fill", "#111"))
  .call(sel => sel.selectAll("path,line").attr("stroke", "#999"));

legend.append("text")
  .attr("x", 0)
  .attr("y", -8)
  .attr("text-anchor", "start")
  .style("font-size", "12px")
  .style("fill", "#111")
  .text(ellipsize("Mean d", 70));

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 15)
  .style("font-size", "13px")
  .style("fill", "#333")
  .text("Hover cells for papers and exact mean disruption");
