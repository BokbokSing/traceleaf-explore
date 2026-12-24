{
  root.innerHTML = "";
  const W = width, H = height;
  const records = Array.isArray(data?.records) ? data.records.slice() : [];
  const assoc = data?.association || {};
  const exceptions = data?.exceptions || {};
  const tieGroups = data?.tie_groups || {};
  const n = records.length;

  const svg = d3.select(root).append("svg")
    .attr("viewBox", `0 0 ${W} ${H}`)
    .attr("width", W)
    .attr("height", H)
    .attr("style", "max-width:100%;height:auto;display:block;background:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;");

  const defs = svg.append("defs");
  const clipId = "clip-main";
  defs.append("clipPath").attr("id", clipId)
    .append("rect").attr("x", 52).attr("y", 18).attr("width", 560).attr("height", 304);

  defs.append("filter").attr("id", "shadow").attr("x", "-20%").attr("y", "-20%").attr("width", "140%").attr("height", "140%")
    .append("feDropShadow").attr("dx", 0).attr("dy", 1).attr("stdDeviation", 1.0).attr("flood-color", "#000").attr("flood-opacity", 0.12);

  const xKey = "team_size", yKey = "category_count";
  const xVals = records.map(d => +d[xKey]).filter(Number.isFinite);
  const yVals = records.map(d => +d[yKey]).filter(Number.isFinite);
  const xMin = d3.min(xVals) ?? 0, xMax = d3.max(xVals) ?? 1;
  const yMax = d3.max(yVals) ?? 1;

  const plot = { left: 52, top: 18, width: 560, height: 304 };
  const right = { left: 632, top: 18, width: 244, height: 304 };
  const table = { left: 52, top: 338, width: 824, height: 172 };

  const x = d3.scaleLinear().domain([Math.max(0, xMin - 0.5), xMax + 0.5]).nice().range([plot.left, plot.left + plot.width]);
  const y = d3.scaleLinear().domain([0, Math.max(5, yMax + 0.5)]).nice().range([plot.top + plot.height, plot.top]);

  const catVals = [...new Set(yVals)].sort((a, b) => a - b);
  const colors = d3.scaleOrdinal(catVals, ["#5b8ff9", "#61d9a4", "#f6bd16", "#e8684a", "#8d6fd1", "#26a69a"]);

  function jitter(d, key, baseKey, mag) {
    const v = +d[key];
    const t = +d[`tie_${baseKey}_rank`] || 1;
    const s = +d[`${baseKey}_tie_size`] || 1;
    if (Number.isFinite(v)) return v + mag * (t - (s + 1) / 2);
    return v;
  }
  const xj = d => d.team_size_j ?? jitter(d, xKey, "team", 0.06);
  const yj = d => d.category_count_j ?? jitter(d, yKey, "cat", 0.06);

  const rootG = svg.append("g");

  // Plot frame
  rootG.append("rect")
    .attr("x", plot.left).attr("y", plot.top)
    .attr("width", plot.width).attr("height", plot.height)
    .attr("fill", "#fff").attr("stroke", "#e5e7eb");

  const gx = rootG.append("g").attr("transform", `translate(0,${plot.top + plot.height})`);
  gx.call(d3.axisBottom(x).ticks(6).tickSizeOuter(0))
    .call(g => g.selectAll("text").attr("font-size", 13).attr("fill", "#222"))
    .call(g => g.selectAll("line").attr("stroke", "#ddd"))
    .call(g => g.selectAll("path").attr("stroke", "#888"));

  const gy = rootG.append("g").attr("transform", `translate(${plot.left},0)`);
  gy.call(d3.axisLeft(y).ticks(6).tickSize(-plot.width).tickSizeOuter(0))
    .call(g => g.selectAll("text").attr("font-size", 13).attr("fill", "#222"))
    .call(g => g.selectAll("line").attr("stroke", "#efefef"))
    .call(g => g.selectAll("path").attr("stroke", "#888"));

  rootG.append("text")
    .attr("x", plot.left + plot.width / 2).attr("y", H - 12)
    .attr("text-anchor", "middle").attr("font-size", 14).attr("fill", "#222")
    .text("Team size");

  rootG.append("text")
    .attr("transform", `translate(18,${plot.top + plot.height / 2}) rotate(-90)`)
    .attr("text-anchor", "middle").attr("font-size", 14).attr("fill", "#222")
    .text("Subject categories");

  // Subtle guide line
  const lineData = records.filter(d => Number.isFinite(+d[xKey]) && Number.isFinite(+d[yKey]))
    .map(d => ({ x: +d[xKey], y: +d[yKey] }))
    .sort((a, b) => a.x - b.x);
  if (lineData.length > 1) {
    const reg = d3.linearRegression ? null : null;
    const xs = lineData.map(d => d.x), ys = lineData.map(d => d.y);
    const mx = d3.mean(xs), my = d3.mean(ys);
    const cov = d3.sum(lineData, d => (d.x - mx) * (d.y - my));
    const varx = d3.sum(lineData, d => (d.x - mx) ** 2) || 1;
    const b = cov / varx, a = my - b * mx;
    const trend = [x.domain()[0], x.domain()[1]].map(xx => ({ x: xx, y: a + b * xx }));
    rootG.append("path")
      .datum(trend)
      .attr("clip-path", `url(#${clipId})`)
      .attr("fill", "none").attr("stroke", "#8b8b8b").attr("stroke-width", 1.5)
      .attr("stroke-dasharray", "4 3")
      .attr("d", d3.line().x(d => x(d.x)).y(d => y(d.y)));
  }

  const tooltip = d3.select(root).append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid #c7c7c7")
    .style("border-radius", "8px")
    .style("padding", "8px 10px")
    .style("box-shadow", "0 2px 12px rgba(0,0,0,0.12)")
    .style("font", "13px system-ui, sans-serif")
    .style("color", "#111")
    .style("max-width", "280px");

  const pointsG = rootG.append("g").attr("clip-path", `url(#${clipId})`);
  let pinned = null, hovered = null;

  const points = pointsG.selectAll("circle")
    .data(records)
    .join("circle")
    .attr("cx", d => x(xj(d)))
    .attr("cy", d => y(yj(d)))
    .attr("r", 6.2)
    .attr("fill", d => colors(d.category_count))
    .attr("stroke", "#243042")
    .attr("stroke-width", 0.9)
    .attr("fill-opacity", 0.88)
    .attr("filter", "url(#shadow)")
    .attr("data-work-id", d => d.work_id || "")
    .style("cursor", "pointer")
    .on("pointerenter", function(event, d) { hovered = d; showPoint(d, true); showTip(event, d); })
    .on("pointermove", function(event) { moveTip(event); })
    .on("pointerleave", function() { hovered = null; showPoint(pinned || null, !!pinned); if (!pinned) hideTip(); })
    .on("click", function(event, d) {
      event.stopPropagation();
      pinned = pinned && pinned.work_id === d.work_id ? null : d;
      showPoint(pinned || hovered || null, !!pinned);
      if (pinned) showTip(event, pinned); else hideTip();
    });

  function showPoint(d, locked) {
    const id = d?.work_id;
    points.attr("opacity", p => !id || p.work_id === id ? 1 : 0.2)
      .attr("stroke-width", p => id && p.work_id === id ? 2.2 : 0.9)
      .attr("stroke", p => id && p.work_id === id ? "#111" : "#243042");
    row.attr("fill", p => id && p.work_id === id ? "#fff7d6" : "transparent")
      .attr("stroke", p => id && p.work_id === id ? "#e6c85f" : "transparent");
  }

  function showTip(event, d) {
    const html = [
      `<div style="font-weight:700;margin-bottom:4px;">${esc(d.title || d.work_id || "")}</div>`,
      `<div><b>work_id:</b> ${esc(d.work_id || "")}</div>`,
      `<div><b>year:</b> ${esc(d.year ?? "")}</div>`,
      `<div><b>authors:</b> ${esc(d.authors || "")}</div>`,
      `<div><b>team_size:</b> ${esc(d.team_size ?? "")}</div>`,
      `<div><b>category_count:</b> ${esc(d.category_count ?? "")}</div>`,
      d.url ? `<div style="margin-top:4px;color:#355;">${esc(d.url)}</div>` : ""
    ].join("");
    tooltip.html(html).style("opacity", 1);
    moveTip(event);
  }
  function moveTip(event) {
    const [mx, my] = d3.pointer(event, root);
    const node = tooltip.node();
    const tw = node ? node.offsetWidth : 220, th = node ? node.offsetHeight : 110;
    let left = mx + 14, top = my + 14;
    if (left + tw + 8 > W) left = mx - tw - 14;
    if (top + th + 8 > H) top = my - th - 14;
    tooltip.style("left", `${Math.max(8, left)}px`).style("top", `${Math.max(8, top)}px`);
  }
  function hideTip() { if (!pinned) tooltip.style("opacity", 0); }

  svg.on("click", () => { pinned = null; showPoint(null, false); hideTip(); });

  // Right-side summary
  const info = rootG.append("g").attr("transform", `translate(${right.left},${right.top})`);
  const infoLines = [
    `Sample size: n=${n}.`,
    `Pearson r = ${fmt(assoc.pearson_r)}.`,
    `Spearman ρ = ${fmt(assoc.spearman_rho)}.`,
    `Max team size: ${exceptions.max_team_size ?? "—"}.`,
    `Max category count: ${exceptions.max_category_count ?? "—"}.`
  ];
  info.append("rect").attr("x", 0).attr("y", 0).attr("width", right.width).attr("height", right.height)
    .attr("fill", "#fff").attr("stroke", "#e5e7eb");
  info.append("text").attr("x", 10).attr("y", 22).attr("font-size", 14).attr("font-weight", 700).attr("fill", "#111")
    .text("Inspection notes");
  info.selectAll("text.note")
    .data(infoLines)
    .join("text")
    .attr("class", "note")
    .attr("x", 10)
    .attr("y", (d, i) => 46 + i * 20)
    .attr("font-size", 13)
    .attr("fill", "#333")
    .text(d => d);

  const ex1 = (exceptions.largest_team_not_largest_category || []).join(", ") || "none";
  const ex2 = (exceptions.largest_category_not_largest_team || []).join(", ") || "none";
  info.append("text").attr("x", 10).attr("y", 156).attr("font-size", 13).attr("fill", "#333")
    .text(`Largest-team exceptions: ${ex1}`);
  info.append("text").attr("x", 10).attr("y", 176).attr("font-size", 13).attr("fill", "#333")
    .text(`Largest-category exceptions: ${ex2}`);

  const tieText = [
    `team_size ties: ${(tieGroups?.team_size || []).map(t => `${t.value}×${t.count}`).join(", ") || "none"}`,
    `category_count ties: ${(tieGroups?.category_count || []).map(t => `${t.value}×${t.count}`).join(", ") || "none"}`
  ];
  info.append("text").attr("x", 10).attr("y", 206).attr("font-size", 13).attr("font-weight", 600).attr("fill", "#111").text("Repeated values");
  info.selectAll("text.tie")
    .data(tieText)
    .join("text")
    .attr("class", "tie")
    .attr("x", 10)
    .attr("y", (d, i) => 226 + i * 18)
    .attr("font-size", 12.5)
    .attr("fill", "#555")
    .text(d => d);

  // Table, compact to avoid overflow
  rootG.append("text")
    .attr("x", table.left).attr("y", table.top - 10)
    .attr("font-size", 13).attr("font-weight", 700).attr("fill", "#111")
    .text("Ranked records by team size");

  const cols = [
    { key: "work_id", label: "ID", w: 92 },
    { key: "year", label: "Yr", w: 44 },
    { key: "team_size", label: "Team", w: 48 },
    { key: "category_count", label: "Cats", w: 48 },
    { key: "title", label: "Title", w: 592 }
  ];
  const tableW = cols.reduce((a, c) => a + c.w, 0);
  const header = rootG.append("g").attr("transform", `translate(${table.left},${table.top})`);
  let x0 = 0;
  cols.forEach(c => {
    header.append("text").attr("x", x0).attr("y", 14).attr("font-size", 12.5).attr("font-weight", 700).attr("fill", "#111").text(c.label);
    x0 += c.w;
  });
  header.append("line").attr("x1", 0).attr("x2", tableW).attr("y1", 19).attr("y2", 19).attr("stroke", "#d9d9d9");

  const ranked = records.slice().sort((a, b) =>
    d3.descending(+a.team_size, +b.team_size) ||
    d3.descending(+a.category_count, +b.category_count) ||
    d3.ascending(+a.year, +b.year)
  );

  const rowH = 19;
  const row = rootG.append("g").attr("transform", `translate(${table.left},${table.top + 26})`)
    .selectAll("g.row")
    .data(ranked)
    .join("g")
    .attr("class", "row")
    .attr("transform", (d, i) => `translate(0,${i * rowH})`)
    .style("cursor", "pointer")
    .on("pointerenter", function(event, d) { hovered = d; showPoint(d, false); showTip(event, d); })
    .on("pointermove", function(event) { moveTip(event); })
    .on("pointerleave", function() { hovered = null; showPoint(pinned || null, !!pinned); if (!pinned) hideTip(); })
    .on("click", function(event, d) { event.stopPropagation(); pinned = pinned && pinned.work_id === d.work_id ? null : d; showPoint(pinned || d, !!pinned); if (pinned) showTip(event, d); else hideTip(); });

  row.append("rect")
    .attr("x", 0).attr("y", -11).attr("width", tableW).attr("height", 18)
    .attr("fill", "transparent").attr("stroke", "transparent");

  row.each(function(d) {
    const g = d3.select(this);
    const vals = [d.work_id, d.year, d.team_size, d.category_count, d.title];
    let cx = 0;
    vals.forEach((v, i) => {
      const t = g.append("text")
        .attr("x", cx)
        .attr("y", 2)
        .attr("font-size", 12.2)
        .attr("fill", i < 4 ? "#111" : "#333")
        .attr("data-work-id", d.work_id || "");
      if (i === 1 || i === 2 || i === 3) {
        t.attr("text-anchor", "end").attr("x", cx + cols[i].w - 2).attr("font-variant-numeric", "tabular-nums");
      }
      t.text(trunc(String(v ?? ""), cols[i].w - 8, 12.2));
      cx += cols[i].w;
    });
  });

  function fmt(v) { return Number.isFinite(+v) ? (+v).toFixed(2) : "NA"; }
  function trunc(s, maxW, fontSize) {
    if (!s) return "";
    const c = trunc._c || (trunc._c = document.createElement("canvas"));
    const ctx = c.getContext("2d");
    ctx.font = `${fontSize}px system-ui, sans-serif`;
    if (ctx.measureText(s).width <= maxW) return s;
    const ell = "…";
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(s.slice(0, mid) + ell).width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return s.slice(0, lo) + ell;
  }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  if (!records.length) {
    rootG.append("text")
      .attr("x", W / 2).attr("y", H / 2)
      .attr("text-anchor", "middle").attr("font-size", 15).attr("fill", "#333")
      .text("No records available.");
  }
}
