// Runs inside the opaque frame. Only an enclosing window may request a snapshot.
(() => {
  const root = document.getElementById("viz");
  const original = new WeakMap();
  const colors = new Map();
  const properties = [
    "fill",
    "stroke",
    "stroke-width",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-dasharray",
    "stroke-opacity",
    "fill-opacity",
    "fill-rule",
    "opacity",
    "text-anchor",
    "font-size",
    "font-style",
    "font-weight",
    "font-family",
    "letter-spacing",
    "dominant-baseline",
    "visibility",
    "display",
    "stop-color",
    "stop-opacity",
    "vector-effect",
    "paint-order",
  ];
  const palettes = {
    journal: [
      "#14574c",
      "#a74252",
      "#4468a2",
      "#ae6a28",
      "#6c4b8b",
      "#567a30",
      "#117e92",
      "#8f8240",
    ],
    dusk: [
      "#494692",
      "#d16c3c",
      "#268896",
      "#9c4c77",
      "#537bbe",
      "#967344",
      "#73994c",
      "#46546b",
    ],
    accessible: [
      "#0072b2",
      "#d55e00",
      "#009e73",
      "#cc79a7",
      "#e69f00",
      "#56b4e9",
      "#66522d",
      "#603783",
    ],
  };
  function restore(el, key) {
    const prev = original.get(el)?.[key];
    if (prev) {
      el.style.removeProperty(key);
      if (prev[0]) el.style.setProperty(key, prev[0], prev[1]);
      delete original.get(el)[key];
    }
  }
  function paint(el, key, value) {
    if (!original.has(el)) original.set(el, {});
    original.get(el)[key] = [
      el.style.getPropertyValue(key),
      el.style.getPropertyPriority(key),
    ];
    el.style.setProperty(key, value, "important");
  }
  function style({ palette, font, accent, scale }) {
    const nodes = [
      ...root.querySelectorAll(
        "svg :is(text,tspan,rect,path,circle,line,ellipse,polyline,polygon,stop)",
      ),
    ];
    nodes.forEach((el) =>
      Object.keys(original.get(el) || {}).forEach((k) => restore(el, k)),
    );
    const entries = nodes.map((el) => {
      const cs = getComputedStyle(el);
      return [el, cs.fill, cs.stroke, cs.stopColor, parseFloat(cs.fontSize)];
    });
    for (const [el, fill, stroke, stop, size] of entries) {
      if (el.closest("mask,clipPath")) continue;
      if (el.matches("text,tspan")) {
        if (["Georgia", "Arial", "Times New Roman"].includes(font))
          paint(el, "font-family", font);
        if (scale && scale !== 1 && isFinite(size))
          paint(
            el,
            "font-size",
            size * Math.max(0.7, Math.min(1.4, scale)) + "px",
          );
      }
      for (const [k, v] of [
        ["fill", fill],
        ["stroke", stroke],
        ...(el.matches("stop") ? [["stop-color", stop]] : []),
      ]) {
        const rgb = v?.match(/^rgba?\((\d+), (\d+), (\d+)(, [\d.]+)?\)$/);
        if (!rgb) continue;
        const nums = rgb.slice(1, 4).map(Number);
        if (
          Math.max(...nums) - Math.min(...nums) < 28 ||
          Math.min(...nums) > 220
        )
          continue;
        const key = nums.join(",");
        if (!colors.has(key)) colors.set(key, colors.size);
        const idx = colors.get(key);
        const color =
          idx === 0 && /^#[0-9a-f]{6}$/i.test(accent)
            ? accent
            : palettes[palette]?.[idx % 8];
        if (color)
          paint(
            el,
            k,
            rgb[4]
              ? color +
                  Math.round(parseFloat(rgb[4].slice(2)) * 255)
                    .toString(16)
                    .padStart(2, "0")
              : color,
          );
      }
    }
  }
  function capture(viewport = false) {
    const bitmaps = [];
    const origin = root.getBoundingClientRect();
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    let w = 0,
      h = 0,
      count = 0;
    for (const item of root.querySelectorAll(viewport ? "svg,canvas" : "svg")) {
      if (item.parentElement.closest("svg")) continue;
      const r = item.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const x = r.left - origin.left + (viewport ? 0 : root.scrollLeft),
        y = r.top - origin.top + (viewport ? 0 : root.scrollTop);
      if (
        viewport &&
        (x >= origin.width ||
          y >= origin.height ||
          x + r.width <= 0 ||
          y + r.height <= 0)
      )
        continue;
      if (item.localName === "canvas") {
        if (getComputedStyle(item).visibility !== "hidden") {
          bitmaps.push({
            x,
            y,
            w: r.width,
            h: r.height,
            index: count,
            data: item.toDataURL("image/png"),
          });
        }
        continue;
      }
      const copy = item.cloneNode(true);
      const children = [item, ...item.querySelectorAll("*")];
      [copy, ...copy.querySelectorAll("*")].forEach((el, i) => {
        const cs = getComputedStyle(children[i]);
        el.removeAttribute("style");
        for (const k of properties) {
          const value = cs.getPropertyValue(k);
          if (
            value &&
            (k !== "display" || value === "none") &&
            (value !== cs.getPropertyValue(k).trim() ||
              !i ||
              !children[i].parentElement ||
              getComputedStyle(children[i].parentElement).getPropertyValue(
                k,
              ) !== value ||
              ["opacity", "display", "vector-effect"].includes(k))
          )
            el.setAttribute(k, value);
        }
      });
      for (const [k, v] of Object.entries({
        x,
        y,
        width: r.width,
        height: r.height,
      }))
        copy.setAttribute(k, v);
      svg.append(copy);
      count++;
      w = Math.max(w, x + r.width);
      h = Math.max(h, y + r.height);
    }
    if (viewport) {
      svg.setAttribute("viewBox", "0 0 " + origin.width + " " + origin.height);
      svg.setAttribute("width", origin.width);
      svg.setAttribute("height", origin.height);
      return {
        svg: count ? new XMLSerializer().serializeToString(svg) : "",
        bitmaps,
      };
    }
    if (!count) return "";
    svg.setAttribute("viewBox", `0 0 ${Math.ceil(w)} ${Math.ceil(h)}`);
    svg.setAttribute("width", Math.ceil(w));
    svg.setAttribute("height", Math.ceil(h));
    return new XMLSerializer().serializeToString(svg);
  }
  addEventListener("message", (ev) => {
    if (ev.source !== parent || ev.data?.channel !== "traceleaf-vector") return;
    const port = ev.ports[0];
    if (ev.data.action === "style") style(ev.data.appearance || {});
    if (port && ev.data.action === "snapshot") {
      try {
        port.postMessage(capture(true));
      } catch {
        port.postMessage({ error: true });
      }
      return;
    }
    if (port)
      port.postMessage({
        svg: capture(),
        canvas: !!root.querySelector("canvas"),
      });
  });
})();
