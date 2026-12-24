const rootSel = d3.select(root);
rootSel.selectAll("*").remove();
root.style.background = "white";
root.style.position = "relative";

const W = width, H = height;
const margin = { top: 22, right: 28, bottom: 64, left: 74 };
const innerW = W - margin.left - margin.right;
const innerH = H - margin.top - margin.bottom;

const rows = Array.isArray(data?.groups) ? data.groups.slice() : [];
const safeRows = rows.filter(d => d && d.type != null && isFinite(+d.median_cited_by_count) && isFinite(+d.n));

const svg = rootSel.append("svg")
  .attr("viewBox", `0 0 ${W} ${H}`)
  .attr("width", W)
  .attr("height", H)
  .attr("role", "img")
  .style("display", "block")
  .style("font-family", "system-ui, -apple-system, Segoe UI, Roboto, sans-serif")
  .style("overflow", "visible");

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleBand()
  .domain(safeRows.map(d => d.type))
  .range([0, innerW])
  .padding(0.28);

const maxY = d3.max(safeRows, d => +d.median_cited_by_count) ?? 0;
const y = d3.scaleLinear()
  .domain([0, maxY * 1.12 || 1])
  .nice()
  .range([innerH, 0]);

const ink = "#1f2937";
const grid = "#e5e7eb";
const accent = "#2a6fdb";

const xAxis = d3.axisBottom(x).tickSizeOuter(0);
const yAxis = d3.axisLeft(y).ticks(5).tickSize(-innerW).tickPadding(8);

g.append("g")
  .attr("transform", `translate(0,${innerH})`)
  .call(xAxis)
  .call(sel => sel.selectAll("text").attr("font-size", 14).attr("fill", ink))
  .call(sel => sel.selectAll("path,line").attr("stroke", ink))
  .call(sel => sel.selectAll("line").attr("stroke", "none"));

g.append("g")
  .call(yAxis)
  .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", ink))
  .call(sel => sel.selectAll(".domain").attr("stroke", ink))
  .call(sel => sel.selectAll("line").attr("stroke", grid))
  .call(sel => sel.selectAll("path").attr("stroke", ink));

g.append("text")
  .attr("x", -innerH / 2)
  .attr("y", -52)
  .attr("transform", "rotate(-90)")
  .attr("text-anchor", "middle")
  .attr("fill", ink)
  .attr("font-size", 14)
  .text("Median cited_by_count");

const bars = g.append("g")
  .selectAll("rect")
  .data(safeRows)
  .join("rect")
  .attr("x", d => x(d.type))
  .attr("y", d => y(+d.median_cited_by_count))
  .attr("width", x.bandwidth())
  .attr("height", d => innerH - y(+d.median_cited_by_count))
  .attr("rx", 4)
  .attr("fill", accent)
  .attr("stroke", "#1e4f9b")
  .attr("stroke-width", 1);

const valueFmt = d3.format(",.0f");

const tooltip = d3.select(root).append("div")
  .style("position", "absolute")
  .style("pointer-events", "none")
  .style("opacity", 0)
  .style("background", "rgba(255,255,255,0.98)")
  .style("border", "1px solid #cbd5e1")
  .style("border-radius", "8px")
  .style("padding", "8px 10px")
  .style("box-shadow", "0 8px 24px rgba(0,0,0,0.12)")
  .style("color", ink)
  .style("font-size", "13px")
  .style("line-height", "1.25");

function showTip(event, d) {
  tooltip
    .style("opacity", 1)
    .html("");
  const lines = [
    ["Type", d.type],
    ["Median cited_by_count", valueFmt(+d.median_cited_by_count)],
    ["Group size n", valueFmt(+d.n)]
  ];
  const table = tooltip.append("table").style("border-collapse", "collapse");
  lines.forEach(([k, v]) => {
    const tr = table.append("tr");
    tr.append("td").style("padding", "0 10px 4px 0").style("white-space", "nowrap").style("font-weight", 600).text(k + ":");
    tr.append("td").style("padding", "0 0 4px 0").style("white-space", "nowrap").text(v);
  });
  const [mx, my] = d3.pointer(event, root);
  const pad = 14;
  const wTip = 190, hTip = 76;
  tooltip
    .style("left", Math.min(W - wTip - pad, Math.max(pad, mx + 14)) + "px")
    .style("top", Math.min(H - hTip - pad, Math.max(pad, my - 14)) + "px");
}

function hideTip() {
  tooltip.style("opacity", 0);
}

bars
  .on("pointerenter", function(event, d) {
    d3.select(this).attr("fill", "#1d4ed8");
    showTip(event, d);
  })
  .on("pointermove", function(event, d) {
    showTip(event, d);
  })
  .on("pointerleave", function() {
    d3.select(this).attr("fill", accent);
    hideTip();
  });

bars.append("title").text(d => `${d.type}\nMedian cited_by_count: ${valueFmt(+d.median_cited_by_count)}\nGroup size n: ${valueFmt(+d.n)}`);

const note = safeRows.length >= 2
  ? (safeRows[0].median_cited_by_count > safeRows[1].median_cited_by_count
      ? "Reviews have the higher median citation count in this sample."
      : "Articles have the higher median citation count in this sample.")
  : "";

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 18)
  .attr("fill", ink)
  .attr("font-size", 15)
  .attr("font-weight", 600)
  .text(note);

if (safeRows.length < rows.length) {
  svg.append("text")
    .attr("x", W - margin.right)
    .attr("y", H - 10)
    .attr("text-anchor", "end")
    .attr("fill", "#6b7280")
    .attr("font-size", 12)
    .text(`Filtered out ${rows.length - safeRows.length} invalid row(s).`);
}
