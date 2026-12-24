const rootSel = d3.select(root);
rootSel.selectAll("*").remove();
root.style.background = "white";
root.style.position = "relative";

const W = width, H = height;
const margin = { top: 22, right: 26, bottom: 54, left: 108 };
const innerW = Math.max(1, W - margin.left - margin.right);
const innerH = Math.max(1, H - margin.top - margin.bottom);

const rows = Array.isArray(data?.chart?.data) ? data.chart.data.slice() :
             Array.isArray(data?.groups) ? data.groups.slice() : [];

const safeRows = rows.filter(d =>
  d && d.type != null &&
  isFinite(+d.median_cited_by_count) &&
  isFinite(+d.n)
);

const order = ["review", "article"];
safeRows.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));

const svg = rootSel.append("svg")
  .attr("viewBox", `0 0 ${W} ${H}`)
  .attr("width", W)
  .attr("height", H)
  .attr("role", "img")
  .style("display", "block")
  .style("font-family", "system-ui, -apple-system, Segoe UI, Roboto, sans-serif")
  .style("overflow", "visible");

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

const ink = "#1f2937";
const grid = "#e5e7eb";
const accent = "#2a6fdb";
const accent2 = "#1d4ed8";
const neutral = "#94a3b8";

const maxVal = d3.max(safeRows, d => +d.median_cited_by_count) ?? 0;
const x = d3.scaleLinear()
  .domain([0, maxVal * 1.15 || 1])
  .nice()
  .range([0, innerW]);

const y = d3.scaleBand()
  .domain(safeRows.map(d => d.type))
  .range([0, innerH])
  .padding(0.34);

const xAxis = d3.axisBottom(x).ticks(5).tickSizeOuter(0);
const yAxis = d3.axisLeft(y).tickSize(0).tickPadding(10);

g.append("g")
  .attr("transform", `translate(0,${innerH})`)
  .call(xAxis)
  .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", ink))
  .call(sel => sel.selectAll("path,line").attr("stroke", ink))
  .call(sel => sel.selectAll("line").attr("stroke", "none"));

g.append("g")
  .call(yAxis)
  .call(sel => sel.selectAll("text").attr("font-size", 14).attr("fill", ink))
  .call(sel => sel.selectAll(".domain").attr("stroke", ink))
  .call(sel => sel.selectAll("line").attr("stroke", "none"));

g.append("g")
  .attr("aria-hidden", true)
  .selectAll("line.grid")
  .data(x.ticks(5))
  .join("line")
  .attr("x1", d => x(d))
  .attr("x2", d => x(d))
  .attr("y1", 0)
  .attr("y2", innerH)
  .attr("stroke", grid)
  .attr("stroke-width", 1);

g.selectAll(".domain, .tick line").raise();

g.append("text")
  .attr("x", -innerH / 2)
  .attr("y", -70)
  .attr("transform", "rotate(-90)")
  .attr("text-anchor", "middle")
  .attr("fill", ink)
  .attr("font-size", 14)
  .text("Median cited_by_count");

g.append("text")
  .attr("x", 0)
  .attr("y", -10)
  .attr("fill", ink)
  .attr("font-size", 13)
  .attr("font-weight", 600)
  .text("Publication years 2020–2023 only");

const barLayer = g.append("g");

const fmt0 = d3.format(",.0f");

const bars = barLayer.selectAll("rect")
  .data(safeRows, d => d.type)
  .join("rect")
  .attr("x", 0)
  .attr("y", d => y(d.type))
  .attr("width", d => x(+d.median_cited_by_count))
  .attr("height", y.bandwidth())
  .attr("rx", 5)
  .attr("fill", accent)
  .attr("stroke", "#1e4f9b")
  .attr("stroke-width", 1);

const labelPad = 8;
const labelLayer = g.append("g");

labelLayer.selectAll("text.value")
  .data(safeRows, d => d.type)
  .join("text")
  .attr("class", "value")
  .attr("x", d => Math.min(innerW - 2, x(+d.median_cited_by_count) + labelPad))
  .attr("y", d => y(d.type) + y.bandwidth() / 2)
  .attr("dy", "0.35em")
  .attr("fill", ink)
  .attr("font-size", 14)
  .attr("font-weight", 600)
  .text(d => fmt0(+d.median_cited_by_count));

function measureTextWidth(text, font = "13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif") {
  const canvas = measureTextWidth._c || (measureTextWidth._c = document.createElement("canvas"));
  const ctx = canvas.getContext("2d");
  ctx.font = font;
  return ctx.measureText(String(text)).width;
}

function truncateText(text, maxWidth, font) {
  const s = String(text);
  if (measureTextWidth(s, font) <= maxWidth) return s;
  const ell = "…";
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const t = s.slice(0, mid) + ell;
    if (measureTextWidth(t, font) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, Math.max(0, lo)) + ell;
}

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
  tooltip.style("opacity", 1).html("");
  const table = tooltip.append("table").style("border-collapse", "collapse");
  const rowsTip = [
    ["Type", d.type],
    ["Median cited_by_count", fmt0(+d.median_cited_by_count)],
    ["Sample size n", fmt0(+d.n)],
    ["Min year", d.year_min ?? ""],
    ["Max year", d.year_max ?? ""]
  ];
  rowsTip.forEach(([k, v]) => {
    const tr = table.append("tr");
    tr.append("td")
      .style("padding", "0 10px 4px 0")
      .style("font-weight", 600)
      .style("white-space", "nowrap")
      .text(k + ":");
    tr.append("td")
      .style("padding", "0 0 4px 0")
      .style("white-space", "nowrap")
      .text(v);
  });
  const [mx, my] = d3.pointer(event, root);
  const left = Math.min(W - 210, Math.max(10, mx + 14));
  const top = Math.min(H - 110, Math.max(10, my - 16));
  tooltip.style("left", left + "px").style("top", top + "px");
}

function hideTip() {
  tooltip.style("opacity", 0);
}

bars
  .on("pointerenter", function(event, d) {
    d3.select(this).attr("fill", accent2);
    showTip(event, d);
  })
  .on("pointermove", function(event, d) {
    showTip(event, d);
  })
  .on("pointerleave", function() {
    d3.select(this).attr("fill", accent);
    hideTip();
  });

bars.append("title").text(d =>
  `${d.type}\nMedian cited_by_count: ${fmt0(+d.median_cited_by_count)}\nSample size n: ${fmt0(+d.n)}\nYear range: ${d.year_min}–${d.year_max}`
);

if (safeRows.length >= 2) {
  const review = safeRows.find(d => d.type === "review");
  const article = safeRows.find(d => d.type === "article");
  if (review && article) {
    const diff = +review.median_cited_by_count - +article.median_cited_by_count;
    svg.append("text")
      .attr("x", margin.left)
      .attr("y", H - 14)
      .attr("fill", "#4b5563")
      .attr("font-size", 12.5)
      .text(`Within this filtered sample, review median exceeds article median by ${fmt0(diff)} citations.`);
  }
}
