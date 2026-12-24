{
  root.innerHTML = "";
  const W = width, H = height;
  const records = Array.isArray(data?.records) ? data.records.slice() : [];
  const assoc = data?.association || {};
  const exceptions = data?.exceptions || {};
  const tieGroups = data?.tie_groups || {};
  const n = records.length;

  const xKey = "team_size", yKey = "category_count";

  const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const fmt = v => Number.isFinite(+v) ? (+v).toFixed(2).replace(/\.00$/, "") : "—";
  const trunc = (s, maxPx, fs = 13) => {
    s = String(s ?? "");
    const approx = ch => ch * fs * 0.58;
    if (approx(s.length) <= maxPx) return s;
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (approx(mid + 1) <= maxPx - 12) lo = mid + 1; else hi = mid;
    }
    return s.slice(0, Math.max(0, lo)) + "…";
  };

  const xVals = records.map(d => +d[xKey]).filter(Number.isFinite);
  const yVals = records.map(d => +d[yKey]).filter(Number.isFinite);
  const xMin = d3.min(xVals) ?? 0, xMax = d3.max(xVals) ?? 1;
  const yMin = d3.min(yVals) ?? 0, yMax = d3.max(yVals) ?? 1;

  const outer = d3.select(root).append("div")
    .style("width", "100%")
    .style("height", "100%")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("gap", "8px")
    .style("box-sizing", "border-box")
    .style("background", "#fff")
    .style("color", "#111")
    .style("font-family", "system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif");

  const controls = outer.append("div")
    .style("display", "flex")
    .style("align-items", "center")
    .style("gap", "10px")
    .style("padding", "8px 12px 0 12px")
    .style("flex-wrap", "wrap");

  controls.append("label")
    .style("font-size", "14px")
    .style("font-weight", "600")
    .style("color", "#222")
    .text("Find title");

  const input = controls.append("input")
    .attr("type", "text")
    .attr("placeholder", "Type a paper title…")
    .style("font", "14px system-ui, sans-serif")
    .style("padding", "7px 10px")
    .style("border", "1px solid #cfd6df")
    .style("border-radius", "8px")
    .style("min-width", "320px")
    .style("max-width", "100%")
    .style("outline", "none")
    .node();

  const searchStatus = controls.append("div")
    .style("font-size", "13px")
    .style("color", "#334")
    .style("margin-left", "4px");

  const layout = outer.append("div")
    .style("display", "grid")
    .style("grid-template-columns", "1fr")
    .style("grid-template-rows", "auto auto")
    .style("gap", "8px")
    .style("min-height", "0")
    .style("flex", "1 1 auto");

  const svg = layout.append("svg")
    .attr("viewBox", `0 0 ${W} 320`)
    .attr("width", W)
    .attr("height", 320)
    .attr("style", "display:block;max-width:100%;height:auto;background:#fff;overflow:visible;")
    .node();

  const tableWrap = layout.append("div")
    .style("padding", "0 12px 12px 12px")
    .style("overflow", "hidden");

  const margin = { top: 18, right: 20, bottom: 52, left: 62 };
  const plot = { x: margin.left, y: margin.top, w: W - margin.left - margin.right, h: 248 };

  const x = d3.scaleLinear()
    .domain([Math.max(0, xMin - 0.5), xMax + 0.5]).nice()
    .range([plot.x, plot.x + plot.w]);

  const y = d3.scaleLinear()
    .domain([Math.max(0, yMin - 0.5), Math.max(yMax + 0.5, 5)]).nice()
    .range([plot.y + plot.h, plot.y]);

  const cats = [...new Set(yVals)].sort((a, b) => a - b);
  const color = d3.scaleOrdinal(cats, ["#4E79A7", "#59A14F", "#F28E2B", "#E15759", "#B07AA1", "#76B7B2"]);

  const svgSel = d3.select(svg);
  const defs = svgSel.append("defs");
  defs.append("clipPath").attr("id", "clip-plot").append("rect")
    .attr("x", plot.x).attr("y", plot.y).attr("width", plot.w).attr("height", plot.h);

  defs.append("filter").attr("id", "halo").attr("x", "-30%").attr("y", "-30%").attr("width", "160%").attr("height", "160%")
    .append("feDropShadow").attr("dx", 0).attr("dy", 0).attr("stdDeviation", 2.5).attr("flood-color", "#111").attr("flood-opacity", 0.18);

  svgSel.append("rect")
    .attr("x", plot.x).attr("y", plot.y)
    .attr("width", plot.w).attr("height", plot.h)
    .attr("fill", "#fff").attr("stroke", "#e5e7eb");

  const gx = svgSel.append("g").attr("transform", `translate(0,${plot.y + plot.h})`);
  gx.call(d3.axisBottom(x).ticks(6).tickSizeOuter(0))
    .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", "#222"))
    .call(sel => sel.selectAll("line").attr("stroke", "#ddd"))
    .call(sel => sel.selectAll("path").attr("stroke", "#888"));

  const gy = svgSel.append("g").attr("transform", `translate(${plot.x},0)`);
  gy.call(d3.axisLeft(y).ticks(6).tickSize(-plot.w).tickSizeOuter(0))
    .call(sel => sel.selectAll("text").attr("font-size", 13).attr("fill", "#222"))
    .call(sel => sel.selectAll("line").attr("stroke", "#f0f0f0"))
    .call(sel => sel.selectAll("path").attr("stroke", "#888"));

  svgSel.append("text")
    .attr("x", plot.x + plot.w / 2)
    .attr("y", 305)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("fill", "#222")
    .text("Team size (authors)");

  svgSel.append("text")
    .attr("transform", `translate(18,${plot.y + plot.h / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", 14)
    .attr("fill", "#222")
    .text("Subject categories");

  const valid = records.filter(d => Number.isFinite(+d[xKey]) && Number.isFinite(+d[yKey]));
  if (valid.length > 1) {
    const mx = d3.mean(valid, d => +d[xKey]);
    const my = d3.mean(valid, d => +d[yKey]);
    const cov = d3.sum(valid, d => (+d[xKey] - mx) * (+d[yKey] - my));
    const varx = d3.sum(valid, d => (+d[xKey] - mx) ** 2) || 1;
    const b = cov / varx;
    const a = my - b * mx;
    const line = d3.line().x(d => x(d.x)).y(d => y(d.y));
    svgSel.append("path")
      .datum([x.domain()[0], x.domain()[1]].map(xx => ({ x: xx, y: a + b * xx })))
      .attr("clip-path", "url(#clip-plot)")
      .attr("fill", "none")
      .attr("stroke", "#8b8b8b")
      .attr("stroke-width", 1.4)
      .attr("stroke-dasharray", "4 3")
      .attr("d", line);
  }

  function jitterValue(v, key, mag) {
    const arr = key === "x" ? xVals : yVals;
    const count = arr.filter(d => d === v).length;
    if (count <= 1) return 0;
    const idxs = records.map((d, i) => (+d[key === "x" ? xKey : yKey] === v ? i : -1)).filter(i => i >= 0);
    const pos = idxs.indexOf(records.findIndex(d => +d[key === "x" ? xKey : yKey] === v));
    const step = (pos % count) - (count - 1) / 2;
    return step * mag;
  }

  const xj = d => d.team_size_j ?? (+d[xKey] + jitterValue(+d[xKey], "x", 0.08));
  const yj = d => d.category_count_j ?? (+d[yKey] + jitterValue(+d[yKey], "y", 0.08));

  const tooltip = d3.select(root).append("div")
    .style("position", "absolute")
    .style("pointer-events", "none")
    .style("opacity", 0)
    .style("background", "rgba(255,255,255,0.98)")
    .style("border", "1px solid #cfd6df")
    .style("border-radius", "8px")
    .style("padding", "8px 10px")
    .style("box-shadow", "0 2px 12px rgba(0,0,0,0.12)")
    .style("font", "13px system-ui, sans-serif")
    .style("color", "#111")
    .style("max-width", "330px");

  const pointsG = svgSel.append("g").attr("clip-path", "url(#clip-plot)");
  const points = pointsG.selectAll("circle")
    .data(records)
    .join("circle")
    .attr("cx", d => x(xj(d)))
    .attr("cy", d => y(yj(d)))
    .attr("r", 6.2)
    .attr("fill", d => color(+d.category_count))
    .attr("stroke", "#243042")
    .attr("stroke-width", 0.9)
    .attr("fill-opacity", 0.9)
    .style("cursor", "pointer")
    .attr("data-work-id", d => d.work_id || "")
    .on("pointerenter", function (event, d) { if (!locked) setActive([d], d); showTip(event, d); })
    .on("pointermove", function (event) { moveTip(event); })
    .on("pointerleave", function () { if (!locked) clearActive(); if (!locked) tooltip.style("opacity", 0); })
    .on("click", function (event, d) {
      event.stopPropagation();
      locked = locked && locked.some(v => v.work_id === d.work_id) ? null : [d];
      if (locked) { setActive(locked, d); showTip(event, d); } else { clearActive(); tooltip.style("opacity", 0); }
      updateTable();
    });

  let locked = null;
  let active = null;

  function setActive(items, focus) {
    active = items || null;
    const ids = new Set((items || []).map(d => d.work_id));
    points
      .attr("opacity", p => !active || ids.has(p.work_id) ? 1 : 0.16)
      .attr("r", p => ids.has(p.work_id) ? 8.2 : 6.0)
      .attr("stroke", p => ids.has(p.work_id) ? "#111" : "#243042")
      .attr("stroke-width", p => ids.has(p.work_id) ? 2.4 : 0.9);

    labels.attr("opacity", p => ids.has(p.work_id) ? 1 : 0);
    if (focus) {
      const sel = points.filter(p => p.work_id === focus.work_id);
      sel.raise();
    }
  }

  function clearActive() {
    active = null;
    points.attr("opacity", 1).attr("r", 6.2).attr("stroke", "#243042").attr("stroke-width", 0.9);
    labels.attr("opacity", 0);
  }

  function showTip(event, d) {
    tooltip.html([
      `<div style="font-weight:700;margin-bottom:4px;">${esc(d.title || d.work_id || "")}</div>`,
      `<div><b>ID:</b> ${esc(d.work_id || "")}</div>`,
      `<div><b>Year:</b> ${esc(d.year ?? "")}</div>`,
      `<div><b>Authors:</b> ${esc(d.authors || "")}</div>`,
      `<div><b>Team size:</b> ${esc(d.team_size ?? "")}</div>`,
      `<div><b>Categories:</b> ${esc(d.category_count ?? "")}</div>`,
      d.url ? `<div style="margin-top:4px;color:#355;">${esc(d.url)}</div>` : ""
    ].join("")).style("opacity", 1);
    moveTip(event);
  }

  function moveTip(event) {
    const [mx, my] = d3.pointer(event, root);
    const node = tooltip.node();
    const tw = node ? node.offsetWidth : 250;
    const th = node ? node.offsetHeight : 120;
    let left = mx + 14, top = my + 14;
    if (left + tw + 8 > W) left = mx - tw - 14;
    if (top + th + 8 > H) top = my - th - 14;
    tooltip.style("left", `${Math.max(8, left)}px`).style("top", `${Math.max(8, top)}px`);
  }

  const labels = svgSel.append("g")
    .attr("clip-path", "url(#clip-plot)")
    .selectAll("text")
    .data(records)
    .join("text")
    .attr("x", d => x(xj(d)) + 10)
    .attr("y", d => y(yj(d)) - 10)
    .attr("font-size", 12.5)
    .attr("fill", "#111")
    .attr("font-weight", 600)
    .attr("paint-order", "stroke")
    .attr("stroke", "#fff")
    .attr("stroke-width", 3)
    .attr("opacity", 0)
    .text(d => trunc(d.title || d.work_id || "", 34));

  const connector = svgSel.append("line")
    .attr("stroke", "#111")
    .attr("stroke-width", 1)
    .attr("stroke-dasharray", "3 3")
    .attr("opacity", 0);

  const table = tableWrap.append("div").style("overflow", "auto").style("border", "1px solid #e5e7eb").style("border-radius", "10px");
  const tbl = table.append("table").style("width", "100%").style("border-collapse", "collapse").style("font-size", "13px");
  const thead = tbl.append("thead");
  const tbody = tbl.append("tbody");

  const columns = [
    { k: "work_id", label: "ID" },
    { k: "title", label: "Title" },
    { k: "year", label: "Year" },
    { k: "team_size", label: "Team" },
    { k: "category_count", label: "Cats" },
    { k: "primary_category", label: "Primary" }
  ];

  thead.append("tr").selectAll("th")
    .data(columns)
    .join("th")
    .style("position", "sticky")
    .style("top", "0")
    .style("background", "#fff")
    .style("z-index", 1)
    .style("border-bottom", "1px solid #dfe5ec")
    .style("padding", "8px 8px")
    .style("text-align", "left")
    .style("font-size", "13px")
    .style("color", "#222")
    .style("font-weight", "700")
    .style("white-space", "nowrap")
    .text(d => d.label);

  const ranked = records.slice().sort((a, b) =>
    d3.descending(+a.team_size, +b.team_size) ||
    d3.descending(+a.category_count, +b.category_count) ||
    d3.ascending(String(a.title || ""), String(b.title || ""))
  );

  const row = tbody.selectAll("tr")
    .data(ranked)
    .join("tr")
    .attr("data-work-id", d => d.work_id || "")
    .style("border-bottom", "1px solid #f0f2f5")
    .style("background", d => d.exception ? "#fffaf4" : "#fff")
    .style("cursor", "pointer")
    .on("pointerenter", function (event, d) { if (!locked) setActive([d], d); showTip(event, d); })
    .on("pointerleave", function () { if (!locked) clearActive(); if (!locked) tooltip.style("opacity", 0); })
    .on("click", function (event, d) {
      event.stopPropagation();
      locked = locked && locked.some(v => v.work_id === d.work_id) ? null : [d];
      if (locked) { setActive(locked, d); showTip(event, d); } else { clearActive(); tooltip.style("opacity", 0); }
      updateTable();
    });

  row.selectAll("td")
    .data(d => columns.map(c => ({ c, d })))
    .join("td")
    .style("padding", "7px 8px")
    .style("vertical-align", "top")
    .style("color", "#222")
    .style("max-width", (d, i) => i === 1 ? "460px" : "none")
    .style("white-space", (d, i) => i === 1 ? "normal" : "nowrap")
    .style("line-height", "1.25")
    .text(({ c, d }) => {
      const v = d[c.k];
      return c.k === "title" ? trunc(v, 420, 13) : (v ?? "");
    });

  function updateTable() {
    const q = input.value.trim().toLowerCase();
    const matches = q ? records.filter(d => String(d.title || "").toLowerCase().includes(q)) : [];
    const focusIds = new Set(matches.map(d => d.work_id));
    searchStatus.text(q
      ? `${matches.length} match${matches.length === 1 ? "" : "es"}`
      : `n = ${n}; exact/contains title search`
    );

    row
      .style("outline", d => focusIds.has(d.work_id) ? "2px solid #111" : "none")
      .style("outline-offset", d => focusIds.has(d.work_id) ? "-2px" : "0")
      .style("box-shadow", d => focusIds.has(d.work_id) ? "inset 0 0 0 9999px rgba(17,17,17,0.03)" : "none")
      .style("background", d => {
        if (locked && locked.some(v => v.work_id === d.work_id)) return "#eaf2ff";
        if (focusIds.has(d.work_id)) return "#f5faff";
        return d.exception ? "#fffaf4" : "#fff";
      });

    if (matches.length) {
      const focus = matches[0];
      const p = points.filter(d => d.work_id === focus.work_id).node();
      const r = row.filter(d => d.work_id === focus.work_id).node();
      if (p && r) {
        const ps = p.getBoundingClientRect();
        const rs = r.getBoundingClientRect();
        const rootBox = root.getBoundingClientRect();
        connector
          .attr("x1", ps.left - rootBox.left + ps.width / 2)
          .attr("y1", ps.top - rootBox.top + ps.height / 2)
          .attr("x2", rs.left - rootBox.left + 12)
          .attr("y2", rs.top - rootBox.top + rs.height / 2)
          .attr("opacity", 0.35);
      } else {
        connector.attr("opacity", 0);
      }
    } else {
      connector.attr("opacity", 0);
    }

    if (q) {
      const exact = matches.find(d => String(d.title || "").toLowerCase() === q);
      if (exact) setActive([exact], exact);
      else if (!locked) clearActive();
    } else if (!locked) {
      clearActive();
      connector.attr("opacity", 0);
    }
  }

  input.addEventListener("input", () => {
    locked = null;
    updateTable();
  });

  svgSel.on("click", () => {
    locked = null;
    clearActive();
    tooltip.style("opacity", 0);
    updateTable();
  });

  updateTable();
}
